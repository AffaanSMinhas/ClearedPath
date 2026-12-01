// ════════════════════════════════════════════════════
//  CLEARPATH — assets/auth.js
//  Include on every APP page (dashboard, ATS, profile, tailor).
//  Must load AFTER Supabase CDN, BEFORE shared.js:
//
//  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//  <script src="assets/auth.js"></script>
//  <script src="assets/shared.js"></script>
//
//  Exposes globally:
//  window.AUTH       — auth helper methods
//  window.SB         — Supabase client (for direct DB calls)
//  window.EDGE_BASE  — Edge Function base URL (for AI/upload/export calls)
//
//  USAGE:
//  const ok    = await AUTH.guard()         — guard + redirect if not authed
//  const token = await AUTH.getValidToken() — always use this for fetch headers
//  AUTH.initUI()                            — populate sidebar name/plan/avatar
//  AUTH.logout()                            — sign out + redirect
//  AUTH.showUpgradePrompt()                 — show upgrade nudge toast
// ════════════════════════════════════════════════════

;(function () {
  'use strict'

  // ── CONFIG ────────────────────────────────────────
  if (!window.ENV) {
    console.error('[auth] window.ENV not found. Load env.js before auth.js.')
  }

  const SUPABASE_URL      = window.ENV?.SUPABASE_URL      || ''
  const SUPABASE_ANON_KEY = window.ENV?.SUPABASE_ANON_KEY || ''
  const EDGE_BASE         = SUPABASE_URL + '/functions/v1'
  const LOGIN_PAGE        = 'login.html'
  const USER_CACHE_KEY    = 'clearpath_user'

  // ── SUPABASE CLIENT ───────────────────────────────
  if (!window.supabase) {
    console.error('[auth] Supabase CDN not loaded. Add the CDN script before auth.js.')
  }

  const _sb = window.supabase?.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  })

  // ── SESSION CACHE ─────────────────────────────────
  let _session     = null
  let _user        = null
  let _initPromise = null

  function _init() {
    if (_initPromise) return _initPromise
    _initPromise = _sb.auth.getSession().then(({ data }) => {
      _session = data.session ?? null
      _user    = data.session?.user ?? null

      _sb.auth.onAuthStateChange((event, session) => {
        _session = session
        _user    = session?.user ?? null
        if (event === 'SIGNED_OUT') {
          localStorage.removeItem(USER_CACHE_KEY)
          window.location.href = LOGIN_PAGE
        }
      })
    })
    return _initPromise
  }

  // ── PROFILE CACHE HELPERS ─────────────────────────
  function _getCachedProfile() {
    try { return JSON.parse(localStorage.getItem(USER_CACHE_KEY) || '{}') } catch { return {} }
  }

  function _setCachedProfile(data) {
    try { localStorage.setItem(USER_CACHE_KEY, JSON.stringify(data)) } catch {}
  }

  // ── FULL NAME HELPER ──────────────────────────────
  // Single source of truth for the display name — always prefers
  // profiles.full_name (localStorage cache) over user_metadata.
  function _getFullName() {
    const profile = _getCachedProfile()
    return (
      profile?.full_name ||
      _user?.user_metadata?.full_name ||
      _user?.email?.split('@')[0] ||
      'there'
    )
  }

  // ════════════════════════════════════════════════
  //  AUTH OBJECT — public API
  // ════════════════════════════════════════════════

  const AUTH = {

    // ── TOKEN ──────────────────────────────────────
    async getValidToken() {
      await _init()
      if (!_session) return null

      const expiresAt = _session.expires_at ?? 0
      if ((Date.now() / 1000) > (expiresAt - 60)) {
        const { data, error } = await _sb.auth.refreshSession()
        if (error || !data.session) return null
        _session = data.session
        _user    = data.session.user
      }

      return _session.access_token ?? null
    },

    // ── GUARD ──────────────────────────────────────
    async guard() {
      await _init()
      const token = await this.getValidToken()
      if (!token) {
        window.location.replace(LOGIN_PAGE)
        return false
      }
      return true
    },

    // ── USER DATA ──────────────────────────────────
    getUser()    { return _user },
    getSession() { return _session },

    // Fetches fresh profile from Supabase, caches it, and syncs
    // _user.user_metadata so initUI always has the latest name.
    async loadProfile() {
      if (!_user?.id) return null
      const { data, error } = await _sb
        .from('profiles')
        .select('full_name, plan, stripe_customer_id')
        .eq('id', _user.id)
        .maybeSingle()

      if (error) {
        console.error('[auth] loadProfile error:', error.message)
        return _getCachedProfile()
      }
      if (data) {
        // Merge into existing cache so plan/stripe fields aren't lost
        const existing = _getCachedProfile()
        _setCachedProfile({ ...existing, ...data })
        // Keep in-memory _user in sync
        if (data.full_name && _user) {
          _user.user_metadata = { ..._user.user_metadata, full_name: data.full_name }
        }
      }
      return data
    },

    // ── NAME / PLAN HELPERS ────────────────────────
    // getFirstName is used for personalised greetings
    getFirstName() {
      return _getFullName().split(' ')[0]
    },

    // getInitials handles single and multi-word names correctly
    getInitials() {
      const fullName = _getFullName()
      const parts = fullName.trim().split(/\s+/).filter(Boolean)
      if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
      return (fullName[0] || '?').toUpperCase()
    },

    getPlan() { return _getCachedProfile()?.plan || 'free' },
    isPro()   { return this.getPlan() === 'pro' },

    // ── LOGOUT ─────────────────────────────────────
    async logout() {
      try { await _sb.auth.signOut() } catch (e) {
        console.error('[auth] signOut error:', e.message)
      } finally {
        localStorage.removeItem(USER_CACHE_KEY)
        window.location.href = LOGIN_PAGE
      }
    },

    // ── UI HELPERS ─────────────────────────────────
    // Populates sidebar user name (full), initials avatar, plan badge.
    // Always reads from localStorage cache — call loadProfile() first
    // to ensure the cache is warm with the latest data from Supabase.
    initUI() {
      const nameEl   = document.getElementById('userName')
      const avatarEl = document.getElementById('userAvatar')
      const planEl   = document.getElementById('userPlan')

      if (nameEl)   nameEl.textContent   = _getFullName()
      if (avatarEl) avatarEl.textContent = this.getInitials()
      if (planEl)   planEl.textContent   = this.isPro() ? 'Pro' : 'Free'
    },

    // Call after any name/plan update to re-render the sidebar immediately
    refreshUI() {
      this.initUI()
    },

    // ── UPGRADE PROMPT ─────────────────────────────
    showUpgradePrompt() {
      if (document.getElementById('upgradePrompt')) return

      const prompt = document.createElement('div')
      prompt.id = 'upgradePrompt'
      prompt.setAttribute('role', 'alert')
      prompt.style.cssText = [
        'position:fixed', 'bottom:2rem', 'left:50%',
        'transform:translateX(-50%)',
        'background:#0e2d52', 'color:white',
        'padding:.875rem 1.25rem', 'border-radius:12px',
        'font-family:DM Sans,sans-serif', 'font-size:.875rem',
        'display:flex', 'align-items:center', 'gap:.875rem',
        'box-shadow:0 8px 30px rgba(14,45,82,.4)',
        'z-index:9999', 'white-space:nowrap',
        'border:1px solid rgba(74,144,217,.3)',
        'animation:slideUp .3s cubic-bezier(.4,0,.2,1)'
      ].join(';')

      prompt.innerHTML = `
        <span style="color:#7EC8E3">✦</span>
        <span>This feature needs a Pro plan</span>
        <a href="pricing.html"
           style="background:#F4874B;color:white;font-weight:700;
                  padding:.4rem .875rem;border-radius:7px;
                  text-decoration:none;font-size:.8rem;flex-shrink:0">
          Upgrade →
        </a>
        <button onclick="this.closest('#upgradePrompt').remove()"
                style="background:none;border:none;color:rgba(255,255,255,.5);
                       cursor:pointer;font-size:1.1rem;padding:0;line-height:1"
                aria-label="Dismiss">×</button>
      `
      document.body.appendChild(prompt)
      setTimeout(() => prompt?.remove(), 6000)
    },

    // ── FETCH HELPER ───────────────────────────────
    async fetch(url, options = {}) {
      const token = await this.getValidToken()
      if (!token) throw new Error('Not authenticated')
      return fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization:  `Bearer ${token}`,
          ...(options.headers || {})
        }
      })
    },
  }

  // ── EXPOSE GLOBALS ────────────────────────────────
  window.AUTH      = AUTH
  window.SB        = _sb
  window.EDGE_BASE = EDGE_BASE

  _init().catch(err => console.error('[auth] init failed:', err.message))

})()

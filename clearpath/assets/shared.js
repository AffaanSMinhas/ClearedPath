// ════════════════════════════════════════════════════
//  CLEARPATH — assets/shared.js
//  Loaded on every APP page after auth.js.
//
//  Provides:
//  1. Scroll reveal animation      [data-reveal]
//  2. Button ripple effect         .btn
//  3. Global utilities:
//     window.showToast(msg, type, duration)
//     window.copyEl(elementId)
//     window.downloadEl(elementId, filename)
//     window.esc(string)
//     window.fmtDate(dateString)
//  4. Sidebar wiring (user click → profile, logout, logo → dashboard)
//
//  Auth utilities (AUTH.guard, AUTH.initUI, etc.) live in auth.js.
//  Do NOT add auth logic here — keep concerns separated.
// ════════════════════════════════════════════════════

;(function () {
  'use strict'

  // Signal that JS is live, FIRST, before anything that could throw. While
  // this class is absent (JS disabled, blocked, stale-cached, or errored) the
  // CSS reveal-failsafe in shared.css reveals content so pages are never blank.
  try { document.documentElement.classList.add('cp-js') } catch (e) {}

  // Shared reduced-motion flag — guards all decorative JS motion.
  const REDUCED_MOTION = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
  // Coarse / touch pointers skip cursor-driven effects (magnetic, tilt).
  const COARSE_POINTER = window.matchMedia
    ? window.matchMedia('(pointer: coarse)').matches
    : false

  // ── 0. SCROLL-PROGRESS BAR ────────────────────────
  // Inject as the first child of <body> on every page (CSS drives it
  // via scroll-timeline where supported; otherwise it's an inert bar).
  if (document.body && !document.querySelector('.scroll-progress')) {
    const bar = document.createElement('div')
    bar.className = 'scroll-progress'
    bar.setAttribute('aria-hidden', 'true')
    document.body.insertBefore(bar, document.body.firstChild)
  }

  // ── 1. SCROLL REVEAL ──────────────────────────────
  // IntersectionObserver is the primary, universal mechanism.
  // Staggering: elements inside a [data-reveal-group] container get a
  // per-index --reveal-delay (capped). Default behaviour (add .visible
  // once on intersect) is preserved for every existing plain [data-reveal].
  const reveals = document.querySelectorAll('[data-reveal]')

  if (reveals.length && 'IntersectionObserver' in window) {
    // Pre-compute stagger delays for grouped reveals.
    const STAGGER_MS = 70
    const MAX_ITEMS  = 12
    document.querySelectorAll('[data-reveal-group]').forEach(group => {
      const kids = group.querySelectorAll(':scope > [data-reveal]')
      kids.forEach((el, i) => {
        const idx = Math.min(i, MAX_ITEMS - 1)
        el.style.setProperty('--reveal-delay', (idx * STAGGER_MS) + 'ms')
      })
    })

    let revealIndex = 0
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return
        const el = entry.target
        // Only auto-stagger items NOT already governed by a group var.
        if (!el.style.getPropertyValue('--reveal-delay')) {
          const delay = Math.min(revealIndex * 0.08, 0.4)
          el.style.transitionDelay = `${delay}s`
          revealIndex++
        }
        el.classList.add('visible')
        // Respect data-reveal-once (default: reveal once and unobserve).
        if (el.getAttribute('data-reveal-once') !== 'false') {
          io.unobserve(el)
        }
      })
    }, { rootMargin: '-50px 0px', threshold: 0 })

    reveals.forEach(el => io.observe(el))
  } else if (reveals.length) {
    // No IO support — show everything (no-op fallback, never hidden).
    reveals.forEach(el => el.classList.add('visible'))
  }

  // ── 1a. REVEAL FALLBACK (IntersectionObserver-independent) ──
  // Visibility must never depend on IO actually firing. This reveals any
  // [data-reveal] currently in view (shortly after load, and on scroll/resize),
  // so above-the-fold content is never stuck hidden and below-the-fold still
  // reveals as it enters view even if IO stalls. In-view only, so it preserves
  // the scroll choreography when IO is working.
  if (reveals.length) {
    var revealInView = function () {
      var vh = window.innerHeight || document.documentElement.clientHeight || 0
      var hidden = document.querySelectorAll('[data-reveal]:not(.visible)')
      for (var i = 0; i < hidden.length; i++) {
        if (hidden[i].getBoundingClientRect().top < vh * 0.92) hidden[i].classList.add('visible')
      }
    }
    window.addEventListener('scroll', revealInView, { passive: true })
    window.addEventListener('resize', revealInView, { passive: true })
    setTimeout(revealInView, 500)
    setTimeout(revealInView, 1600)
  }

  // ── 1b. PAGE-LOAD ENTRANCE ────────────────────────
  // Reveal [data-enter] as soon as the DOM is ready — deliberately NOT on the
  // full `load` event (images/CDN can delay `load` for seconds and leave the
  // hero blank). The rAF lets the initial hidden state paint so the transition
  // plays rather than snapping; the setTimeout is a failsafe that guarantees
  // the class still lands if rAF is throttled (background tab / some headless
  // renderers) — so above-the-fold content is never left stuck invisible.
  function markLoaded() { if (document.body) document.body.classList.add('loaded') }
  function scheduleEntrance() {
    requestAnimationFrame(markLoaded)
    setTimeout(markLoaded, 200)
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleEntrance, { once: true })
  } else {
    scheduleEntrance()
  }

  // ── 1c. MAGNETIC BUTTONS (.btn-magnetic) ──────────
  // Subtle pull toward the cursor (max ~6px). Skipped under reduced
  // motion or on coarse/touch pointers. Transform-only, rAF-throttled.
  if (!REDUCED_MOTION && !COARSE_POINTER) {
    const MAG_MAX = 6
    document.querySelectorAll('.btn-magnetic').forEach(el => {
      let raf = null
      let tx = 0, ty = 0
      const apply = () => { raf = null; el.style.transform = `translate(${tx}px, ${ty}px)` }
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect()
        const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2)
        const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2)
        tx = Math.max(-1, Math.min(1, dx)) * MAG_MAX
        ty = Math.max(-1, Math.min(1, dy)) * MAG_MAX
        if (!raf) raf = requestAnimationFrame(apply)
      })
      el.addEventListener('pointerleave', () => {
        tx = ty = 0
        if (raf) { cancelAnimationFrame(raf); raf = null }
        el.style.transform = ''
      })
    })

    // ── 1d. POINTER TILT ([data-tilt]) ──────────────
    // Small rotateX/rotateY (max ~6deg) following the cursor.
    const TILT_MAX = 6
    document.querySelectorAll('[data-tilt]').forEach(el => {
      let raf = null
      let rx = 0, ry = 0
      const apply = () => { raf = null; el.style.transform = `perspective(800px) rotateX(${rx}deg) rotateY(${ry}deg)` }
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect()
        const px = (e.clientX - r.left) / r.width   // 0..1
        const py = (e.clientY - r.top) / r.height   // 0..1
        ry = (px - 0.5) * 2 * TILT_MAX
        rx = -(py - 0.5) * 2 * TILT_MAX
        if (!raf) raf = requestAnimationFrame(apply)
      })
      el.addEventListener('pointerleave', () => {
        rx = ry = 0
        if (raf) { cancelAnimationFrame(raf); raf = null }
        el.style.transform = ''
      })
    })
  }

  // ── 2. BUTTON RIPPLE ──────────────────────────────
  document.querySelectorAll('.btn').forEach(btn => {
    btn.addEventListener('click', function (e) {
      const rect = this.getBoundingClientRect()
      const r    = document.createElement('span')
      r.className   = 'ripple-el'
      r.style.left  = `${e.clientX - rect.left}px`
      r.style.top   = `${e.clientY - rect.top}px`
      this.appendChild(r)
      r.addEventListener('animationend', () => r.remove(), { once: true })
      // Fallback cleanup if animation doesn't fire
      setTimeout(() => r.remove(), 750)
    })
  })

  // ── 3. TOAST ──────────────────────────────────────
  let toastTimer = null

  window.showToast = function (msg, type = 'success', duration = 3500) {
    if (!msg) return

    let toast = document.getElementById('toast')
    if (!toast) {
      toast = document.createElement('div')
      toast.id = 'toast'
      toast.setAttribute('role', 'status')
      toast.setAttribute('aria-live', 'polite')
      toast.style.cssText = [
        'position:fixed', 'bottom:2rem', 'left:50%',
        'transform:translateX(-50%) translateY(80px)',
        'background:var(--dark,#1a2e45)', 'color:white',
        'font-size:.875rem', 'font-weight:600',
        'padding:.75rem 1.5rem', 'border-radius:10px',
        'z-index:9999', 'opacity:0', 'white-space:nowrap',
        'pointer-events:none', 'font-family:DM Sans,sans-serif',
        // Default inline transition is the resilient fallback; the
        // .toast-in / .toast-out classes (shared.css) override timing
        // so enter springs in and exit snaps out faster.
        'transition:transform .3s cubic-bezier(.34,1.56,.64,1),opacity .24s',
        'max-width:calc(100vw - 2rem)', 'text-overflow:ellipsis', 'overflow:hidden',
        'box-shadow:0 10px 30px rgba(14,32,64,.28)'
      ].join(';')
      document.body.appendChild(toast)
    }

    clearTimeout(toastTimer)
    toast.textContent = msg

    const colours = {
      success: 'var(--green,#22c55e)',
      error:   'var(--red,#ef4444)',
      info:    'var(--blue,#4A90D9)',
    }
    toast.style.background = colours[type] || 'var(--dark,#1a2e45)'

    // Enter: spring slide-up + fade.
    toast.classList.remove('toast-out')
    toast.classList.add('toast-in')
    toast.style.opacity   = '1'
    toast.style.transform = 'translateX(-50%) translateY(0)'

    toastTimer = setTimeout(() => {
      // Exit: faster than enter.
      toast.classList.remove('toast-in')
      toast.classList.add('toast-out')
      toast.style.opacity   = '0'
      toast.style.transform = 'translateX(-50%) translateY(80px)'
    }, duration)
  }

  // ── 4. COPY ELEMENT TEXT ──────────────────────────
  window.copyEl = function (elementId) {
    const el = document.getElementById(elementId)
    if (!el) return
    const text = el.innerText || el.textContent || ''

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => window.showToast('Copied!'))
        .catch(() => _fallbackCopy(text))
    } else {
      _fallbackCopy(text)
    }
  }

  function _fallbackCopy(text) {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
    document.body.appendChild(ta)
    ta.select()
    try {
      document.execCommand('copy')
      window.showToast('Copied!')
    } catch {
      window.showToast('Copy failed — please copy manually.', 'error')
    }
    document.body.removeChild(ta)
  }

  // ── 5. DOWNLOAD ELEMENT TEXT ──────────────────────
  window.downloadEl = function (elementId, filename = 'clearpath-output.txt') {
    const el = document.getElementById(elementId)
    if (!el) return
    const text = el.innerText || el.textContent || ''
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url  = URL.createObjectURL(blob)
    const a    = document.createElement('a')
    a.href     = url
    a.download = filename
    a.click()
    // Revoke after navigation tick to avoid memory leak
    setTimeout(() => URL.revokeObjectURL(url), 100)
    window.showToast('Downloaded!')
  }

  // ── 6. HTML ESCAPE ────────────────────────────────
  window.esc = function (str) {
    if (str == null) return ''
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;')
  }

  // ── 7. FORMAT DATE ────────────────────────────────
  window.fmtDate = function (dateStr) {
    if (!dateStr) return '–'
    try {
      return new Date(dateStr).toLocaleDateString('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric'
      })
    } catch {
      return '–'
    }
  }

  // ── 8. SIDEBAR WIRING ─────────────────────────────
  // All sidebar interactions in one place.

  // 8d. Mobile drawer toggle. Global because the inline onclick handlers on
  //     .mobile-menu-btn and #sidebarOverlay (across the app pages) resolve on
  //     window. Mirrors the class-toggle + scroll-lock pattern used by nav.js.
  function setSidebar(open) {
    const sidebar = document.querySelector('.app-sidebar')
    const overlay = document.getElementById('sidebarOverlay')
    if (sidebar) sidebar.classList.toggle('mobile-open', open)
    if (overlay) overlay.classList.toggle('open', open)
    document.body.style.overflow = open ? 'hidden' : ''
  }
  window.toggleSidebar = function () {
    const sidebar = document.querySelector('.app-sidebar')
    setSidebar(!(sidebar && sidebar.classList.contains('mobile-open')))
  }
  window.closeSidebar = function () { setSidebar(false) }

  // Escape closes the drawer (accessibility), as nav.js does for its drawer.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') window.closeSidebar()
  })

  // 8a-8c bind to existing DOM, so they run after it is ready.
  document.addEventListener('DOMContentLoaded', () => {

    // 8a. Logo → index.html (locked rule — never changes)
    const sidebarLogo = document.querySelector('.app-sidebar .sidebar-logo a')
    if (sidebarLogo) sidebarLogo.href = 'index.html'

    // 8b. Sidebar user chip → profile.html
    const sidebarUser = document.querySelector('.sidebar-user')
    if (sidebarUser) {
      sidebarUser.style.cursor     = 'pointer'
      sidebarUser.style.transition = 'opacity .2s'
      sidebarUser.addEventListener('click',      () => { window.location.href = 'profile.html' })
      sidebarUser.addEventListener('mouseenter', () => { sidebarUser.style.opacity = '.8' })
      sidebarUser.addEventListener('mouseleave', () => { sidebarUser.style.opacity = '1' })
      // Keyboard accessibility
      sidebarUser.setAttribute('tabindex', '0')
      sidebarUser.setAttribute('role', 'button')
      sidebarUser.setAttribute('aria-label', 'Go to profile')
      sidebarUser.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          window.location.href = 'profile.html'
        }
      })
    }

    // 8c. Logout button — single binding, delegates to AUTH if available
    // auth.js initUI() does NOT bind this — this is the canonical binding.
    const logoutBtn = document.getElementById('logoutBtn')
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async (e) => {
        e.preventDefault()
        logoutBtn.disabled = true
        if (window.AUTH?.logout) {
          await window.AUTH.logout()
        } else {
          // Fallback: clear all known auth keys and redirect
          localStorage.removeItem('clearpath_user')
          // Clear Supabase session key (project-ref is in the key name)
          const supabaseUrl   = window.ENV?.SUPABASE_URL || ''
          const projectRef    = supabaseUrl.split('//')[1]?.split('.')[0] || ''
          if (projectRef) localStorage.removeItem(`sb-${projectRef}-auth-token`)
          window.location.href = 'login.html'
        }
      })
    }

  })

})()

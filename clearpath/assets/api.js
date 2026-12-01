// ClearedPath shared API client — api.js v1
// Single source of truth for every edge function call: auth header, timeout,
// JSON parsing and a consistent result shape. Pages must not hand-roll fetch
// to EDGE_BASE; contract changes happen here, once.
//
// Usage (after env.js and auth.js):
//   <script src="assets/api.js"></script>
//
// Every method resolves to: { ok, status, data, error, rateLimited, upgradeUrl }
//   ok          — true when HTTP 2xx and the body parsed
//   data        — parsed JSON body on success
//   error       — user-displayable message on failure
//   rateLimited — true on 429
//   upgradeUrl  — present when the server says the plan limit was hit
(function () {
  'use strict'

  var TIMEOUT_MS = 95000 // outlast the server's 90s Groq timeout

  function base() {
    return (window.EDGE_BASE || '').replace(/\/$/, '')
  }

  function result(ok, status, data, error) {
    return {
      ok: ok,
      status: status,
      data: data || null,
      error: error || null,
      rateLimited: status === 429,
      upgradeUrl: (data && data.upgradeUrl) || null,
    }
  }

  function getToken() {
    if (window.AUTH && typeof window.AUTH.getValidToken === 'function') {
      return Promise.resolve(window.AUTH.getValidToken())
    }
    return Promise.resolve(null)
  }

  function request(path, options) {
    var opts = options || {}
    var controller = new AbortController()
    var timer = setTimeout(function () { controller.abort() }, TIMEOUT_MS)

    var tokenPromise = opts.auth === false ? Promise.resolve(null) : getToken()

    return tokenPromise.then(function (token) {
      if (opts.auth !== false && !token) {
        clearTimeout(timer)
        return result(false, 401, null, 'Please log in to continue.')
      }

      var headers = {}
      if (token) headers['Authorization'] = 'Bearer ' + token

      var body
      if (opts.formData) {
        body = opts.formData // browser sets multipart content-type
      } else {
        headers['Content-Type'] = 'application/json'
        body = JSON.stringify(opts.body || {})
      }

      return fetch(base() + path, {
        method: 'POST',
        headers: headers,
        body: body,
        signal: controller.signal,
      }).then(function (res) {
        return res.json().catch(function () { return {} }).then(function (data) {
          if (!res.ok) {
            var msg = (data && (data.error || data.message)) || 'Something went wrong. Please try again.'
            return result(false, res.status, data, msg)
          }
          return result(true, res.status, data, null)
        })
      })
    }).catch(function (err) {
      var aborted = err && (err.name === 'AbortError' || String(err).toLowerCase().indexOf('abort') !== -1)
      return result(false, 0, null, aborted
        ? 'This is taking longer than expected. Please try again.'
        : 'Network error. Check your connection and try again.')
    }).finally(function () {
      clearTimeout(timer)
    })
  }

  window.API = {
    // ── AI function routes (authed) ──────────────────────────────────────
    match:              function (body) { return request('/ai/match',               { body: body }) },
    tailor:             function (body) { return request('/ai/tailor',              { body: body }) },
    coverLetter:        function (body) { return request('/ai/cover-letter',        { body: body }) },
    bullets:            function (body) { return request('/ai/bullets',             { body: body }) },
    summary:            function (body) { return request('/ai/summary',             { body: body }) },
    clearedSuggestions: function (body) { return request('/ai/cleared-suggestions', { body: body }) },
    impactBullets:      function (body) { return request('/ai/impact-bullets',      { body: body }) },
    tryAnyway:          function (body) { return request('/ai/try-anyway',          { body: body }) },

    // ── Public (no auth) ─────────────────────────────────────────────────
    publicScore: function (body) { return request('/ai/ats/score', { body: body, auth: false }) },

    // ── Upload (multipart) ───────────────────────────────────────────────
    // mode: 'overwrite' | 'merge' — matches the profile.html merge modal.
    uploadCv: function (file, mode) {
      var fd = new FormData()
      fd.append('cv', file)
      fd.append('mode', mode === 'merge' ? 'merge' : 'overwrite')
      return request('/upload/cv', { formData: fd })
    },

    // ── Export ───────────────────────────────────────────────────────────
    exportCv: function (body) { return request('/export', { body: body }) },

    // ── Escape hatch for routes not yet wrapped ──────────────────────────
    call: function (path, body, opts) {
      var o = opts || {}
      o.body = body
      return request(path, o)
    },
  }
})()
// ClearedPath shared navigation — nav.js v1
// Single source of truth for the mobile hamburger, slide-in drawer and
// sticky bottom CTA. Replaces the per-page copies added in the mobile revamp.
//
// Usage (place before </body>, after auth.js if present):
//   <script src="assets/nav.js"></script>
//   <script>ClearNav.init({ active: 'pricing' })</script>
//
// Options:
//   active   — drawer link to highlight: 'home' | 'about' | 'pricing' |
//              'blog' | 'careers' | 'contact'
//   cta      — { label, href } for drawer + sticky CTA.
//              Default: { label: 'Check my CV score free', href: 'ats-check.html' }
//   dark     — true on dark-nav pages (ats-check): hamburger bars render light.
//   sticky   — false to disable the sticky bottom CTA on this page.
//
// Behaviour:
// - Binds to existing #hamburger / #mobileDrawer / #stickyCta markup when
//   present; injects them when missing, so new pages need zero nav HTML.
// - If window.AUTH exists and the user has a valid session, the CTA targets
//   swap to the dashboard automatically.
(function () {
  'use strict'

  var LINKS = [
    { key: 'home',     label: 'Home',     href: '/'   },
    { key: 'about',    label: 'About',    href: 'about.html'   },
    { key: 'pricing',  label: 'Pricing',  href: 'pricing.html' },
    { key: 'blog',     label: 'Blog',     href: 'blog.html'    },
    { key: 'careers',  label: 'Careers',  href: 'careers.html' },
    { key: 'contact',  label: 'Contact',  href: 'contact.html' },
  ]

  var DEFAULT_CTA = { label: 'Check my CV score free', href: 'ats-check.html' }

  function el(tag, attrs, html) {
    var node = document.createElement(tag)
    if (attrs) Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]) })
    if (html) node.innerHTML = html
    return node
  }

  function ensureHamburger(nav, dark) {
    var btn = document.getElementById('hamburger')
    if (!btn) {
      btn = el('button', {
        class: 'nav-hamburger',
        id: 'hamburger',
        'aria-label': 'Open menu',
        'aria-expanded': 'false',
      }, '<span></span><span></span><span></span>')
      nav.appendChild(btn)
    }
    if (dark) {
      btn.querySelectorAll('span').forEach(function (bar) { bar.style.background = '#e8f4ff' })
    }
    return btn
  }

  function ensureDrawer(opts) {
    var drawer = document.getElementById('mobileDrawer')
    if (drawer) return drawer

    var linksHtml = LINKS.map(function (l) {
      var activeAttr = opts.active === l.key ? ' style="color:var(--blue,#4A90D9)"' : ''
      return '<li><a href="' + l.href + '"' + activeAttr + '>' + l.label + '</a></li>'
    }).join('')

    drawer = el('div', { class: 'mobile-drawer', id: 'mobileDrawer', 'aria-hidden': 'true' },
      '<ul class="mobile-nav-links">' + linksHtml + '</ul>' +
      '<div class="mobile-drawer-cta">' +
        '<a class="btn btn-outline" href="login.html">Log in</a>' +
        '<a class="btn btn-orange" id="drawerCta" href="' + opts.cta.href + '">' + opts.cta.label + ' &rarr;</a>' +
      '</div>')

    var nav = document.querySelector('nav')
    if (nav && nav.parentNode) nav.parentNode.insertBefore(drawer, nav.nextSibling)
    else document.body.appendChild(drawer)
    return drawer
  }

  function ensureStickyCta(opts) {
    if (opts.sticky === false) return null
    var sticky = document.getElementById('stickyCta')
    if (sticky) return sticky
    sticky = el('div', { class: 'sticky-cta', id: 'stickyCta' },
      '<a href="' + opts.cta.href + '">' + opts.cta.label + ' &rarr;</a>')
    document.body.appendChild(sticky)
    return sticky
  }

  function bindToggle(hamburger, drawer) {
    hamburger.addEventListener('click', function () {
      var open = hamburger.classList.toggle('open')
      drawer.classList.toggle('open', open)
      hamburger.setAttribute('aria-expanded', String(open))
      drawer.setAttribute('aria-hidden', String(!open))
      document.body.style.overflow = open ? 'hidden' : ''
    })
    drawer.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () {
        hamburger.classList.remove('open')
        drawer.classList.remove('open')
        hamburger.setAttribute('aria-expanded', 'false')
        drawer.setAttribute('aria-hidden', 'true')
        document.body.style.overflow = ''
      })
    })
  }

  function bindStickyVisibility(sticky) {
    if (!sticky || !('IntersectionObserver' in window)) return
    // Hide the sticky bar whenever a primary in-page CTA is on screen.
    // Candidates checked in priority order — a comma-list querySelector would
    // return the first match in DOCUMENT order, which is the nav's CTA button
    // (display:none on mobile, so it would never intersect and the sticky bar
    // would never hide). Never probe anything inside <nav>.
    var probe = document.querySelector('.hero-cta-row .btn')
      || document.querySelector('.hero-cta-row')
      || document.querySelector('main .btn-orange, section .btn-orange, .how-cta .btn-orange')
    if (probe && probe.closest('nav')) probe = null
    if (!probe) return
    new IntersectionObserver(function (entries) {
      sticky.classList.toggle('hidden', entries[0].isIntersecting)
    }, { threshold: 0.5 }).observe(probe)
  }

  function bindScrollShadow() {
    var nav = document.getElementById('nav') || document.querySelector('nav')
    if (!nav) return
    window.addEventListener('scroll', function () {
      nav.classList.toggle('scrolled', window.scrollY > 20)
    }, { passive: true })
  }

  function applyLoggedInState(drawer, sticky) {
    if (!window.AUTH || typeof window.AUTH.getValidToken !== 'function') return
    Promise.resolve(window.AUTH.getValidToken()).then(function (token) {
      if (!token) return
      var navCta = document.getElementById('navCta')
      if (navCta) {
        navCta.innerHTML =
          '<a class="btn btn-md btn-orange" href="dashboard.html"><span>Dashboard</span> <span class="arrow">&rarr;</span></a>'
      }
      var drawerCta = drawer && (drawer.querySelector('#drawerCta') || drawer.querySelector('.btn-orange'))
      if (drawerCta) { drawerCta.href = 'dashboard.html'; drawerCta.innerHTML = 'Go to dashboard &rarr;' }
      var stickyLink = sticky && sticky.querySelector('a')
      if (stickyLink) { stickyLink.href = 'dashboard.html'; stickyLink.innerHTML = 'Go to dashboard &rarr;' }
    }).catch(function () { /* stay logged-out */ })
  }

  window.ClearNav = {
    init: function (options) {
      var opts = options || {}
      opts.cta = opts.cta || DEFAULT_CTA

      var nav = document.querySelector('nav')
      if (!nav) return

      var hamburger = ensureHamburger(nav, !!opts.dark)
      var drawer    = ensureDrawer(opts)
      var sticky    = ensureStickyCta(opts)

      bindToggle(hamburger, drawer)
      bindStickyVisibility(sticky)
      bindScrollShadow()
      applyLoggedInState(drawer, sticky)
    },
  }
})()
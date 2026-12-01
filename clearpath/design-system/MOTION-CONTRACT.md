# ClearPath — Motion & Interaction Contract (v3)

This is the **shared motion foundation**. Everything here is implemented in
`clearpath/assets/shared.css` + `clearpath/assets/shared.js` and inherited by
every page. Page agents should **consume** these primitives, not reinvent them.

Quality bar: balanced & premium (Linear / Stripe / Vercel). Rich micro-interactions
+ tasteful scroll moments. Fully reduced-motion safe.

> **Golden rule:** animate only `transform`, `opacity`, `filter`, `box-shadow`,
> or `background-position`. Never animate `width`/`height`/`top`/`left`/`margin`
> (causes layout/CLS). All motion below already obeys this — keep it that way.

---

## 1. Motion tokens

Defined on `:root`. Use the **token**, never a hard-coded timing.

### Easings — pick by intent
| Token | Curve | Use for |
|---|---|---|
| `--ease-out-quint` | `cubic-bezier(.22,1,.36,1)` | Decisive UI settle — reveals, content entering |
| `--ease-spring` | `cubic-bezier(.34,1.56,.64,1)` | Playful overshoot — buttons, interactive pops, the toast |
| `--ease-smooth` | `cubic-bezier(.4,0,.2,1)` | Neutral material motion — nav, fills, color/shadow changes |
| `--ease-out-expo` | `cubic-bezier(.16,1,.3,1)` | Long luxurious deceleration — hero `[data-enter]` |

### Durations
| Token | Value | Use for |
|---|---|---|
| `--dur-fast` | `140ms` | Taps, tiny state flips, toast exit |
| `--dur-base` | `240ms` | Hovers, focus rings, card lift |
| `--dur-slow` | `420ms` | Scroll reveals, fill sweeps |
| `--dur-slower` | `680ms` | Hero entrances, ripple |

Example:
```css
.my-thing { transition: transform var(--dur-base) var(--ease-spring); }
```

---

## 2. Reveal API (scroll-triggered)

Add `data-reveal` to any element. `shared.js` (IntersectionObserver) adds
`.visible` when it scrolls into view. **Works everywhere** — this is the primary
mechanism, not a progressive enhancement.

### Direction values
| Attribute | From-state |
|---|---|
| `data-reveal` (no value) | Gentle rise (legacy default — still works) |
| `data-reveal="up"` | translateY(26px) |
| `data-reveal="down"` | translateY(-26px) |
| `data-reveal="left"` | translateX(-30px) |
| `data-reveal="right"` | translateX(30px) |
| `data-reveal="scale"` | scale(.92) |
| `data-reveal="blur"` | blur(10px) |
| `data-reveal="fade"` | opacity only |

```html
<h2 data-reveal>Default rise</h2>
<div data-reveal="left">Slides in from left</div>
<img data-reveal="scale" src="...">
```

### Staggered groups — `data-reveal-group`
Wrap a set of reveals in a `data-reveal-group` container. Each **direct child**
that has `data-reveal` gets an automatic incremental `--reveal-delay`
(70ms steps, capped at 12 items). No JS needed per page.

```html
<div class="feature-grid" data-reveal-group>
  <article data-reveal="up">Card 1</article>
  <article data-reveal="up">Card 2</article>   <!-- +70ms -->
  <article data-reveal="up">Card 3</article>   <!-- +140ms -->
</div>
```

You may also set `--reveal-delay` manually inline if you want bespoke timing.

### Re-reveal — `data-reveal-once="false"`
By default an element reveals **once** then is unobserved. Add
`data-reveal-once="false"` to keep it observed (re-animates each entry) — use
sparingly.

---

## 3. Page-load entrance — `data-enter`

For **above-the-fold hero content** that should animate on page load instead of
on scroll. `shared.js` adds `body.loaded` as soon as the DOM is ready
(`DOMContentLoaded`, via rAF with a `setTimeout` failsafe — it does **not** wait
for the full `load` event); that flips all `[data-enter]` elements to their
resting state.

| Attribute | From-state |
|---|---|
| `data-enter` (no value) | translateY(18px) rise |
| `data-enter="scale"` | scale(.94) |
| `data-enter="left"` / `="right"` | translateX(±26px) |
| `data-enter="fade"` | opacity only |

Stagger with `--enter-delay`:
```html
<h1 data-enter style="--enter-delay:0ms">Headline</h1>
<p  data-enter style="--enter-delay:120ms">Subhead</p>
<a class="btn btn-orange" data-enter style="--enter-delay:240ms"><span>CTA</span></a>
```

**Rule of thumb:** hero = `data-enter`; everything below the fold = `data-reveal`.

---

## 4. Buttons

Existing classes unchanged in markup. Behavior is now **calm idle, energy on
intent** (no more always-on pulsing).

| Class | Idle | Hover | Active |
|---|---|---|---|
| `.btn-orange` | Soft static glow | Lift + scale 1.03, shadow bloom, gradient shimmer, one shine sweep | scale .95 |
| `.btn-yellow` | Soft static glow | Lift + scale 1.03, shadow bloom, shimmer | scale .96 |
| `.btn-ghost` | Outlined | Dark fill sweep (L→R) + lift | scale .96 |
| `.btn-outline` | Outlined | Dark fill sweep (bottom→up) + lift | scale .96 |
| `.btn-dark` | Solid navy | Lift + shadow, navy deepen | scale .96 |

- **Arrow:** `<span class="arrow">→</span>` inside a `.btn` now **nudges 4px on
  hover** (no infinite bounce). Keep using `.arrow`.
- **Ripple:** automatic on every `.btn` click (JS). Don't add your own.
- **Sizes:** `.btn-sm` / `.btn-md` / `.btn-lg` unchanged.
- **`.btn-ghost` / `.btn-outline` require an inner `<span>`** for the fill to sit
  behind the label (existing requirement, unchanged).

### Magnetic CTA — `.btn-magnetic` (opt-in)
Add `class="btn btn-orange btn-magnetic"` to make a button subtly pull toward the
cursor (max 6px). **Use only on a page's single hero primary CTA.** Auto-disabled
on touch/coarse pointers and under reduced motion.

### Focus
All `.btn`, `.nav-btn`, `.sidebar-item`, nav/footer links get a `:focus-visible`
ring automatically (blue, or orange on CTAs, or sky on dark surfaces). Do **not**
remove outlines yourself.

---

## 5. Cards, lift & tilt

| Hook | Effect |
|---|---|
| `.card` | Hover: lift 4px + shadow bloom + blue-ward border glow (auto — applies to existing card markup) |
| `.lift` | Same lift, for any non-card block you want to feel interactive |
| `[data-tilt]` | 3D pointer-tilt (max 6deg), follows cursor, resets on leave (JS; touch/reduced-motion safe) |

`.card`/`.lift` only animate transform/shadow/border — they layer on top of your
existing card base styles without breaking layout. If a page already defines its
own `.card:hover`, that page rule wins (it's loaded after shared.css).

```html
<article class="card" data-tilt> ... </article>
<div class="lift"> promo block </div>
```

---

## 6. Parallax / scroll-linked (progressive enhancement)

Pure CSS scroll-timeline, **opt-in via class**. Where unsupported **or** under
reduced motion these are inert (static, fully visible) — safe to use anywhere.

| Class | Effect |
|---|---|
| `.parallax-slow` | Gentle ±24px translateY as it crosses the viewport |
| `.parallax-fast` | Stronger ±60px translateY |
| `.reveal-pop` | Scale+fade keyed to scroll position (entry→cover) |

**Caveat:** these are *enhancement only* — never put essential content behind
them assuming the motion fires. Treat them as "nice if the browser supports it".
**Budget: one hero-grade scroll moment per page.** Don't stack many.

---

## 7. Skeleton loading — `.skeleton`

Shimmering placeholder. Add `.skeleton` to a block (give it a width/height via
your own layout); it hides text and shimmers until you swap in real content.
```html
<div class="skeleton" style="height:1rem;width:60%"></div>
```
Reduced motion: shimmer stops (stays a flat placeholder).

---

## 8. Automatic — page agents do nothing

These are injected/handled globally; do **not** re-implement them per page:

- **Scroll-progress bar** — `shared.js` injects `<div class="scroll-progress">`
  as the first child of `<body>`. Gradient orange→blue→sky, top of viewport,
  scroll-timeline driven (no-op if unsupported). Don't add your own.
- **Custom scrollbar** — branded blue→dark thumb on `html/body` and overflow
  containers (WebKit + Firefox). Automatic.
- **Toast** — call `window.showToast(msg, type, duration)` (`type`:
  `success|error|info`). Springs in, snaps out faster. Don't build your own.
- **Anchor offset** — `:target { scroll-margin-top: 88px }` keeps anchored
  content clear of the fixed nav. Add `.scroll-mt` to any extra scroll target.
- **Nav scroll state** — add/remove of `nav.scrolled` (condense 68→58px, deeper
  blur/shadow) is wired by `nav.js`. CSS is here; behavior stays in nav.js.

---

## 9. Forms

`.form-input`, `.form-textarea` (and generic inputs/textareas/selects inside a
`<form>`) get a refined focus: blue border + soft `rgba(74,144,217,.18)` ring +
faint tint. Hooks:
- `.is-valid` → green success ring.
- `.field-error` / `.error-field` → red ring + **one-shot shake** (reduced-motion
  safe). Add the class when validation fails; remove to clear.

---

## 10. Reduced motion — guaranteed automatically

Under `prefers-reduced-motion: reduce` (handled in shared.css, last block):
- All transitions collapse to ~instant; infinite/looping animations cancelled.
- `[data-reveal]` / `[data-enter]` are shown immediately (no transform/filter).
- Parallax, tilt, magnetic, skeleton shimmer, button shine → neutralised.
- Scroll-progress bar stays (it's informative, not perceived motion).
- `scroll-behavior` forced to `auto`.

Page agents get this **for free** as long as they use the primitives above and
don't introduce their own infinite CSS animations.

---

## 11. DOs / DON'Ts for page agents

**DO**
- Use `data-reveal` (+ `data-reveal-group`) for below-the-fold sections.
- Use `data-enter` for the hero only.
- Use the motion tokens for any bespoke transition you add.
- Use `.card` / `.lift` / `[data-tilt]` for tactile surfaces.
- Keep ARIA/roles on interactive elements; rely on the global focus-visible ring.
- Limit yourself to **one hero-grade scroll moment per page** (a parallax or a
  `.reveal-pop`), kept tasteful.

**DON'T**
- ❌ Re-add infinite pulses/bounces (`pulse-orange`, `pulse-yellow`, `bounce-x`)
  to idle buttons — idle is intentionally calm now.
- ❌ Animate layout properties (width/height/top/left/margin) — transform/opacity
  only.
- ❌ Inject your own scroll-progress bar, scrollbar styling, or toast.
- ❌ Break or restyle fixed elements (`nav`, `.app-sidebar`, `.scroll-progress`,
  `.sticky-cta`).
- ❌ Put essential content behind parallax/scroll-timeline assuming it fires.
- ❌ Remove focus outlines without providing a `:focus-visible` replacement.

---

### Existing-class changes page agents must know
- **`.btn-orange` / `.btn-yellow`**: the constant `pulse-*` animation and the
  always-running shine loop were **removed**. Idle is a static glow; energy is on
  hover/active. Markup unchanged — pages render correctly, just calmer.
- **`.btn .arrow`**: infinite `bounce-x` removed → nudges on hover instead.
- **`nav.scrolled`**: now also reduces height (68→58px) and deepens blur/shadow,
  transitioned. Existing `nav.js` toggle still drives it.
- **`[data-reveal]`**: still defaults to a rise + `.visible`; richer directions +
  stagger added on top. Fully backward compatible.

_Files: `clearpath/assets/shared.css`, `clearpath/assets/shared.js`. This contract
is the source of truth — if markup and contract disagree, follow the contract._

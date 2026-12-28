// UI-only motion. Nothing in this module writes to the Three.js scene.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const desktop = matchMedia('(hover: hover) and (pointer: fine)')
const timers = new WeakMap()
export function layer(el, show) {
  clearTimeout(timers.get(el))
  el.inert = !show
  el.classList.toggle('is-open', show)
  el.classList.toggle('leaving', !show)
  if (show) el.hidden = false
  else
    timers.set(
      el,
      setTimeout(
        () => {
          el.hidden = true
          el.classList.remove('leaving')
        },
        reduced.matches ? 70 : 185
      )
    )
}

function slide(group, selector) {
  const pill = document.createElement('i')
  pill.className = 'motion-pill'
  pill.setAttribute('aria-hidden', 'true')
  group.prepend(pill)
  const measure = () => {
    const chosen = group.querySelector(selector)
    if (!chosen?.offsetWidth) return
    pill.style.width = chosen.offsetWidth + 'px'
    pill.style.height = chosen.offsetHeight + 'px'
    pill.style.transform = 'translateX(' + chosen.offsetLeft + 'px) translateY(' + chosen.offsetTop + 'px)'
    group.classList.add('sliding')
  }
  const changes = new MutationObserver(measure)
  const resize = new ResizeObserver(measure)
  resize.observe(group)
  for (const b of group.querySelectorAll('button')) {
    resize.observe(b)
    changes.observe(b, { attributes: true, attributeFilter: ['class', 'aria-pressed'] })
  }
  measure()
}
export function setupMotion() {
  const display = matchMedia('(display-mode: standalone)')
  const mode = () =>
    document.documentElement.classList.toggle('is-standalone', display.matches || !!navigator.standalone)
  display.addEventListener('change', mode)
  mode()
  slide(document.querySelector('nav'), '.view[aria-pressed="true"]')
  slide(document.querySelector('#light'), 'button.chosen')
  for (const selector of ['.vf-lenses', '.lib-chips'])
    slide(document.querySelector(selector), 'button[aria-pressed="true"]')
  const magnetic =
    'nav button, [data-v="take"], [data-roll="save"], [data-roll="keep"], [data-roll="reload"], [data-do="export"], #load-step, .lib-accent'
  let last
  function restore() {
    if (!last) return
    last.style.removeProperty('--mx')
    last.style.removeProperty('--my')
    last = null
  }
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!desktop.matches || reduced.matches || e.pointerType !== 'mouse' || e.buttons) return restore()
      const b = e.target.closest?.(magnetic)
      if (b !== last) restore()
      if (!b || b.disabled) return
      const r = b.getBoundingClientRect()
      const x = e.clientX - r.x - r.width / 2,
        y = e.clientY - r.y - r.height / 2
      const strength = Math.min(0.084, 2.5 / Math.max(1, Math.hypot(x, y)))
      b.style.setProperty('--mx', x * strength + 'px')
      b.style.setProperty('--my', y * strength + 'px')
      last = b
    },
    { passive: true }
  )
  for (const e of ['pointerleave', 'pointerdown', 'pointercancel']) document.addEventListener(e, restore)
  addEventListener('blur', restore)
}
export function firstFrame() {
  const worker = document.querySelector('link[rel="manifest"]')?.dataset.shell
  if (worker && isSecureContext && location.protocol !== 'file:' && navigator.serviceWorker)
    navigator.serviceWorker.register('./' + worker, { scope: './', updateViaCache: 'none' }).catch(() => {})
  const veil = document.querySelector('#splash')
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      veil.classList.add('ready')
      setTimeout(() => veil.remove(), reduced.matches ? 140 : 540)
    })
  )
}

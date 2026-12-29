// WebGL, fixed overlays and pointer coordinates share CSS pixels, including
// the area behind the home indicator. Insets are padding for controls only.
export function watchViewport(onChange) {
  const root = document.documentElement
  const display = matchMedia('(display-mode: standalone)')
  const visual = window.visualViewport
  const size = {}
  let frame, timer

  function measure() {
    frame = 0
    const standalone = display.matches || !!navigator.standalone
    const width = window.innerWidth
    const visible = visual && Math.abs(visual.scale - 1) < 0.01 ? visual : null
    const keyboard =
      visible && innerHeight - visible.height > 100 && document.body.classList.contains('library-open')
    let height = keyboard ? innerHeight : Math.ceil(visible?.height || innerHeight)
    if (!width || !height) return

    // On iOS a translucent status bar can be subtracted at standalone launch
    // even though the page starts at y=0. Never expand a tab or split window.
    if (standalone && navigator.standalone !== undefined) {
      const portrait = width < height
      const short = Math.min(screen.width, screen.height)
      const long = Math.max(screen.width, screen.height)
      const gap = (portrait ? long : short) - height
      if (Math.abs(width - (portrait ? short : long)) <= 1 && gap > 0 && gap <= 96) height += gap
    }
    root.classList.toggle('is-standalone', standalone)
    root.classList.toggle('keyboard-open', !!keyboard)
    if (keyboard) {
      root.style.setProperty('--keyboard-top', visible.offsetTop + 'px')
      root.style.setProperty('--keyboard-room', Math.floor(visible.height) + 'px')
      const field = document.activeElement
      if (field?.matches('#library :is(input, textarea)')) {
        field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    }

    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    if (width === size.width && height === size.height && ratio === size.ratio) return
    const initial = !size.width
    Object.assign(size, { width, height, ratio })
    root.style.setProperty('--desk-h', height + 'px')
    if (!initial) onChange()
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(measure)
  }
  // Safe areas and visual viewport metrics can settle after pageshow / rotation.
  function settle() {
    schedule()
    clearTimeout(timer)
    timer = setTimeout(schedule, 350)
  }
  measure()
  for (const event of ['resize', 'orientationchange', 'pageshow']) addEventListener(event, settle)
  document.addEventListener('visibilitychange', settle)
  display.addEventListener('change', settle)
  visual?.addEventListener('resize', schedule)
  visual?.addEventListener('scroll', schedule)
  return size
}

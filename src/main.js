import './style.css'
import './finder.css'
import './library.css'
import './roll.css'
import './motion.css'
import { contactSheet } from './roll.js'
import { setupMotion, firstFrame } from './motion.js'
import { captureEngine } from './capture.js'
import { createFinder } from './finder.js'
import { createLibrary } from './library.js'
import { tapeStore } from './tape-store.js'
import { studio } from './studio.js'
import { watchViewport } from './viewport.js'
import { presets, crop } from './art.js'
import { Sound } from './audio.js'
import { cameraMechanics } from './mechanics.js'
import { Prints } from './prints.js'
import { hud } from './hud.js'
import { bindInput } from './input.js'
import { clamp, tapes, themes, keyNames, pad, ease } from './config.js'

const state = {
  power: 'OFF',
  bay: 'CLOSED',
  step: 'idle',
  remaining: 10,
  ev: 0,
  theme: 0,
  volume: 0.62,
  muted: false,
  mode: 'stop',
  open: false,
  time: 0,
  tape: 0,
  source: 0,
  lens: 1,
  finder: false,
  exchanging: false,
  tapeLift: 0,
  tapeTurn: 0,
}
const el = document.querySelector('#desk')
const store = tapeStore((...a) => ui.toast(...a))
const size = watchViewport(() => {
  world.resize()
  wake()
})
const world = studio(el, size)
const sound = new Sound()
const prints = new Prints(world, sound)
const frames = presets()
const ui = hud(document.querySelector('#hud'), frames, dispatch)
const mechanics = cameraMechanics(world, state, prints, sound, ui)
const source = captureEngine({ state, frames, ui, mechanics, wake })
const finder = createFinder({ world, state, ui, frames, mechanics, prints, source, dispatch, mechanism })
const library = createLibrary({ state, store, sound, ui, loadTape, unload, world, mechanism })
const roll = contactSheet({ ui, prints, world, state, mechanics, dispatch, mechanism, library })
setupMotion()
let changeTicket = 0,
  exchange
// Let static frames sleep. A moving tape still uses the audio clock for transport.
let activeUntil = performance.now() + 3000,
  shadowsUntil = activeUntil
function wake() {
  activeUntil = performance.now() + 3000
}
function mechanism() {
  wake()
  shadowsUntil = performance.now() + 1950
}
for (const event of ['pointermove', 'pointerleave', 'wheel', 'keydown', 'resize', 'pageshow', 'focus']) {
  addEventListener(event, wake, { capture: true, passive: true })
}
for (const event of ['pointerdown', 'pointerup', 'pointercancel', 'click'])
  addEventListener(event, wake, { capture: true, passive: true })
world.renderer.shadowMap.autoUpdate = false

addEventListener('pagehide', () => {
  source.stop()
  library.close()
  cancelExchange()
  setMode('stop')
})
async function importFiles(files, drop = false) {
  if (roll.confirming) return
  ui.panel()
  const file = files.find(
    (f) => f.type.startsWith('image/') || /\.(jpe?g|png|avif|webp|gif|bmp)$/i.test(f.name)
  )
  if (file) {
    try {
      const img = await createImageBitmap(file)
      let src
      try {
        src = crop(img)
      } finally {
        img.close()
      }
      source.select(-1, src)
      ui.toast(state.power === 'OFF' ? '照片已就绪 · 按 P 开机' : '照片已就绪 · 按 S 拍摄')
    } catch {
      ui.toast('无法读取这张照片，请使用 JPEG、PNG 或 WebP')
    }
  }
  const music = files.filter((f) => f !== file && !f.type.startsWith('image/'))
  if (music.length) {
    if (finder.active) finder.exit()
    await library.importFiles(music, drop)
  }
}
const now = () => (sound.ac?.state === 'running' ? sound.ac.currentTime : performance.now() / 1000)
let lastTransport = now()
function setMode(id) {
  state.mode = id
  if (tapes[state.tape].external) sound.stop()
  else sound.start(id, state.tape, state.time)
  lastTransport = now()
}
function cancelExchange() {
  changeTicket++
  state.tapeLift = state.tapeTurn = 0
  state.exchanging = false
  exchange = null
}
function install(t, buffer) {
  const index = tapes.indexOf(t)
  if (index === state.tape) world.deck.media.change(t)
  state.tape = index
  state.time = 0
  sound.local = buffer
  library.sync()
}
function unload(t) {
  if (exchange?.t === t || tapes[state.tape] === t) {
    cancelExchange()
    setMode('stop')
    state.open = false
    install(tapes[0], null)
    mechanism()
  }
}
async function loadTape(t, automatic = true) {
  if (!t || !tapes.includes(t)) return
  const ticket = ++changeTicket
  try {
    if (exchange) {
      exchange = null
      state.tapeLift = state.tapeTurn = 0
    }
    setMode('stop')
    if (automatic) {
      world.deck.press('stop')
      sound.button('stop')
    }
    state.exchanging = automatic
    exchange = { t, phase: 'decode', advance: automatic }
    let buffer = null
    if (t.local) buffer = await sound.decode(t.blob)
    if (ticket !== changeTicket || !tapes.includes(t)) return
    mechanism()
    if (!automatic) {
      const play = exchange.advance
      install(t, buffer)
      cancelExchange()
      sound.button('reload')
      ui.toast('TAPE ' + pad(state.tape + 1) + ' · ' + t.name.slice(0, 36))
      if (play) transport('play')
      return
    }
    exchange = { t, buffer, phase: 'stop', age: 0 }
  } catch {
    if (ticket !== changeTicket) return
    cancelExchange()
    ui.toast('这盒磁带无法解码，请重新绑定标准音频', 3200)
  }
}
function changeTape(dt) {
  const x = exchange
  if (!x || x.phase === 'decode') return
  x.age += dt
  const step = (name) => {
    x.phase = name
    x.age = 0
  }
  if (x.phase === 'stop' && x.age >= 0.12) {
    state.open = true
    world.deck.press('eject')
    sound.button('eject')
    step('open')
  } else if (x.phase === 'open' && x.age >= 0.61) {
    sound.foley('pull')
    step('out')
  } else if (x.phase === 'out' || x.phase === 'in') {
    const out = x.phase === 'out'
    const u = clamp(x.age / 0.53)
    const k = out ? u : 1 - u
    state.tapeLift = ease(k / 0.78)
    state.tapeTurn = (out ? 1 : -1) * ease((k - 0.76) / 0.24)
    if (u === 1) {
      if (out) {
        install(x.t, x.buffer)
        sound.button('reload')
        step('in')
      } else {
        state.open = false
        sound.foley('seated')
        step('shut')
      }
    }
  } else if (x.phase === 'shut' && x.age >= 0.58) {
    cancelExchange()
    if (!x.t.external) transport('play')
    else ui.toast('外链磁带已装入 · 在磁带库打开原链接或绑定音频', 3600)
  }
}
function transport(id) {
  mechanism()
  if (exchange) {
    if (id === 'stop' || id === 'eject') cancelExchange()
    else if (exchange.phase === 'decode' && (id === 'play' || id === 'toggle')) {
      exchange.advance = true
      return
    } else {
      ui.toast('正在换带，请稍候', 900)
      return
    }
  }
  if (id === 'toggle') id = state.mode === 'play' ? 'pause' : 'play'
  if (id === 'tape') {
    if (!state.open) return transport('eject')
    return loadTape(tapes[(state.tape + 1) % tapes.length], false)
  }
  const current = tapes[state.tape]
  if (current.external && ['ff', 'rew'].includes(id)) {
    ui.toast('外链卡片无法快进或快退 · 可绑定本地音频')
    return
  }
  if (current.external && (id === 'play' || (id === 'pause' && state.mode === 'pause')))
    library.externalPlay(current)
  if (id === 'eject') {
    setMode('stop')
    state.open = !state.open
    if (state.open) ui.toast('点击舱内磁带换带 · 按 E 合舱')
  } else {
    if (['play', 'ff', 'rew'].includes(id)) state.open = false
    if (id === 'play' && state.time >= tapes[state.tape].duration - 0.002) state.time = 0
    if (id === 'pause' && state.mode === 'pause') id = 'play'
    setMode(id === 'pause' && state.mode !== 'play' ? 'stop' : id)
    if (sound.failed) ui.toast('当前浏览器无法启用音频')
  }
  world.deck.press(id)
  sound.button(id)
}
function advance() {
  const t = now(),
    dt = Math.max(0, t - lastTransport)
  lastTransport = t
  const speed = { play: 1, ff: 14, rew: -14, stop: 0, pause: 0 }[state.mode]
  if (!speed) return 0
  if (tapes[state.tape].external) return dt * speed * 0.238
  const old = state.time,
    max = tapes[state.tape].duration
  state.time = clamp(old + dt * speed, 0, max)
  if ((speed > 0 && state.time >= max) || (speed < 0 && state.time <= 0)) transport('stop')
  return (state.time - old) * 0.238
}

function dispatch(action) {
  mechanism()
  if (roll.confirming) {
    if (action === 'escape') roll.dismiss()
    return
  }
  if (action === 'escape') {
    if (finder.active) return finder.exit()
    if (library.visible) return library.close()
    if (ui.active) ui.panel()
    else if (prints.focus) prints.putDown()
    else if (roll.visible) roll.show(false)
    else {
      roll.show(false)
      world.setView(0)
    }
    return
  }
  if (action === 'finder') {
    if (finder.active) return finder.exit()
    if (input.pressed) return
    library.close()
    return finder.enter()
  }
  if (action === 'library') {
    if (finder.active) return finder.exit('library')
    if (prints.focus) return
    ui.panel()
    return library.visible ? library.close() : library.open()
  }
  if (action === 'lens') {
    source.setLens((state.lens + 1) % 3)
    if (!finder.active) ui.toast(world.cam.optics.ring.userData.title, 950)
    return
  }
  if (finder.active && (['power', 'reload'].includes(action) || action.startsWith('view')))
    return finder.exit(action)
  if (action === 'camera') action = !state.remaining && state.bay === 'CLOSED' ? 'reload' : 'view1'
  if (action === 'reload') return roll.request()
  if (action === 'down') return prints.putDown()
  if (action === 'flip') return prints.flip()
  if (action === 'export') return roll.exportFocus()
  if (action === 'mute') {
    state.muted = !state.muted
    sound.set(state.volume, state.muted)
    if (state.muted) library.collapsePlayer()
    ui.toast(state.muted ? '已静音' : '声音已开启', 1100)
    return
  }
  if (keyNames.includes(action) || action === 'toggle' || action === 'tape') {
    transport(action)
    return
  }
  if (prints.focus) {
    if (action.startsWith('view')) prints.putDown()
    else return
  }
  if (action === 'power') return mechanics.powerToggle()
  if (action === 'roll') action = 'view3'
  if (action === 'latest') action = 'print' + (prints.items.length - 1)
  if (action.startsWith('print')) {
    const p = prints.items[Number(action.slice(-1))]
    if (p && !prints.pick(p.root)) ui.toast('相纸正在吐出')
    return
  }
  if (action === 'deck') action = 'view2'
  if (action.startsWith('view')) {
    const i = Number(action.slice(-1))
    ui.panel()
    library.close()
    world.setView(i)
    roll.show(i === 3)
  }
  if (action.startsWith('theme')) {
    state.theme = Number(action.slice(-1))
    ui.toast(themes[state.theme].title + '  /  ' + themes[state.theme].id, 1250)
  }
  if (action.startsWith('frame')) source.select(Number(action.slice(-1)))
  if (action === 'image') ui.nodes.picture.click()
  if (action === 'audio') library.open('files')
  if (action === 'webcam') source.open()
  if (action === 'shutter') {
    if (prints.busy) {
      ui.toast('请等相纸完全吐出', 1200)
      return
    }
    if (!mechanics.allowShot()) return
    if (prints.replacing) return
    if (source.busy) {
      ui.toast('摄像头正在切换')
      return
    }
    if (finder.active && !finder.ready) return
    const raw = source.frame()
    if (!raw) {
      ui.toast('等待画面就绪')
      return
    }
    const immersive = finder.active && finder.fire()
    const print = prints.shoot(raw, state.ev)
    if (immersive) print.age = -0.6
    last = performance.now()
    sound.shutter()
    world.cam.fire()
    state.remaining--
    if (!immersive) world.framePrints()
    if (!state.remaining) ui.toast('本盒已拍完 · 点击机身或底栏装填', 4200)
  }
}
const input = bindInput({ world, state, prints, ui, sound, dispatch, importFiles, mechanics, library })
let last = performance.now(),
  dark = 0
function frame(ms) {
  const dt = clamp((ms - last) / 1000, 0, 0.35)
  last = ms
  if (
    ms > activeUntil &&
    !input.pressed &&
    !world.moving &&
    !mechanics.moving &&
    !source.stream &&
    !source.busy &&
    !finder.active &&
    !exchange &&
    (state.mode === 'stop' || state.mode === 'pause') &&
    !prints.items.some((p) => p.progress.value < 1)
  )
    return
  world.renderer.shadowMap.needsUpdate =
    ms < shadowsUntil || prints.busy || !!prints.focus || mechanics.moving || state.exchanging
  mechanics.update(dt)
  changeTape(dt)
  const travel = advance()
  source.update(dt, ms)
  if (finder.active) finder.update(dt, ms)
  else world.updateView(dt, !!input.pressed || !!prints.focus)
  const flash = world.cam.update(dt, state.ev, state.remaining)
  dark = world.lights(dt, state.theme, flash)
  world.deck.update(dt, state, travel, sound.rms(), dark)
  prints.update(dt)
  ui.update(state, prints, world)
  roll.update(ms)
  if (!finder.covered) world.render(prints.focus?.root, prints.lift.x)
}
frame(last)
firstFrame()
world.renderer.setAnimationLoop(frame)
if (import.meta.env.DEV || new URLSearchParams(location.search).has('qa'))
  window.desk = {
    world,
    prints,
    state,
    sound,
    ui,
    input,
    dispatch,
    mechanics,
    source,
    finder,
    library,
    tapes,
    roll,
  }

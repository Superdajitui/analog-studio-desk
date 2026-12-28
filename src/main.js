import './style.css'
import { studio } from './studio.js'
import { presets, crop } from './art.js'
import { Sound } from './audio.js'
import { cameraMechanics } from './mechanics.js'
import { Prints } from './prints.js'
import { hud } from './hud.js'
import { bindInput } from './input.js'
import { clamp, tapes, frameNames, themes, keyNames, pad } from './config.js'

const state = {
  power: 'ON',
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
}
const el = document.querySelector('#desk')
const world = studio(el)
const sound = new Sound()
const prints = new Prints(world, sound)
const frames = presets()
const ui = hud(document.querySelector('#hud'), frames, dispatch)
const mechanics = cameraMechanics(world, state, prints, sound, ui)
let source = frames[0],
  stream,
  sourceRequest = 0,
  lastPreview = 0,
  audioRequest = 0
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

// Camera sources are held in memory and never uploaded.
function stopVideo() {
  sourceRequest++
  if (stream) stream.getTracks().forEach((track) => track.stop())
  stream = null
  ui.video.srcObject = null
  ui.video.hidden = true
}
function selectSource(i, src = frames[i], name = frameNames[i]) {
  wake()
  stopVideo()
  source = src
  state.source = i
  ui.showSource(i, src, name)
}
async function webcam() {
  stopVideo()
  const request = sourceRequest
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Error()
    const video = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
    })
    if (request !== sourceRequest) {
      video.getTracks().forEach((t) => t.stop())
      return
    }
    stream = video
    ui.video.srcObject = video
    await ui.video.play()
    if (request !== sourceRequest) return
    state.source = -2
    source = ui.video
    ui.video.hidden = false
    ui.showSource(-2, crop(source), '实时取景')
    video.getVideoTracks()[0].onended = () => {
      if (request === sourceRequest) {
        selectSource(0)
        ui.toast('摄像头已断开，已切回光影建筑')
      }
    }
    ui.toast('实时取景已开启 · 切换画面即可关闭')
  } catch {
    if (request === sourceRequest) {
      selectSource(0)
      ui.toast('摄像头不可用，已切回光影建筑', 3400)
    }
  }
}
addEventListener('pagehide', () => {
  if (stream) selectSource(0)
  setMode('stop')
})
async function importFile(file) {
  ui.panel()
  if (file.type.startsWith('image/') || /\.(jpe?g|png|avif|webp|gif|bmp)$/i.test(file.name)) {
    try {
      const img = await createImageBitmap(file)
      const src = crop(img)
      img.close()
      selectSource(-1, src, '本地照片')
      ui.toast('照片已就绪 · 按 S 拍摄')
    } catch {
      ui.toast('无法读取这张照片，请使用 JPEG、PNG 或 WebP')
    }
    return
  }
  if (file.type.startsWith('audio/') || /\.(mp3|wav|m4a|aac|flac|ogg)$/i.test(file.name)) {
    const id = ++audioRequest
    try {
      const data = await sound.decode(file)
      if (id !== audioRequest) return
      sound.local = data
      tapes[3] = {
        ...tapes[1],
        name: file.name,
        duration: data.duration,
        local: true,
        paper: '#d8d5c2',
        color: 0x818e79,
        bands: ['#385545', '#667b5a', '#a4aa85'],
      }
      state.open = false
      state.tape = 3
      state.time = 0
      world.deck.media.change(tapes[3])
      transport('play')
      ui.toast('已装入本地磁带 · ' + file.name.slice(0, 36))
    } catch {
      ui.toast('浏览器无法解码此音频，请尝试 MP3、WAV 或 M4A')
    }
    return
  }
  ui.toast('请选择照片或音频文件')
}
const now = () => (sound.ac?.state === 'running' ? sound.ac.currentTime : performance.now() / 1000)
let lastTransport = now()
function setMode(id) {
  state.mode = id
  sound.start(id, state.tape, state.time)
  lastTransport = now()
}
function transport(id) {
  mechanism()
  if (id === 'toggle') id = state.mode === 'play' ? 'pause' : 'play'
  if (id === 'tape') {
    if (!state.open) return transport('eject')
    state.tape = (state.tape + 1) % tapes.length
    state.time = 0
    sound.button('reload')
    ui.toast('TAPE ' + pad(state.tape + 1) + ' · ' + tapes[state.tape].name.slice(0, 36))
    return
  }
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
  const old = state.time,
    max = tapes[state.tape].duration
  state.time = clamp(old + dt * speed, 0, max)
  if ((speed > 0 && state.time >= max) || (speed < 0 && state.time <= 0)) transport('stop')
  return (state.time - old) * 0.238
}

function dispatch(action) {
  mechanism()
  if (action === 'escape') {
    if (ui.active) ui.panel()
    else if (prints.focus) prints.putDown()
    else world.setView(0)
    return
  }
  if (action === 'down') return prints.putDown()
  if (action === 'flip') return prints.flip()
  if (action === 'export') {
    prints.export().catch(() => ui.toast('相纸导出失败，请重试'))
    return
  }
  if (action === 'mute') {
    state.muted = !state.muted
    sound.set(state.volume, state.muted)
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
  if (action === 'latest') action = 'print' + (prints.items.length - 1)
  if (action.startsWith('print')) {
    const p = prints.items[Number(action.slice(-1))]
    if (p && !prints.pick(p.root)) ui.toast('相纸正在吐出')
    return
  }
  if (action === 'camera') action = !state.remaining && state.bay === 'CLOSED' ? 'reload' : 'view1'
  if (action === 'deck') action = 'view2'
  if (action.startsWith('view')) {
    const i = Number(action.slice(-1))
    ui.panel()
    world.setView(i)
    if (i === 3 && !prints.items.length) ui.toast('按 S 拍摄第一张相纸')
  }
  if (action.startsWith('theme')) {
    state.theme = Number(action.slice(-1))
    ui.toast(themes[state.theme].title + '  /  ' + themes[state.theme].id, 1250)
  }
  if (action.startsWith('frame')) selectSource(Number(action.slice(-1)))
  if (action === 'image') ui.nodes.picture.click()
  if (action === 'audio') ui.nodes.music.click()
  if (action === 'webcam') webcam()
  if (action === 'shutter') {
    if (prints.busy) {
      ui.toast('请等相纸完全吐出', 1200)
      return
    }
    if (!mechanics.allowShot()) return
    let raw = source
    if (state.source === -2) {
      try {
        raw = crop(source)
      } catch {
        selectSource(0)
        raw = source
        ui.toast('取景中断，已使用光影建筑')
      }
    }
    prints.shoot(raw, state.ev)
    last = performance.now()
    sound.shutter()
    world.cam.fire()
    state.remaining--
    world.framePrints()
    if (!state.remaining) ui.toast('本盒已拍完 · 点击机身或底栏装填', 4200)
  }
  if (action === 'reload') mechanics.reload()
}
const input = bindInput({ world, state, prints, ui, sound, dispatch, importFile, mechanics })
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
    !stream &&
    (state.mode === 'stop' || state.mode === 'pause') &&
    !prints.items.some((p) => p.progress.value < 1)
  )
    return
  world.renderer.shadowMap.needsUpdate = ms < shadowsUntil || prints.busy || !!prints.focus || mechanics.moving
  mechanics.update(dt)
  const travel = advance()
  world.updateView(dt, !!input.pressed || !!prints.focus)
  const flash = world.cam.update(dt, state.ev, state.remaining)
  dark = world.lights(dt, state.theme, flash)
  world.deck.update(dt, state, travel, sound.rms(), dark)
  prints.update(dt)
  if (state.source === -2 && ms - lastPreview > 90 && source.readyState >= 2) {
    lastPreview = ms
    const w = source.videoWidth,
      h = source.videoHeight,
      s = Math.min(w, h)
    ui.preview.drawImage(source, (w - s) / 2, (h - s) / 2, s, s, 0, 0, 152, 152)
  }
  ui.update(state, prints, world)
  world.render(prints.focus?.root, prints.lift.x)
}
frame(last)
world.renderer.setAnimationLoop(frame)
if (import.meta.env.DEV || new URLSearchParams(location.search).has('qa'))
  window.desk = { world, prints, state, sound, ui, input, dispatch, mechanics }

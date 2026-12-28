import { frameNames, lenses, clamp, damp } from './config.js'
import { paper } from './art.js'
import { canvas } from './textures.js'

export function identify(label = '') {
  const front = /front|user|facetime|前置|自拍/i.test(label)
  const rear = /back|rear|environment|后置|背面/i.test(label)
  const lens = /tele|zoom|[23]\s*[x×]|长焦|远摄/i.test(label)
    ? 2
    : /ultra|0[.,][56]|超广角/i.test(label)
      ? 0
      : /main|standard|normal|back camera 0|1\s*[x×]|主摄|中焦/i.test(label)
        ? 1
        : /wide|广角/i.test(label)
          ? 0
          : null
  return { front, rear: !front && (rear || lens !== null), lens: front ? null : lens }
}
const halt = (s) => s?.getTracks().forEach((t) => t.stop())
export function captureEngine({ state, frames, ui, mechanics, wake }) {
  const video = ui.video,
    customBindings = new Map()
  let stream,
    devices = [],
    chosen = null,
    request = 0,
    queue = Promise.resolve(),
    busy = false
  let panX = 0,
    panY = 0,
    stored = 0,
    uploaded,
    front = false,
    mirror = true,
    source = frames[0]
  let frameDirty = true,
    thumbAt = 0,
    zoom = 1.055 / 0.6,
    signal = 0,
    lastLabel = ''
  const thumb = ui.preview
  const invalidate = () => {
    frameDirty = true
    signal++
    wake()
  }
  function stop() {
    halt(stream)
    stream = null
    video.pause()
    video.srcObject = null
    video.hidden = true
  }
  function select(i, image = frames[i]) {
    ++request
    stop()
    busy = false
    if (i === -1 && image) uploaded = image
    stored = i
    source = i === -1 ? uploaded : frames[i]
    state.source = i
    front = false
    chosen = null
    panX = panY = 0
    ui.showSource(i, source, i === -1 ? '本地照片' : frameNames[i])
    invalidate()
  }
  function list(entries) {
    const seen = new Set()
    devices = []
    let count = 0
    for (const d of entries) {
      if (d.kind !== 'videoinput' || !d.deviceId || seen.has(d.deviceId)) continue
      seen.add(d.deviceId)
      count++
      const info = identify(d.label)
      devices.push({
        id: d.deviceId,
        name: d.label || '摄像头 ' + count,
        number: count,
        ...info,
        lens: customBindings.has(d.deviceId) ? customBindings.get(d.deviceId) : info.lens,
      })
    }
    devices.sort((a, b) => a.front - b.front || (a.lens ?? 3) - (b.lens ?? 3) || a.number - b.number)
  }
  const preferred = (i) => {
    const candidates = devices.filter((d) => !d.front && d.lens === i)
    return candidates.find((d) => customBindings.get(d.id) === i) || candidates[0]
  }
  function match(i) {
    // A physical telephoto cannot widen its field digitally. Fall back to the main or wider sensor.
    const direct = preferred(i)
    if (direct) return direct
    if (i === 2) return preferred(1) || preferred(0)
    if (i === 1) return preferred(0) || devices.find((x) => !x.front && x.lens !== 2)
    return preferred(1) || devices.find((x) => !x.front && x.lens !== 2)
  }
  function targetZoom() {
    const factor = lenses[state.lens].zoom
    if (!stream) return (1.055 * factor) / 0.6
    if (front || devices.filter((x) => !x.front).length <= 1) return factor / 0.6
    const base = chosen?.lens
    if (base === 2) return 1
    if (base === 1 && preferred(0)) return Math.max(1, factor)
    return Math.max(1, factor / 0.6)
  }
  async function cameras() {
    try {
      return await navigator.mediaDevices.enumerateDevices()
    } catch {
      return []
    }
  }
  function open({ facing = 'environment', id = '', manual = false, auto = true } = {}) {
    const n = ++request
    stop()
    busy = true
    invalidate()
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      select(stored)
      ui.toast('实时取景需要 HTTPS 或本机安全环境，已切回模拟取景', 3500)
      return Promise.resolve()
    }
    // Serializing requests also covers a switch while the permission sheet is still visible.
    queue = queue.then(async () => {
      if (n !== request) return
      let live
      try {
        const constraints = { width: { ideal: 1920 }, height: { ideal: 1440 } }
        const get = (options) =>
          navigator.mediaDevices.getUserMedia({ audio: false, video: { ...constraints, ...options } })
        try {
          live = await get(id ? { deviceId: { exact: id } } : { facingMode: { ideal: facing } })
        } catch (err) {
          if (n !== request) return
          if (!id || err.name === 'NotAllowedError') throw err
          live = await get({ facingMode: { ideal: facing } })
          ui.toast('指定镜头不可用，已改用系统相机')
        }
        if (n !== request) {
          halt(live)
          return
        }
        stream = live
        // Labels and the physical camera list are frequently hidden until permission is granted.
        const entries = await cameras()
        if (n !== request) {
          halt(live)
          return
        }
        list(entries)
        const track = live.getVideoTracks()[0]
        const settings = track.getSettings?.() || {}
        const deviceId = settings.deviceId || id
        chosen = devices.find((d) => d.id === deviceId) ||
          devices.find((d) => d.name === track.label) || {
            id: deviceId,
            name: track.label || '系统相机',
            ...identify(track.label),
          }
        front = settings.facingMode
          ? settings.facingMode === 'user'
          : chosen.front || (!chosen.rear && facing === 'user')
        if (front && chosen.id) chosen.front = true
        if (manual && chosen.lens != null && !front) mechanics.setLens(chosen.lens)
        const best = !front && auto && match(state.lens)
        if (best && best.id !== chosen.id && chosen.id) {
          open({ id: best.id, auto: false })
          return
        }
        video.srcObject = live
        video.hidden = false
        video.style.transform = front ? 'scaleX(-1)' : ''
        await video.play()
        if (n !== request) {
          halt(live)
          return
        }
        if (!video.videoWidth) throw Error('empty stream')
        source = video
        state.source = -2
        panX = panY = 0
        busy = false
        zoom = targetZoom()
        ui.showSource(-2, video, front ? '前置取景' : '实时取景')
        track.onended = () => {
          if (n === request) {
            select(stored)
            ui.toast('摄像头已断开，已恢复模拟取景')
          }
        }
        if ((facing === 'user' && !front) || (facing === 'environment' && front && !manual))
          ui.toast('仅找到当前摄像头，焦段可用数字裁切切换')
        else if (!manual && auto && !state.finder) ui.toast('实时取景已开启 · 选择画面可关闭')
        invalidate()
      } catch {
        halt(live)
        if (n !== request) return
        select(stored)
        ui.toast('摄像头不可用或未获授权，已恢复模拟取景', 3400)
      }
    })
    return queue
  }
  function switchSide() {
    const user = state.source === -2 && !front
    const target = user ? devices.find((d) => d.front) : match(state.lens)
    return open({ id: target?.id, facing: user ? 'user' : 'environment' })
  }
  function setLens(i) {
    if (!lenses[i]) return
    mechanics.setLens(i)
    const next = match(i)
    if (!front && (stream || state.source === -2) && next && next.id !== chosen?.id)
      open({ id: next.id, auto: false })
    invalidate()
  }
  function bind(i) {
    if (!chosen?.id || front) return
    if (i === -1) {
      customBindings.delete(chosen.id)
      chosen.lens = identify(chosen.name).lens
      if (chosen.lens != null) mechanics.setLens(chosen.lens)
      invalidate()
      ui.toast('已恢复自动识别')
      return
    }
    for (const d of devices)
      if (d.id !== chosen.id && customBindings.get(d.id) === i) {
        customBindings.delete(d.id)
        d.lens = identify(d.name).lens
      }
    chosen.lens = i
    customBindings.set(chosen.id, i)
    mechanics.setLens(i)
    invalidate()
    ui.toast('此摄像头已绑定 ' + lenses[i].mm + 'mm')
  }
  // Cover the same portrait gate on every surface, retaining the full source for recomposition.
  function gate(w, h) {
    const sw = Math.min(w, (h * paper.imageW) / paper.imageH) / Math.max(1, zoom)
    return { sw, sh: (sw * paper.imageH) / paper.imageW }
  }
  function draw(c, preview = true) {
    const src = source
    const w = src.videoWidth || src.width,
      h = src.videoHeight || src.height
    if (!w || !h || (src === video && video.readyState < 2)) return false
    const { sw, sh } = gate(w, h)
    const dw = c.canvas.width,
      dh = c.canvas.height
    c.save()
    if (front && (preview || mirror)) {
      c.translate(dw, 0)
      c.scale(-1, 1)
    }
    c.drawImage(src, (w - sw) * (0.5 + panX), (h - sh) * (0.5 + panY), sw, sh, 0, 0, dw, dh)
    c.restore()
    return true
  }
  function pan(dx, dy) {
    if (state.source === -2) return
    const { width: w, height: h } = source
    const { sw, sh } = gate(w, h)
    panX = clamp(panX - (dx * sw) / Math.max(1, w - sw), -0.5, 0.5)
    panY = clamp(panY - (dy * sh) / Math.max(1, h - sh), -0.5, 0.5)
    frameDirty = true
    wake()
  }
  function frame() {
    const c = canvas(paper.imageW, paper.imageH)
    if (!draw(c, false)) return null
    return c.canvas
  }
  function update(dt, ms) {
    const target = targetZoom()
    if (Math.abs(target - zoom) > 0.0005) {
      zoom = damp(zoom, target, 12, dt)
      frameDirty = true
    } else zoom = target
    if (!busy && (frameDirty || (state.source === -2 && ms - thumbAt > 80))) {
      draw(thumb)
      thumbAt = ms
      frameDirty = false
    }
    const label =
      (state.source === -2 ? (front ? 'FRONT' : 'REAR') : state.source === -1 ? 'PHOTO' : 'SIM VIEW') +
      ' · ' +
      lenses[state.lens].mm +
      'mm'
    if (label !== lastLabel) {
      lastLabel = label
      signal++
    }
  }
  navigator.mediaDevices?.addEventListener?.('devicechange', async () => {
    if (!stream) return
    const n = request,
      entries = await cameras()
    if (n === request) {
      list(entries)
      chosen = devices.find((d) => d.id === chosen?.id) || chosen
      invalidate()
    }
  })
  return {
    select,
    open,
    switchSide,
    bind,
    setLens,
    pan,
    frame,
    draw,
    update,
    stop() {
      select(stored)
    },
    toggleMirror() {
      mirror = !mirror
      invalidate()
    },
    get stream() {
      return stream
    },
    get busy() {
      return busy
    },
    get front() {
      return front
    },
    get mirror() {
      return mirror
    },
    get devices() {
      return devices
    },
    get device() {
      return chosen
    },
    get uploaded() {
      return uploaded
    },
    get signal() {
      return signal
    },
    get label() {
      return lastLabel
    },
    get zoom() {
      return zoom
    },
  }
}

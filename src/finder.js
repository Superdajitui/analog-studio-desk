import * as T from 'three'
import { lenses, frameNames, signed, pad, clamp, ease, lerp, damp, TAU } from './config.js'
import { icon } from './hud.js'

export function createFinder({ world, state, ui, frames, mechanics, prints, source, dispatch, mechanism }) {
  const root = document.createElement('section')
  root.id = 'viewfinder'
  root.hidden = true
  root.setAttribute('aria-label', '光学取景器')
  root.innerHTML = `
  <div class="vf-head">
    <button data-v="sources" id="vf-label" aria-label="切换画面来源"></button>
    <div class="vf-read"><span id="vf-film"></span><span id="vf-ev"></span></div>
    <button data-v="exit" class="vf-exit">${icon('close')} 退出 <kbd>V</kbd></button>
  </div>
  <div class="vf-center">
    <div id="vf-glass">
      <canvas id="vf-image" width="960" height="960" aria-label="取景画面，可拖动画面构图"></canvas>
      <div class="vf-guide"><i></i><i></i><i></i><i></i></div>
      <div class="vf-reticle"><i></i><b></b><i></i></div>
      <div class="vf-scale"></div>
      <span id="vf-zoom"></span>
    </div>
  </div>
  <div class="vf-controls">
    <div id="vf-devices" hidden><div></div><select id="vf-bind" aria-label="为当前摄像头绑定焦段">
      <option value="">绑定焦段</option><option value="-1">恢复自动</option>${lenses.map((l, i) => '<option value="' + i + '">' + l.mm + 'mm</option>').join('')}
    </select></div>
    <div class="vf-line">
      <div class="vf-lenses">${lenses.map((l, i) => '<button data-v="lens' + i + '"><b>' + l.zoom + '×</b> ' + l.name + '</button>').join('')}</div>
      <label class="vf-meter"><span>EV</span><input id="vf-slider" aria-label="曝光补偿" type="range" min="-1" max="1" step="0.1" value="0"><i></i></label>
    </div>
    <div class="vf-shoot">
      <button data-v="flip">${icon('switch')}<span></span></button>
      <button data-v="take" aria-label="拍摄 S"><i></i></button>
      <div><button data-v="sources">${icon('print')} 画面</button><button data-v="mirror" role="switch" hidden>成片镜像 <i></i></button></div>
    </div>
  </div>
  <div class="vf-tray" hidden>
    <div class="vf-tray-title">画面来源<button data-v="sources" aria-label="收起画面选择">${icon('close')}</button></div>
    <div class="vf-thumbs">${frameNames.map((name, i) => '<button data-v="frame' + i + '"><canvas width="176" height="176"></canvas>' + name + '</button>').join('')}</div>
    <div class="vf-options"><button data-v="image">上传照片</button><button data-v="saved">本地照片</button><button data-v="camera">实时取景</button></div>
  </div>
  <div class="vf-curtain"></div>`
  document.body.append(root)
  const q = (s) => root.querySelector(s)
  const tray = q('.vf-tray'),
    video = ui.video,
    slider = q('#vf-slider'),
    image = q('#vf-image'),
    shutter = q('[data-v=take]')
  const glass = q('#vf-glass'),
    guide = q('.vf-guide'),
    meter = q('.vf-meter'),
    strip = q('#vf-devices div')
  const bind = q('#vf-bind'),
    mirror = q('[data-v=mirror]'),
    read = q('#vf-ev')
  const ctx = image.getContext('2d', { alpha: false })
  const meterCanvas = document.createElement('canvas')
  meterCanvas.width = meterCanvas.height = 18
  const sample = meterCanvas.getContext('2d', { willReadFrequently: true })
  const lensBtns = [...root.querySelectorAll('.vf-lenses button')]
  root
    .querySelectorAll('.vf-thumbs canvas')
    .forEach((c, i) => c.getContext('2d').drawImage(frames[i], 0, 0, 176, 176))
  let phase = '',
    progress = 0,
    shutterTime = 0,
    waitingAction,
    saved,
    signal = -1,
    pan,
    mark = 0.845
  let tick = -1,
    exposure = 0,
    light = 0.5,
    reading = 0.5,
    fromStream = false,
    shot = false
  const eye = new T.Vector3(),
    look = new T.Vector3(),
    ray = new T.Vector3()
  const sphere = new T.Spherical(),
    end = new T.Spherical()
  function snapshot() {
    const { camera, orbit } = world
    return {
      aspect: camera.aspect,
      pos: camera.position.clone(),
      target: orbit.target.clone(),
      rotation: camera.quaternion.clone(),
      zoom: camera.zoom,
      line: new T.Spherical().setFromVector3(ray.subVectors(camera.position, orbit.target)),
    }
  }
  function enter() {
    if (phase || prints.focus || !mechanics.prepareFinder()) return
    ui.panel()
    phase = 'enter'
    state.finder = true
    shot = false
    fromStream = !!source.stream
    waitingAction = null
    const { orbit, cam } = world
    saved = snapshot()
    cam.finder.getWorldPosition(eye)
    end.setFromVector3(new T.Vector3(0, 0.012, 0.315).applyQuaternion(cam.root.quaternion))
    orbit.enabled = false
    root.hidden = false
    root.style.opacity = '0'
    document.body.classList.add('in-finder')
    slider.value = String(state.ev)
    progress = 0
    signal = -1
    tick = -1
    mark = lenses[state.lens].guide
    video.classList.add('vf-stream')
    root.append(video)
  }
  function exit(next) {
    if (!phase || phase === 'out' || phase === 'expose') return
    tray.hidden = true
    phase = 'out'
    waitingAction = next
    root.querySelector(':focus')?.blur()
  }
  function finish() {
    const { camera, orbit } = world
    camera.position.copy(saved.pos)
    camera.quaternion.copy(saved.rotation)
    camera.zoom = saved.zoom
    orbit.target.copy(saved.target)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    root.hidden = true
    document.body.classList.remove('in-finder')
    video.classList.remove('vf-stream')
    ui.nodes.source.append(video)
    if (!fromStream && (source.stream || source.busy)) source.stop()
    orbit.enabled = true
    state.finder = false
    mechanism()
    phase = ''
    if (!world.manual && camera.aspect !== saved.aspect) world.setView(world.view, true)
    if (shot) world.framePrints()
    if (waitingAction) dispatch(waitingAction)
  }
  function move() {
    // Approach from outside the housing on an arc, then dolly along the optical axis.
    const t = ease(progress),
      turn = ease(progress / 0.72)
    const { camera } = world,
      start = saved.line
    look.lerpVectors(saved.target, eye, t)
    const yaw = end.theta - start.theta
    sphere.set(
      lerp(start.radius, end.radius, t),
      lerp(start.phi, end.phi, turn),
      start.theta + (yaw - Math.round(yaw / TAU) * TAU) * turn
    )
    camera.position.setFromSpherical(sphere).add(look)
    camera.lookAt(look)
    camera.zoom = lerp(saved.zoom, 1, t)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    root.style.opacity = ease((progress - 0.56) / 0.4)
  }
  function fire() {
    if (phase !== 'live') return false
    tray.hidden = true
    shot = true
    // A shot initiated from a deck / print preset should end with the film slot in frame.
    // Plain exit, overview, camera close-ups and hand-posed views always return unchanged.
    if (!world.manual && world.view > 1) {
      world.setView(1, true)
      saved = snapshot()
    }
    phase = 'expose'
    shutterTime = 0
    shutter.classList.add('pressed')
    q('.vf-curtain').animate(
      [
        { opacity: 0, background: '#fff4d9' },
        { opacity: 0.87, background: '#fff4d9', offset: 0.09 },
        { opacity: 0.3, background: '#fff4d9', offset: 0.28 },
        { opacity: 1, background: '#090908', offset: 0.32 },
        { opacity: 1, background: '#090908', offset: 0.7 },
        { opacity: 0, background: '#090908' },
      ].map((key) => ({ ...key, easing: 'ease-out' })),
      { duration: 255 }
    )
    return true
  }
  function sync() {
    signal = source.signal
    q('#vf-label').textContent = (source.busy ? '切换相机…' : source.label) + '  ▾'
    q('#vf-film').textContent = 'FILM ' + pad(state.remaining) + '/10'
    const live = state.source === -2
    q('[data-v=flip] span').textContent = live ? '前 / 后' : '开启相机'
    mirror.hidden = !live || !source.front
    mirror.setAttribute('aria-checked', String(source.mirror))
    q('[data-v=saved]').hidden = !source.uploaded
    q('[data-v=camera]').textContent = live ? '关闭相机' : '实时取景'
    image.style.cursor = live ? 'default' : 'grab'
    q('#vf-zoom').textContent = lenses[state.lens].mm + 'mm   ƒ/' + lenses[state.lens].stop
    lensBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === state.lens)))
    strip.replaceChildren()
    const options = source.devices
    q('#vf-devices').hidden = !live || options.length < 2
    bind.hidden = source.front
    bind.value = ''
    for (const d of options) {
      const b = document.createElement('button')
      const duplicate = options.filter((x) => x.lens === d.lens && x.front === d.front).length > 1
      const suffix = duplicate ? ' ' + d.number : ''
      b.textContent = d.front
        ? '前置' + suffix
        : d.lens != null
          ? lenses[d.lens].zoom + '× ' + (d.lens === 1 ? '主摄' : lenses[d.lens].name) + suffix
          : '摄像头 ' + d.number
      b.title = d.name
      b.dataset.v = 'device'
      b.dataset.device = d.id
      b.setAttribute('aria-pressed', String(d.id === source.device?.id))
      strip.append(b)
      if (d.id === source.device?.id) strip.scrollLeft = b.offsetLeft - strip.offsetLeft - 40
    }
  }
  function paint(dt, ms) {
    if (signal !== source.signal) sync()
    const goal = lenses[state.lens].guide
    mark = damp(mark, goal, 11, dt)
    guide.style.inset = (1 - mark) * 50 + '%'
    exposure = damp(exposure, state.ev, 20, dt)
    if (Number(slider.value) !== state.ev) slider.value = String(state.ev)
    read.textContent = 'EV ' + signed(state.ev)
    // Measure the rendered image, independent of microphone and tape level.
    if (ms - tick > 32 || tick < 0) {
      tick = ms
      if (!source.busy && source.draw(ctx)) {
        sample.drawImage(image, 0, 0, 18, 18)
        const d = sample.getImageData(0, 0, 18, 18).data
        let sum = 0
        for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
        light = sum / (255 * 18 * 18)
      }
    }
    const brightness = 2 ** (exposure * 0.78)
    image.style.filter =
      'brightness(' + brightness + ') contrast(.94) saturate(.93) sepia(' + Math.max(0, exposure * 0.21) + ')'
    glass.style.setProperty('--temp', String(Math.max(0.02, -exposure * 0.21)))
    reading = damp(reading, clamp(light * brightness), 12, dt)
    meter.style.setProperty('--reading', reading * 100 + '%')
  }
  function update(dt, ms) {
    if (!phase) return
    if (phase === 'enter' && state.power === 'ON') {
      progress = clamp(progress + dt / 0.87)
      if (progress === 1) {
        move()
        phase = 'live'
      }
    } else if (phase === 'expose') {
      shutterTime += dt
      if (shutterTime >= 0.2) {
        phase = 'out'
        shutter.classList.remove('pressed')
      }
    } else if (phase === 'out') {
      progress = clamp(progress - dt / (shot ? 0.572 : 0.75))
      if (!progress) {
        finish()
        return
      }
    }
    if (phase !== 'live') move()
    shutter.disabled = phase !== 'live' || source.busy
    if (phase === 'live' || phase === 'enter') paint(dt, ms)
  }
  addEventListener('resize', () => {
    if (phase) signal = -1
  })
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]')
    if (!b) {
      tray.hidden = true
      return
    }
    const action = b.dataset.v
    b.blur()
    if (action === 'exit') return exit()
    if (phase !== 'live') return
    if (action === 'sources') {
      tray.hidden = !tray.hidden
      return
    }
    tray.hidden = true
    if (action === 'take') dispatch('shutter')
    if (action === 'camera') state.source === -2 ? source.stop() : source.open()
    if (action === 'image') dispatch('image')
    if (action === 'saved') source.select(-1)
    if (action === 'flip') source.switchSide()
    if (action === 'mirror') source.toggleMirror()
    if (action === 'device') {
      const d = source.devices.find((x) => x.id === b.dataset.device)
      if (d) source.open({ id: d.id, manual: true, auto: false, facing: d.front ? 'user' : 'environment' })
    }
    if (action.startsWith('lens')) source.setLens(Number(action.at(-1)))
    if (action.startsWith('frame')) source.select(Number(action.at(-1)))
  })
  bind.addEventListener('change', () => {
    if (bind.value !== '') source.bind(Number(bind.value))
    bind.blur()
  })
  slider.addEventListener('input', () => {
    state.ev = Number(slider.value)
  })
  slider.addEventListener('pointerup', () => slider.blur())
  image.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || state.source === -2) return
    image.setPointerCapture(e.pointerId)
    pan = { x: e.clientX, y: e.clientY }
  })
  image.addEventListener('pointermove', (e) => {
    if (!pan || !image.hasPointerCapture(e.pointerId)) return
    source.pan((e.clientX - pan.x) / image.clientWidth, (e.clientY - pan.y) / image.clientHeight)
    pan = { x: e.clientX, y: e.clientY }
  })
  image.addEventListener('lostpointercapture', () => (pan = null))
  return {
    enter,
    exit,
    update,
    fire,
    get active() {
      return !!phase
    },
    get ready() {
      return phase === 'live'
    },
    get covered() {
      return phase === 'live' || phase === 'expose'
    },
  }
}

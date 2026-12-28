import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { inspectionPass } from './inspection.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { themes, views, damp, clamp, random, TAU } from './config.js'
import { canvas, texture, rect, buildMaterials } from './textures.js'
import { buildCamera } from './camera.js'
import { penumbra, accessories, ambientPatch } from './finishing.js'
import { buildDeck } from './deck.js'

function floorOverlay(scene, ctx, w, h, x, z, rot, y, color) {
  const map = texture(ctx)
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  const material = new T.MeshBasicMaterial({
    color,
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  const plane = new T.Mesh(new T.PlaneGeometry(w, h), material)
  plane.rotation.order = 'YXZ'
  plane.rotation.set(-Math.PI / 2, rot, 0)
  plane.position.set(x, y, z)
  plane.renderOrder = -2
  scene.add(plane)
  return plane
}
function contact(scene, root, w, d) {
  const c = canvas(640)
  for (const [blur, opacity, sx, sz, scale] of [
    [61, 0.36, 27, -12, 1.18],
    [25, 0.38, 8, 0, 1.02],
    [8, 0.58, 0, 0, 0.94],
  ]) {
    c.filter = 'blur(' + blur + 'px)'
    const size = 320 * scale
    rect(c, 320 - size / 2 + sx, 320 - size / 2 + sz, size, size, 21, 'rgba(255,255,255,' + opacity + ')')
  }
  return floorOverlay(
    scene,
    c,
    w * 2,
    d * 2,
    root.position.x,
    root.position.z,
    root.rotation.y,
    0.0014,
    0x15120f
  )
}
function windowShadows(scene) {
  const c = canvas(1536),
    rnd = random(3452)
  c.translate(768, 768)
  c.rotate(-0.93)
  c.filter = 'blur(26px)'
  for (const [x, w] of [
    [-1300, 965],
    [-165, 37],
    [186, 65],
    [428, 850],
  ])
    rect(c, x, -1150, w, 2300, 0, '#fff')
  rect(c, -1150, -382, 2300, 57, 0, '#fff')
  c.filter = 'blur(14px)'
  for (let i = 0; i < 65; i++) {
    const x = 310 + rnd() * 260 - 130,
      y = -150 + rnd() * 550
    c.beginPath()
    c.ellipse(x, y, 17 + rnd() * 43, 8 + rnd() * 13, rnd() * Math.PI, 0, TAU)
    c.fillStyle = '#ffffffab'
    c.fill()
  }
  c.resetTransform()
  c.globalCompositeOperation = 'destination-in'
  c.filter = 'none'
  const fade = c.createRadialGradient(768, 768, 390, 768, 768, 749)
  fade.addColorStop(0, 'white')
  fade.addColorStop(1, 'transparent')
  c.fillStyle = fade
  c.fillRect(0, 0, 1536, 1536)
  return floorOverlay(scene, c, 17, 17, 0, 0, 0, 0.0007, 0x4a4850)
}
function setupLights(scene, floor) {
  const key = new T.DirectionalLight(),
    rim = new T.DirectionalLight(),
    fill = new T.HemisphereLight(0xe7efff, 0xc5ac94, 0.72)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 0.3, far: 18 })
  key.shadow.camera.updateProjectionMatrix()
  Object.assign(key.shadow, { bias: -0.0003, normalBias: 0.02, intensity: 0.95 })
  rim.position.set(2.4, 3, -4)
  const spots = [-1.65, 1.7].map((x, i) => {
    const l = new T.SpotLight(0xffecd3, 0, 10, 0.52, 0.87, 2)
    l.position.set(x - 1.3, 3.92, 2.24)
    l.target.position.set(x, i ? 0.71 : 0.9, 0)
    scene.add(l, l.target)
    return l
  })
  const flash = new T.PointLight(0xfff3df, 0, 7.4, 1.76)
  flash.position.set(-1.27, 1.67, 0.828)
  scene.add(key, rim, fill, flash)
  const shade = windowShadows(scene)
  let dark = 0
  const tmp = new T.Color(),
    pos = new T.Vector3()
  return (dt, id, pulse) => {
    const t = themes[id],
      k = 1 - Math.exp(-dt * 5.6)
    key.position.lerp(pos.fromArray(t.pos), k)
    for (const [l, col, power] of [
      [key, t.key, t.power],
      [rim, t.rim, t.edge],
      [fill, t.sky, t.fill],
    ]) {
      l.color.lerp(tmp.set(col), k)
      l.intensity = damp(l.intensity, power, 5.6, dt)
    }
    dark = damp(dark, id === 1 ? 1 : 0, 5.6, dt)
    for (const l of spots) l.intensity = damp(l.intensity, t.spot, 5.6, dt)
    scene.environmentIntensity = damp(scene.environmentIntensity, t.env, 5.6, dt)
    scene.background.lerp(tmp.set(t.bg), k)
    scene.fog.color.copy(scene.background)
    floor.material.color.lerp(tmp.set(t.table), k)
    shade.material.opacity = damp(shade.material.opacity, t.shade, 5.6, dt)
    flash.intensity = 68 * pulse
    return dark
  }
}

export function studio(el) {
  const renderer = new T.WebGLRenderer({
    canvas: el,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  })
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.76
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.transmissionResolutionScale = 0.52
  const scene = new T.Scene()
  scene.background = new T.Color(0xeae6df)
  scene.fog = new T.FogExp2(0xeae6df, 0.0175)
  const pmrem = new T.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  scene.environment = pmrem.fromScene(room, 0.04).texture
  room.dispose()
  pmrem.dispose()
  const camera = new T.PerspectiveCamera(34, 1, 0.025, 170)
  const orbit = new OrbitControls(camera, el)
  Object.assign(orbit, {
    enableDamping: true,
    dampingFactor: 0.05,
    minPolarAngle: 0.18,
    maxPolarAngle: Math.PI / 2 - 0.06,
    minDistance: 2.8,
    maxDistance: 12.5,
    enablePan: false,
    rotateSpeed: 0.64,
    zoomSpeed: 0.77,
  })
  const mats = buildMaterials()
  penumbra(mats.stone)
  const floor = new T.Mesh(new T.PlaneGeometry(520, 520), mats.stone)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const cam = buildCamera(scene, mats),
    deck = buildDeck(scene, mats)
  contact(scene, cam.root, 1.78, 1.865)
  contact(scene, deck.root, 2.24, 0.64)
  const trim = accessories(scene, mats)
  for (const child of deck.root.children.slice(1)) ambientPatch(scene, child, 0.72, 1.24, 0.66)
  const lights = setupLights(scene, floor)
  lights(100, 0, 0)
  let view = 0,
    moving = false,
    manual = false,
    dragging = false,
    hasPrints = false,
    zoom = 1
  const dest = new T.Vector3(),
    target = new T.Vector3(),
    mouse = new T.Vector2(),
    offset = new T.Vector3()
  const base = new T.Vector3(),
    direction = new T.Vector3()
  const from = new T.Spherical(),
    to = new T.Spherical()
  function setView(id, immediate = false) {
    if (manual) {
      orbit.enableDamping = false
      orbit.update()
      orbit.enableDamping = true
    }
    view = id
    manual = false
    const preset = views[id]
    target.fromArray(preset.at)
    if (id === 0 && hasPrints) target.y -= 0.3
    dest.fromArray(preset.pos)
    const delta = dest.clone().sub(target)
    let span = preset.span
    if (id === 0)
      span = hasPrints ? Math.min(9.27, 7.9 + camera.aspect * 0.87) : Math.min(7.3, 6.48 + camera.aspect * 0.54)
    const fit = span / (2 * Math.tan((Math.PI * 17) / 180) * camera.aspect)
    const distance = clamp(Math.max(delta.length(), fit), 2.8, 12.5)
    dest.copy(target).addScaledVector(delta.normalize(), distance)
    zoom = Math.min(1, 12.5 / fit)
    to.setFromVector3(direction.subVectors(dest, target))
    moving = !immediate
    if (immediate) {
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      camera.position.copy(dest)
      orbit.target.copy(target)
      orbit.update()
      base.copy(camera.position)
    }
  }
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    setView(view, true)
  }
  resize()
  addEventListener('resize', resize)
  orbit.addEventListener('start', () => {
    dragging = true
    manual = true
    moving = false
  })
  orbit.addEventListener('end', () => {
    dragging = false
  })
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5)
  })
  function updateView(dt, locked) {
    if (manual) {
      orbit.update(dt)
      base.copy(camera.position)
      offset.set(0, 0, 0)
    } else {
      if (moving) {
        const t = 1 - Math.exp(-dt * 6.6)
        from.setFromVector3(direction.subVectors(base, orbit.target))
        let yaw = to.theta - from.theta
        yaw -= Math.round(yaw / TAU) * TAU
        from.set(
          from.radius + (to.radius - from.radius) * t,
          from.phi + (to.phi - from.phi) * t,
          from.theta + yaw * t
        )
        orbit.target.lerp(target, t)
        base.setFromSpherical(from).add(orbit.target)
        camera.zoom += (zoom - camera.zoom) * t
        camera.updateProjectionMatrix()
        if (base.distanceToSquared(dest) + target.distanceToSquared(orbit.target) < 0.000001) {
          base.copy(dest)
          orbit.target.copy(target)
          moving = false
          camera.zoom = zoom
          camera.updateProjectionMatrix()
        }
      }
      const idle = !locked && !dragging && !moving
      offset.x = damp(offset.x, idle ? mouse.x * 0.11 : 0, 3.7, dt)
      offset.y = damp(offset.y, idle ? -mouse.y * 0.068 : 0, 3.7, dt)
      camera.position.copy(base).add(offset)
      camera.lookAt(orbit.target)
    }
    camera.updateMatrixWorld()
  }
  const render = inspectionPass(renderer, scene, camera)
  return {
    scene,
    camera,
    orbit,
    renderer,
    cam,
    deck,
    trim,
    mats,
    lights,
    updateView,
    setView,
    render,
    framePrints() {
      const reframe = view !== 3 && (!hasPrints || view !== 0 || manual)
      hasPrints = true
      if (reframe) setView(0)
    },
    bounds(o) {
      return new T.Box3().setFromObject(o)
    },
    get view() {
      return view
    },
    get manual() {
      return manual
    },
    get moving() {
      return moving
    },
  }
}

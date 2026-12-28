import * as T from 'three'
import { TAU, colors, Spring, clamp } from './config.js'
import { canvas, rect, gradient, label, line, mono, sans, circle } from './textures.js'
import {
  group,
  mesh,
  box,
  extrude,
  plate,
  disk,
  bead,
  ridges,
  decal,
  type,
  screw,
  interactive,
  ground,
  counter,
} from './parts.js'

function focusScale() {
  const c = canvas(1536)
  c.translate(768, 768)
  for (let i = 0; i < 136; i++) {
    c.save()
    c.rotate(((i - 68) * TAU) / 136)
    line(c, 0, -738, 0, i % 4 === 0 ? -686 : -714, i === 68 ? '#c23822' : '#272628', i % 4 === 0 ? 6 : 3)
    c.restore()
  }
  const arc = (text, a, spacing, y, size, col, dir = 1) => {
    for (let i = 0; i < text.length; i++) {
      c.save()
      c.rotate(a + dir * (i - (text.length - 1) / 2) * spacing)
      c.translate(0, -y)
      if (dir === -1) c.rotate(Math.PI)
      label(c, text[i], 0, 0, size, col, 600, mono)
      c.restore()
    }
  }
  const ink = '#eee9db'
  arc('F O R M A   •   O P T I C S', 0, 0.068, 543, 49, ink)
  arc('103mm   f/14', Math.PI, 0.081, 542, 57, ink, -1)
  ;['0.6', '0.9', '1.2', '1.5', '2', '3', '5', '∞'].forEach((s, i) => {
    const a = (i - 3.5) * 0.327
    arc(s, a, 0.047, 646, 46, '#262725')
  })
  arc('FT   2   3   4   5   7   10   16    ∞    M', Math.PI, 0.052, 643, 39, '#282723', -1)
  circle(c, -534, 0, 14, ink)
  circle(c, 534, 0, 14, ink)
  circle(c, 0, -650, 14, '#ab2b16')
  return c
}
function lens(p, m) {
  const o = group(p, 0, 1.061, 0.319, 'CAM_Lens')
  disk(o, m.black, 0.418, 0.095, 0, 0, 0, 0.018)
  disk(o, m.ring, 0.396, 0.04, 0, 0, 0.056, 0.008)
  disk(o, m.silver, 0.39, 0.107, 0, 0, 0.122, 0.009)
  ridges(o, m.chrome, 0.389, 0.007, 0.005, 0.077, 0.118, 144)
  bead(o, m.chrome, 0.382, 0.005, 0, 0, 0.173)
  disk(o, m.black, 0.309, 0.032, 0, 0, 0.18, 0.005)
  disk(o, m.rubber, 0.299, 0.012, 0, 0, 0.199, 0.004, 0.245)
  bead(o, m.ring, 0.242, 0.005, 0, 0, 0.202)
  const marks = decal(o, focusScale(), 0.78, 0.78, 0, 0, 0.207)
  marks.material.depthTest = true
  disk(o, m.black, 0.236, 0.027, 0, 0, 0.202, 0.005)
  for (let i = 0; i < 5; i++) bead(o, i === 2 ? m.ring : m.black, 0.187 + 0.009 * i, 0.004, 0, 0, 0.216)
  disk(o, m.optic, 0.184, 0.015, 0, 0, 0.219)
  const c = canvas(512)
  const g = c.createRadialGradient(266, 259, 10, 260, 260, 252)
  ;['#06090b', '#0b0e15', '#1b262d', '#202632', '#3a4354', '#101119'].forEach((v, i) =>
    g.addColorStop(i / 5, v)
  )
  circle(c, 256, 256, 256, g)
  c.translate(256, 256)
  for (let i = 0; i < 9; i++) {
    c.rotate(TAU / 9)
    line(c, 0, -102, 180, -100, '#6264695a', 2)
  }
  circle(c, 0, 0, 102, '#020304')
  decal(o, c, 0.35, 0.35, 0, 0, 0.228, { transparent: false, alphaTest: 0.1 })
  const glass = mesh(o, new T.SphereGeometry(0.175, 64, 32), m.glass, 0, 0, 0.23, false)
  glass.scale.z = 0.27
  const glint = canvas(512)
  glint.translate(256, 256)
  glint.rotate(0.53)
  rect(
    glint,
    -155,
    -151,
    158,
    46,
    18,
    gradient(glint, -144, -154, 3, -101, [
      [0, '#eeffffbe'],
      [1, '#96cbff32'],
    ])
  )
  rect(glint, 14, -151, 42, 46, 15, '#c1cfe539')
  circle(glint, -84, -64, 11, '#ffeeddc9')
  circle(glint, 66, 67, 25, '#7782d82d')
  glint.beginPath()
  glint.arc(0, 0, 196, 0.28, 1.48)
  glint.strokeStyle = '#979adc67'
  glint.lineWidth = 9
  glint.stroke()
  decal(o, glint, 0.35, 0.35, 0, 0, 0.279, { emissive: 0x555577, roughness: 0.12 }).renderOrder = 4
  disk(o, m.red, 0.015, 0.01, 0, 0.435, 0.056)
}

function flashPanel(p, m) {
  const y = 1.68
  plate(p, m.ring, 0.914, 0.248, 0.038, 0.054, 0.028, y, 0.3, 0.009)
  plate(p, m.chrome, 0.899, 0.232, 0.022, 0.045, 0.028, y, 0.32)
  const c = canvas(1024, 240)
  rect(
    c,
    0,
    0,
    1024,
    240,
    38,
    gradient(c, 0, 0, 0, 240, [
      [0, '#85817c'],
      [0.2, '#ddd9cf'],
      [0.42, '#fdfaf2'],
      [0.65, '#dbd6ca'],
      [1, '#938e83'],
    ])
  )
  for (let i = 12; i < 1020; i += 10) {
    line(c, i, 12, i, 228, '#5e574e94', 4)
    line(c, i + 4, 18, i + 4, 222, '#fffffff5', 3)
  }
  for (let i = 22; i < 225; i += 15) line(c, 12, i, 1014, i, '#3e3a3450', 2)
  rect(c, 34, 98, 950, 37, 15, '#fff9e195')
  const flash = decal(p, c, 0.878, 0.216, 0.028, y, 0.335, { emissive: 0xfffae3, emissiveIntensity: 0.09 })
  flash.name = 'CAM_Flash'
  const cover = plate(p, m.screen, 0.89, 0.227, 0.016, 0.041, 0.028, y, 0.337)
  cover.renderOrder = 3
  cover.castShadow = false
  plate(p, m.rubber, 0.341, 0.272, 0.065, 0.067, -0.626, y, 0.303, 0.012)
  plate(p, m.ring, 0.293, 0.222, 0.025, 0.04, -0.626, y, 0.341)
  plate(p, m.black, 0.25, 0.188, 0.025, 0.031, -0.626, y, 0.35)
  plate(p, m.optic, 0.202, 0.143, 0.018, 0.03, -0.626, y, 0.366)
  const finder = plate(p, m.glass, 0.19, 0.133, 0.017, 0.028, -0.626, y, 0.378)
  finder.castShadow = false
  finder.name = 'CAM_Finder'
  const reflection = canvas(304, 202)
  rect(
    reflection,
    6,
    7,
    292,
    189,
    32,
    gradient(reflection, 0, 0, 149, 202, [
      [0, '#9bcfff8d'],
      [0.47, '#95baff11'],
      [0.48, '#d3e1ff28'],
      [1, '#ffffff00'],
    ])
  )
  decal(p, reflection, 0.18, 0.128, -0.626, y, 0.388, { emissive: 0x373d44 }).renderOrder = 4
  const light = group(p, 0.664, y, 0.316)
  disk(light, m.ring, 0.108, 0.035, 0, 0, 0)
  disk(light, m.black, 0.098, 0.038, 0, 0, 0.008)
  disk(light, m.optic, 0.064, 0.022, 0, 0, 0.025)
  bead(light, m.silver, 0.07, 0.003, 0, 0, 0.033)
  const eye = disk(light, m.glass, 0.05, 0.01, 0, 0, 0.037)
  eye.castShadow = false
  return flash.material
}

function evWheel(p, m) {
  const base = group(p, 0.622, 0.954, 0.352, 'CAM_Exposure')
  const dial = interactive(group(base), 'ev', 'EV DIAL  ·  拖动')
  disk(dial, m.shadow, 0.144, 0.056, 0, 0, 0.003, 0.008)
  disk(dial, m.ring, 0.136, 0.076, 0, 0, 0.029, 0.01)
  ridges(dial, m.black, 0.134, 0.008, 0.009, 0.056, 0.033, 50)
  disk(dial, m.black, 0.116, 0.012, 0, 0, 0.072)
  const c = canvas(384)
  circle(c, 192, 192, 186, '#161614')
  c.beginPath()
  c.arc(192, 192, 182, -Math.PI / 2, Math.PI / 2)
  c.fillStyle = '#efe9dd'
  c.fill()
  circle(c, 192, 192, 26, '#88877d')
  decal(dial, c, 0.224, 0.224, 0, 0, 0.081)
  const scale = canvas(480, 256)
  for (let i = -5; i <= 5; i++) {
    scale.save()
    scale.translate(240, 240)
    scale.rotate(i * 0.232)
    line(scale, 0, -226, 0, i % 5 === 0 ? -196 : -210, i === 0 ? '#ce4835' : '#eee9dc', i % 5 === 0 ? 7 : 3)
    scale.restore()
  }
  decal(base, scale, 0.386, 0.206, 0, 0.085, 0.02)
  type(base, '−', 0.041, 0.045, -0.169, 0.01, 0.02, '#eee9dc')
  type(base, '+', 0.041, 0.045, 0.169, 0.01, 0.02, '#eee9dc')
  return dial
}

export function buildCamera(scene, m) {
  const root = group(scene, -1.65, 0, 0.05, 'CAM_Root')
  root.rotation.y = 0.24
  const chassis = interactive(group(root, 0, 0, 0, 'CAM_Body'), 'camera', 'INSTANT  ·  近看 [2]')
  for (const x of [-0.674, 0.674])
    for (const z of [-0.725, 0.735]) disk(chassis, m.rubber, 0.096, 0.05, x, 0.025, z).rotation.x = -Math.PI / 2
  box(chassis, m.gun, 1.705, 0.103, 1.834, 0.05, 0, 0.091, -0.015)
  box(chassis, m.silver, 1.779, 0.198, 1.901, 0.076, 0, 0.18, -0.004, 5)
  box(chassis, m.black, 1.76, 0.057, 1.884, 0.027, 0, 0.272, -0.001)
  box(chassis, m.ivory, 1.823, 0.158, 1.946, 0.058, 0, 0.347, 0.004, 5)

  // Side profile in (-Z,Y). The long return at the back forms the viewfinder hump.
  const s = new T.Shape()
  s.moveTo(-0.807, 0.376)
  s.lineTo(-0.283, 0.612)
  s.lineTo(-0.212, 0.715)
  s.lineTo(-0.212, 1.731)
  s.quadraticCurveTo(-0.212, 1.8, -0.125, 1.8)
  s.lineTo(0.433, 1.8)
  s.quadraticCurveTo(0.545, 1.8, 0.569, 1.704)
  s.lineTo(0.867, 0.703)
  s.lineTo(0.867, 0.376)
  s.closePath()
  mesh(chassis, extrude(s, 1.791, 0.089, 8), m.ivory, 0, 0, 0).rotation.y = Math.PI / 2
  const front = group(chassis, 0, 0, 0)
  plate(front, m.gun, 1.696, 0.927, 0.041, 0.095, 0, 1.051, 0.295, 0.011)
  plate(front, m.leather, 1.677, 0.907, 0.026, 0.086, 0, 1.051, 0.32, 0.005)
  plate(front, m.black, 0.81, 0.092, 0.028, 0.023, 0, 1.455, -0.746).rotation.x = 0.296
  plate(front, m.optic, 0.184, 0.106, 0.026, 0.023, -0.619, 1.624, -0.683).rotation.x = 0.296
  for (const sign of [-1, 1]) {
    const side = group(chassis, sign * 0.895, 1.074, -0.11)
    side.rotation.y = (sign * Math.PI) / 2
    plate(side, m.gun, 0.569, 0.864, 0.018, 0.064, 0, 0, 0)
    plate(side, m.leather, 0.554, 0.847, 0.018, 0.056, 0, 0, 0.007)
    screw(side, m, 0, 0.318, 0.02, 0.023)
    for (let j = 0; j < 5; j++) plate(side, m.black, 0.316, 0.015, 0.016, 0.007, 0, -0.157 + j * 0.043, 0.022)
  }
  for (let j = 0; j < 7; j++) box(front, m.ring, 0.558, 0.007, 0.012, 0.003, 0, 1.889, -0.35 + j * 0.035, 1)
  const flash = flashPanel(front, m)
  lens(front, m)
  const shutter = interactive(group(root, -0.606, 1.103, 0.34, 'CAM_Shutter'), 'shutter', 'SHUTTER  [S]')
  disk(shutter, m.black, 0.19, 0.051, 0, 0, 0.004, 0.011)
  disk(shutter, m.chrome, 0.172, 0.053, 0, 0, 0.021, 0.009)
  disk(shutter, m.shadow, 0.152, 0.047, 0, 0, 0.034)
  const cap = disk(shutter, m.red, 0.141, 0.091, 0, 0, 0.058, 0.031)
  cap.name = 'CAM_ShutterCap'
  type(front, 'Forma', 0.306, 0.106, -0.604, 0.824, 0.336, '#f0eee6', sans, 700)
  type(front, 'INSTANT  /  70', 0.298, 0.039, -0.604, 0.773, 0.336, '#d5d2ca', mono, 500)
  const evWheelNode = evWheel(root, m)
  type(front, 'DARKEN   LIGHTEN', 0.291, 0.032, 0.622, 0.758, 0.336, '#d7d4ca', mono, 500)
  const slope = group(front, 0, 0.579, 0.58)
  slope.rotation.x = -Math.atan2(0.524, 0.236)
  const stripeMats = colors.map((color) => m.std(color, 0.41))
  stripeMats.forEach((mat, i) => {
    const x = (i - 1.5) * 0.044
    box(slope, mat, 0.0445, 0.58, 0.005, 0.002, x, 0, 0, 1)
    box(front, mat, 0.0445, 0.005, 0.042, 0.002, x, 0.428, 0.9, 1)
    const lip = new T.Shape()
    lip.absarc(0, 0, 0.094, 0.56, 1.16, false)
    lip.absarc(0, 0, 0.089, 1.16, 0.56, true)
    mesh(front, extrude(lip, 0.044, 0.0002), mat, x, 0.376, 0.807).rotation.y = -Math.PI / 2
    box(front, mat, 0.0445, 0.111, 0.005, 0.002, x, 0.346, 0.979, 1)
    const corner = group(front, x, 0.369, 0.918)
    const path = new T.Shape()
    path.absarc(0, 0, 0.062, 0, Math.PI / 2, false)
    path.absarc(0, 0, 0.058, Math.PI / 2, 0, true)
    mesh(corner, extrude(path, 0.044, 0.0002), mat, 0, 0, 0).rotation.y = -Math.PI / 2
  })
  type(front, 'F O R M A    •    7 0', 0.489, 0.053, -0.492, 0.351, 0.981, '#2d2e2d', sans, 700)
  type(front, 'LAND CAMERA', 0.358, 0.046, 0.519, 0.351, 0.981, '#3c3a37', mono, 600)
  const slot = interactive(group(root, 0, 0.184, 0.948, 'CAM_FilmSlot'), 'reload', 'FILM  ·  装填胶片')
  plate(slot, m.gun, 1.458, 0.138, 0.024, 0.033, 0, 0, 0)
  plate(slot, m.shadow, 1.378, 0.101, 0.022, 0.024, -0.022, 0, 0.012)
  box(slot, m.rubber, 1.294, 0.03, 0.027, 0.009, -0.021, 0.029, 0.025)
  box(slot, m.black, 1.296, 0.017, 0.022, 0.006, -0.021, -0.036, 0.023)
  const count = counter(slot, m, 0.784, 0, 0.003, 0.121, 0.085, 2, 'CAM_Counter')
  const exit = group(root, -0.015, 0.176, 0.98, 'CAM_PrintExit')
  const push = new Spring(0, 48, 0.62),
    angle = new Spring()
  let held = 0,
    burst = 0
  ground(root)
  return {
    root,
    exit,
    cap,
    dial: evWheelNode,
    flash,
    fire() {
      push.goal = 1
      held = 0.105
      burst = 1
    },
    update(dt, ev, remaining) {
      held -= dt
      if (held <= 0) push.goal = 0
      cap.position.z = 0.058 - 0.039 * push.step(dt)
      angle.goal = -ev * 1.16
      evWheelNode.rotation.z = angle.step(dt)
      count(remaining, dt)
      const intensity = clamp(burst)
      flash.emissiveIntensity = 0.075 + intensity * 14
      burst *= Math.exp(-23 * dt)
      if (burst < 0.001) burst = 0
      return intensity
    },
  }
}

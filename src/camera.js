import { buildBay } from './film-bay.js'
import * as T from 'three'
import { TAU, colors, lenses, Spring, clamp } from './config.js'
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
} from './parts.js'

function focusScale(index, c = canvas(1536)) {
  c.resetTransform()
  c.clearRect(0, 0, 1536, 1536)
  const lens = lenses[index]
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
  arc(lens.mm + 'mm   f/' + lens.stop, Math.PI, 0.081, 542, 57, ink, -1)
  ;['0.6', '0.9', '1.2', '1.5', '2', '3', '5', '∞'].forEach((s, i) => {
    const a = (i - 3.5) * 0.327
    arc(s, a, 0.047, 646, 46, '#262725')
  })
  arc('FT   2   3   4   5   7   10   16    ∞    M', Math.PI, 0.052, 643, 39, '#282723', -1)
  circle(c, -534, 0, 14, ink)
  circle(c, 534, 0, 14, ink)
  for (let n = 0; n < 3; n++)
    circle(c, (n - 1) * 34, -650, n === index ? 14 : 8, n === index ? '#af3221' : '#403e3c')
  return c
}
function lens(p, m) {
  const mount = group(p, 0, 1.061, 0.319, 'CAM_Lens')
  disk(mount, m.black, 0.416, 0.1, 0, 0, 0, 0.01, 0.402)
  disk(mount, m.ring, 0.415, 0.033, 0, 0, 0.054, 0.005, 0.402)
  bead(mount, m.chrome, 0.411, 0.0028, 0, 0, 0.07)
  disk(mount, m.red, 0.011, 0.011, 0, 0.409, 0.071)
  const mid = group(mount, 0, 0, 0.155, 'CAM_LensBarrel')
  disk(mid, m.black, 0.4, 0.307, 0, 0, -0.0855, 0.003, 0.393)
  for (const z of [-0.159, -0.122, -0.098, -0.055, 0.012, 0.044, 0.068])
    bead(mid, m.ring, 0.397, 0.003, 0, 0, z)
  const o = group(mid, 0, 0, 0.052, 'CAM_LensFocus')
  disk(o, m.rubber, 0.369, 0.303, 0, 0, -0.079, 0.006)
  for (const z of [-0.18, -0.15, -0.113, -0.102, -0.061, -0.044, -0.027, 0.043])
    bead(o, m.ring, 0.369, 0.002, 0, 0, z)
  const ring = interactive(group(o, 0, 0, 0, 'CAM_LensRing'), 'lens', 'LENS 50mm [L]')
  disk(ring, m.silver, 0.39, 0.107, 0, 0, 0.122, 0.009)
  ridges(ring, m.chrome, 0.389, 0.007, 0.005, 0.077, 0.118, 144)
  bead(ring, m.chrome, 0.382, 0.005, 0, 0, 0.173)
  disk(o, m.black, 0.309, 0.032, 0, 0, 0.18, 0.005)
  disk(o, m.rubber, 0.299, 0.012, 0, 0, 0.199, 0.004, 0.245)
  bead(o, m.ring, 0.242, 0.005, 0, 0, 0.202)
  const engravings = focusScale(1)
  const marks = decal(ring, engravings, 0.78, 0.78, 0, 0, 0.207)
  marks.name = 'CAM_LensScale'
  marks.material.depthTest = true
  // Transparent center and corners belong to the glass / body behind the engraved ring.
  const cast = marks.raycast
  marks.raycast = function (ray, hits) {
    const out = []
    cast.call(this, ray, out)
    for (const hit of out) {
      const r = Math.hypot(hit.uv.x - 0.5, hit.uv.y - 0.5)
      if (r > 0.303 && r < 0.5) hits.push(hit)
    }
  }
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
  mesh(o, new T.SphereGeometry(0.175, 64, 32).scale(1, 1, 0.27), m.glass, 0, 0, 0.23, false)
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
  return {
    mount,
    mid,
    front: o,
    ring,
    engrave(i) {
      focusScale(i, engravings)
      marks.material.map.needsUpdate = true
      ring.userData.title = 'LENS ' + lenses[i].mm + 'mm [L]'
    },
  }
}

function powerSwitch(root, m) {
  const base = interactive(group(root, 0.576, 1.89, -0.036, 'CAM_Power'), 'power', 'POWER [P]')
  base.rotation.x = -Math.PI / 2
  plate(base, m.chrome, 0.265, 0.117, 0.019, 0.053, 0, 0, 0)
  plate(base, m.black, 0.247, 0.101, 0.016, 0.049, 0, 0, 0.009)
  const knob = group(base, 0.064, 0, 0.022, 'CAM_PowerSlider')
  plate(knob, m.ring, 0.113, 0.087, 0.041, 0.032, 0, 0, 0, 0.007)
  plate(knob, m.champagne, 0.111, 0.086, 0.016, 0.031, 0, 0, 0.019)
  for (let i = -2; i <= 2; i++) box(knob, m.ring, 0.004, 0.052, 0.003, 0.001, i * 0.013, 0, 0.027, 1)
  type(base, 'O', 0.034, 0.036, -0.161, 0, 0.003)
  type(base, 'I', 0.023, 0.036, 0.159, 0, 0.003)
  type(base, 'P O W E R', 0.155, 0.03, 0, -0.095, 0.003)
  disk(base, m.gun, 0.031, 0.012, -0.236, 0, 0.004)
  const led = disk(
    base,
    m.phys(0x59645a, { roughness: 0.16, clearcoat: 0.8, emissive: 0x94d193 }),
    0.022,
    0.02,
    -0.236,
    0,
    0.011,
    0.008
  )
  led.name = 'CAM_PowerLED'
  return { base, knob, led: led.material }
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
  const windowMount = interactive(group(p, 0, 0, 0, 'CAM_Eyepiece'), 'finder', 'VIEWFINDER [V]')
  plate(windowMount, m.rubber, 0.341, 0.272, 0.065, 0.067, -0.626, y, 0.303, 0.012)
  plate(windowMount, m.ring, 0.293, 0.222, 0.025, 0.04, -0.626, y, 0.341)
  plate(windowMount, m.black, 0.25, 0.188, 0.025, 0.031, -0.626, y, 0.35)
  plate(windowMount, m.optic, 0.202, 0.143, 0.018, 0.03, -0.626, y, 0.366)
  const finder = plate(windowMount, m.glass, 0.19, 0.133, 0.017, 0.028, -0.626, y, 0.378)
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
  decal(windowMount, reflection, 0.18, 0.128, -0.626, y, 0.388, { emissive: 0x373d44 }).renderOrder = 4
  const light = group(p, 0.664, y, 0.316)
  disk(light, m.ring, 0.108, 0.035, 0, 0, 0)
  disk(light, m.black, 0.098, 0.038, 0, 0, 0.008)
  disk(light, m.optic, 0.064, 0.022, 0, 0, 0.025)
  bead(light, m.silver, 0.07, 0.003, 0, 0, 0.033)
  const eye = disk(light, m.glass, 0.05, 0.01, 0, 0, 0.037)
  eye.castShadow = false
  return flash.material
}

// The rear prism and the front finder share a local X/Y axis. The raised eyecup is
// hollow, leaving the coated glass recessed behind its matte lip.
function rearShell(chassis, m) {
  const rear = group(chassis, 0, 1.117, -0.841, 'CAM_RearShell')
  rear.rotation.set(-0.289, Math.PI, 0, 'YXZ')
  plate(rear, m.champagne, 1.643, 0.784, 0.023, 0.083, 0, 0, 0, 0.006)
  plate(rear, m.ivory, 1.625, 0.765, 0.029, 0.077, 0, 0, 0.007, 0.009)
  plate(rear, m.gun, 1.157, 0.453, 0.014, 0.05, 0, -0.062, 0.022)
  plate(rear, m.leather, 1.14, 0.438, 0.013, 0.046, 0, -0.062, 0.032)
  type(rear, 'SX-70   /   INSTANT', 0.508, 0.052, 0, 0.271, 0.025, '#393937', mono, 600)
  type(rear, 'F O R M A', 0.344, 0.059, 0, -0.042, 0.041, '#cec7b4', sans, 600)
  type(rear, 'LAND CAMERA     •     01 / 02', 0.416, 0.026, 0, -0.122, 0.041, '#c2baa7')
  for (const sign of [-1, 1]) {
    screw(rear, m, sign * 0.714, -0.278, 0.023, 0.021)
    disk(rear, m.ring, 0.062, 0.014, sign * 0.709, 0.24, 0.023, 0.004)
    disk(rear, m.black, 0.045, 0.017, sign * 0.709, 0.24, 0.028)
    bead(rear, m.chrome, 0.048, 0.006, sign * 0.709, 0.24, 0.036)
    for (let i = 0; i < 5; i++)
      plate(rear, m.ring, 0.125, 0.009, 0.005, 0.0045, sign * 0.71, 0.031 - i * 0.036, 0.022, 0.0016)
  }
  const cup = interactive(group(chassis, -0.626, 1.68, -0.708, 'CAM_RearEyecup'), 'finder', 'VIEWFINDER [V]')
  cup.rotation.y = Math.PI
  plate(cup, m.ring, 0.398, 0.302, 0.133, 0.066, 0, 0, -0.046, 0.012)
  plate(cup, m.black, 0.366, 0.262, 0.029, 0.049, 0, 0, 0.021, 0.006)
  function contour(path, w, h, r) {
    const x = w / 2,
      y = h / 2
    path.moveTo(-x + r, -y)
    path.lineTo(x - r, -y)
    path.quadraticCurveTo(x, -y, x, -y + r)
    path.lineTo(x, y - r)
    path.quadraticCurveTo(x, y, x - r, y)
    path.lineTo(-x + r, y)
    path.quadraticCurveTo(-x, y, -x, y - r)
    path.lineTo(-x, -y + r)
    path.quadraticCurveTo(-x, -y, -x + r, -y)
    path.closePath()
    return path
  }
  const rim = contour(new T.Shape(), 0.344, 0.252, 0.049)
  rim.holes.push(contour(new T.Path(), 0.242, 0.166, 0.025))
  mesh(cup, extrude(rim, 0.069, 0.009), m.rubber, 0, 0, 0.057)
  plate(cup, m.optic, 0.234, 0.165, 0.012, 0.026, 0, 0, 0.038)
  const eyepiece = plate(cup, m.glass, 0.222, 0.148, 0.014, 0.022, 0, 0, 0.046)
  eyepiece.name = 'CAM_RearEyepiece'
  eyepiece.castShadow = false
  const c = canvas(448, 296)
  rect(
    c,
    4,
    4,
    440,
    288,
    37,
    gradient(c, 0, 0, 180, 295, [
      [0, '#bfdef5ad'],
      [0.48, '#7a9cbd41'],
      [0.49, '#25223275'],
      [1, '#706fb334'],
    ])
  )
  for (const x of [96, 352])
    for (const y of [62, 234]) {
      line(c, x, y, x + (x < 224 ? 28 : -28), y, '#e3e9d877', 3)
      line(c, x, y, x, y + (y < 148 ? 25 : -25), '#e3e9d877', 3)
    }
  decal(cup, c, 0.214, 0.141, 0, 0, 0.054, { emissive: 0x253747, roughness: 0.12 }).renderOrder = 4
  return eyepiece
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
  const bay = buildBay(root, chassis, m)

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
  const eyepiece = rearShell(chassis, m)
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
  const optics = lens(front, m),
    power = powerSwitch(root, m)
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
  const { count, exit } = bay
  const push = new Spring(0, 48, 0.62),
    angle = new Spring()
  let held = 0,
    burst = 0
  ground(root)
  return {
    root,
    exit,
    optics,
    finder: root.getObjectByName('CAM_Finder'),
    eyepiece,
    power,
    bay,
    dry() {
      push.goal = 0.33
      held = 0.093
    },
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

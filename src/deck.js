import * as T from 'three'
import { TAU, tapes, keyNames, keyLabels, Spring, clamp, clock, pad } from './config.js'
import { canvas, texture, label, rect, line, mono, sans, circle, grain, gradient } from './textures.js'
import {
  group,
  box,
  mesh,
  plate,
  disk,
  bead,
  extrude,
  ridges,
  ground,
  interactive,
  decal,
  screw,
  counter,
  type,
  tube,
} from './parts.js'

function tapeArtwork(tape) {
  const c = canvas(1340, 810)
  rect(c, 25, 27, 1290, 716, 40, tape.paper)
  rect(c, 45, 45, 1250, 680, 25, tape.ink)
  rect(c, 50, 50, 1240, 670, 23, tape.paper)
  tape.bands.forEach((v, i) => rect(c, 49, 244 + i * 70, 1242, 71, 0, v))
  rect(c, 105, 85, 106, 106, 11, tape.ink)
  label(c, 'A', 158, 141, 87, tape.paper, 700)
  const fit = (s, limit) =>
    Array.from(s).length > limit
      ? Array.from(s)
          .slice(0, limit - 1)
          .join('') + '…'
      : s
  const index = pad(tapes.indexOf(tape) + 1)
  const timed = tape.external ? 'LINK' : clock(tape.duration)
  label(c, fit(tape.name, 28), 248, 125, 63, tape.ink, 700, sans, 'left', 747)
  label(
    c,
    'SIDE A    /    ' +
      (tape.builtin
        ? 'STEREO   120 μs   EQ'
        : fit(tape.artist || (tape.external ? 'LINK CARD' : 'LOCAL AUDIO'), 29)),
    249,
    181,
    29,
    tape.ink,
    500,
    mono,
    'left',
    752
  )
  label(
    c,
    tape.builtin ? 'C-60' : tape.mark,
    1134,
    128,
    tape.builtin ? 79 : 65,
    tape.ink,
    800,
    sans,
    'center',
    217
  )
  if (tape.favorite) label(c, '★', 1134, 184, 33, tape.bands[0], 600, sans)
  rect(c, 91, 206, 1158, 392, 190, '#161617')
  rect(c, 97, 212, 1146, 380, 187, '#56534e')
  rect(c, 103, 218, 1134, 368, 184, '#141415')
  label(
    c,
    tape.builtin
      ? 'HIGH OUTPUT    •    LOW NOISE'
      : tape.url
        ? new URL(tape.url).hostname
        : fit(tape.tag || 'TYPE I    •    STEREO', 31),
    668,
    648,
    30,
    tape.ink,
    600,
    mono,
    'center',
    735
  )
  label(c, 'NO. ' + index, 193, 649, 33, tape.ink, 700, mono)
  label(c, timed, 1126, 649, 37, tape.ink, 700, mono)
  grain(c, 11)
  return c
}
function cogwheel(p, m, x) {
  const rotor = group(p, x, 0, 0.055, x < 0 ? 'TAPE_Reel_L' : 'TAPE_Reel_R')
  const gear = new T.Shape(),
    cut = new T.Path()
  gear.absarc(0, 0, 0.096, 0, TAU, false)
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 10; j++) {
      const a = ((i * 10 + j) * TAU) / 60,
        r = j < 3 ? 0.048 : 0.067
      if (i + j === 0) cut.moveTo(r * Math.cos(a), r * Math.sin(a))
      else cut.lineTo(r * Math.cos(a), r * Math.sin(a))
    }
  }
  cut.closePath()
  gear.holes.push(cut)
  mesh(rotor, extrude(gear, 0.022, 0.0016), m.ivory, 0, 0, 0.001)
  disk(rotor, m.gun, 0.047, 0.025, 0, 0, 0, 0.003)
  disk(rotor, m.silver, 0.018, 0.028, 0, 0, 0)
  for (let i = 0; i < 3; i++) {
    const a = (TAU * i) / 3
    disk(rotor, m.black, 0.011, 0.004, 0.08 * Math.cos(a), 0.08 * Math.sin(a), 0.013, 0.001)
  }
  return rotor
}
function cassette(p, m) {
  const shell = m.phys(tapes[0].color, { roughness: 0.31, clearcoat: 0.35, transparent: true, opacity: 0.92 })
  const body = plate(p, shell, 1.34, 0.81, 0.084, 0.045, 0, 0, 0, 0.009)
  body.renderOrder = 1
  const art = decal(p, tapeArtwork(tapes[0]), 1.34, 0.81, 0, 0, 0.044)
  art.name = 'TAPE_Label'
  art.renderOrder = 2
  for (const x of [-0.612, 0.612]) for (const y of [-0.351, 0.351]) screw(p, m, x, y, 0.046, 0.016)
  const ribbon = m.std(0x372822, 0.33, 0.4)
  const windings = [],
    spools = []
  for (const x of [-0.374, 0.374]) {
    disk(p, m.black, 0.183, 0.007, x, 0, 0.048)
    const roll = group(p, x, 0, 0.053)
    disk(roll, ribbon, 0.18, 0.005, 0, 0, 0, 0.001)
    bead(roll, m.ring, 0.178, 0.0015, 0, 0, 0.003)
    for (let j = 0; j < 6; j++) bead(roll, m.black, 0.112 + j * 0.011, 0.0009, 0, 0, 0.003)
    roll.name = x < 0 ? 'TAPE_Winding_L' : 'TAPE_Winding_R'
    windings.push(roll)
    spools.push(cogwheel(p, m, x))
  }
  const strips = [-1, 1].map((sign) =>
    box(p, ribbon, 0.004, 0.286, 0.003, 0.001, sign * 0.51, -0.162, 0.057, 1)
  )
  plate(p, m.ring, 0.316, 0.106, 0.006, 0.039, 0, 0, 0.049)
  plate(p, m.black, 0.301, 0.092, 0.008, 0.033, 0, 0, 0.052)
  for (let j = -3; j <= 3; j++)
    box(p, m.ivory, 0.004, j % 3 ? 0.023 : 0.045, 0.004, 0.001, j * 0.039, 0, 0.059, 1)
  plate(p, m.gun, 0.824, 0.084, 0.02, 0.024, 0, -0.362, 0.052)
  for (const x of [-0.341, 0.341]) {
    disk(p, m.silver, 0.03, 0.018, x, -0.35, 0.062)
    disk(p, m.shadow, 0.018, 0.02, x, -0.35, 0.064)
  }
  box(p, ribbon, 1.019, 0.012, 0.012, 0.004, 0, -0.292, 0.058)
  screw(p, m, 0, -0.362, 0.066, 0.015)
  return {
    spools,
    windings,
    change(tape) {
      shell.color.set(tape.color)
      const previous = art.material.map
      art.material.map = texture(tapeArtwork(tape))
      previous.dispose()
    },
    wind(progress, travel) {
      const r0 = 0.098,
        Rmax = 0.18
      const radii = [1 - progress, progress].map((p) => Math.sqrt(r0 * r0 + p * (Rmax * Rmax - r0 * r0)))
      radii.forEach((r, i) => {
        const prev = windings[i].scale.x * Rmax
        windings[i].scale.set(r / Rmax, r / Rmax, 1)
        // Integral of -v/r over an interval with r² linear in tape length.
        spools[i].rotation.z -= (2 * travel) / (r + prev)
        const delta = 0.136 - r,
          sign = i === 0 ? -1 : 1
        strips[i].position.x = sign * (0.51 - delta * 0.5)
        strips[i].rotation.z = sign * Math.atan2(delta, 0.292)
        strips[i].scale.y = Math.hypot(0.292, delta) / 0.286
      })
    },
  }
}
function transport(p, m) {
  const bay = group(p, -0.32, -0.004, 0.09, 'DECK_Well')
  plate(bay, m.black, 1.468, 1.006, 0.031, 0.048, 0, 0, 0.009)
  plate(bay, m.ring, 1.352, 0.906, 0.026, 0.052, 0, 0, 0.033)
  for (const x of [-0.374, 0.374]) {
    disk(bay, m.black, 0.16, 0.048, x, 0, 0.064)
    disk(bay, m.silver, 0.063, 0.071, x, 0, 0.093)
    disk(bay, m.gun, 0.043, 0.074, x, 0, 0.1)
  }
  for (const sign of [-1, 1]) {
    disk(bay, m.rubber, 0.074, 0.067, 0.48 * sign, -0.33, 0.075)
    disk(bay, m.chrome, 0.032, 0.07, 0.48 * sign, -0.33, 0.08)
    disk(bay, m.gold, 0.022, 0.074, 0.221 * sign, -0.32, 0.077)
    disk(bay, m.silver, 0.036, 0.073, 0.557 * sign, 0.341, 0.077)
    screw(bay, m, 0.587 * sign, 0.17, 0.06)
  }
  box(bay, m.chrome, 0.26, 0.127, 0.08, 0.023, 0, -0.336, 0.085)
  box(bay, m.black, 0.12, 0.084, 0.018, 0.012, 0, -0.333, 0.126)
  for (let i = -1; i <= 1; i++) box(bay, m.gold, 0.012, 0.065, 0.012, 0.004, i * 0.036, -0.336, 0.139)
  const hinge = group(p, -0.32, -0.487, 0.298, 'DECK_Hinge')
  const carrier = interactive(group(hinge, 0, 0.479, 0, 'DECK_Cassette'), 'tape', 'EJECT  [E]')
  const media = cassette(carrier, m)
  const rim = group(hinge, 0, 0.483, 0.07, 'DECK_Door')
  for (const sign of [-1, 1]) {
    box(rim, m.gun, 1.435, 0.067, 0.143, 0.021, 0, 0.453 * sign, -0.04)
    box(rim, m.gun, 0.043, 0.927, 0.136, 0.018, 0.706 * sign, 0, -0.04)
    box(rim, m.chrome, 0.009, 0.914, 0.013, 0.004, 0.692 * sign, 0, 0.035)
    disk(rim, m.silver, 0.042, 0.18, 0.511 * sign, -0.482, -0.072).rotation.y = Math.PI / 2
  }
  const door = plate(rim, m.screen, 1.411, 0.931, 0.022, 0.034, 0, 0, 0.044, 0.005)
  door.castShadow = false
  door.renderOrder = 5
  interactive(door, 'tape', 'EJECT  [E]')
  const reflection = canvas(1024, 702)
  rect(
    reflection,
    0,
    0,
    1024,
    702,
    32,
    gradient(reflection, 0, 0, 768, 702, [
      [0, '#ffffff2b'],
      [0.41, '#fffdfa04'],
      [0.412, '#ffffff14'],
      [0.64, '#ffffff00'],
      [1, '#e3f4ff09'],
    ])
  )
  const shine = decal(rim, reflection, 1.406, 0.922, 0, 0, 0.056)
  shine.renderOrder = 6
  interactive(shine, 'tape', 'EJECT  [E]')
  return { hinge, carrier, media }
}
function meter(p, m) {
  const base = group(p, 0.746, 0.291, 0.3, 'DECK_VU')
  plate(base, m.black, 0.568, 0.326, 0.039, 0.033, 0, 0, 0)
  plate(base, m.ring, 0.542, 0.298, 0.013, 0.023, 0, 0, 0.021)
  const c = canvas(816, 403)
  rect(
    c,
    0,
    0,
    816,
    403,
    20,
    gradient(c, 0, 0, 0, 403, [
      [0, '#aa8d6a'],
      [0.12, '#eccc90'],
      [0.72, '#ffe5ad'],
      [1, '#cbab75'],
    ])
  )
  c.save()
  c.translate(408, 448)
  for (let i = 0; i <= 36; i++) {
    const a = -0.88 + (1.76 * i) / 36,
      col = i < 26 ? '#312821' : '#b3371c'
    c.save()
    c.rotate(a)
    line(c, 0, -387, 0, i % 4 === 0 ? -343 : -363, col, i % 4 === 0 ? 5 : 3)
    if (i >= 26) line(c, -11, -394, 11, -394, col, 12)
    if (i % 4 === 0)
      label(c, ['−20', '10', '7', '5', '3', '2', '0', '+1', '2', '3'][i / 4], 0, -312, 31, col, 700, sans)
    c.restore()
  }
  c.restore()
  label(c, 'VU', 408, 248, 54, '#2d251c', 700)
  label(c, 'dB', 709, 274, 25, '#53331a', 600, mono)
  grain(c, 8)
  const face = decal(base, c, 0.511, 0.253, 0, 0, 0.03, {
    transparent: false,
    alphaTest: 0.2,
    emissive: 0xffd499,
  })
  face.material.emissiveMap = face.material.map
  const needle = group(base, 0, -0.118, 0.039, 'DECK_Needle')
  box(needle, m.red, 0.005, 0.222, 0.004, 0.001, 0, 0.111, 0, 1)
  disk(base, m.black, 0.026, 0.017, 0, -0.113, 0.04)
  box(base, m.gun, 0.509, 0.026, 0.016, 0.005, 0, -0.125, 0.05)
  const cover = plate(base, m.screen, 0.53, 0.283, 0.009, 0.022, 0, 0, 0.068)
  cover.renderOrder = 4
  cover.castShadow = false
  return { needle, face }
}
function volume(p, m) {
  const base = group(p, 0.742, -0.287, 0.312, 'DECK_Volume')
  const c = canvas(512)
  for (let i = 0; i <= 30; i++) {
    c.save()
    c.translate(256, 256)
    c.rotate(-2.37 + i * 0.158)
    line(c, 0, -240, 0, i % 3 === 0 ? -215 : -229, '#282725', i % 3 === 0 ? 5 : 3)
    c.restore()
  }
  label(c, '0', 152, 442, 35)
  label(c, '10', 362, 442, 35)
  decal(base, c, 0.476, 0.476, 0, 0, 0.002)
  const knob = interactive(group(base, 0, 0, 0.002, 'DECK_Knob'), 'volume', 'VOL  ·  拖动')
  disk(knob, m.shadow, 0.181, 0.04, 0, 0, 0.011, 0.007)
  disk(knob, m.silver, 0.162, 0.107, 0, 0, 0.072, 0.01)
  ridges(knob, m.ring, 0.161, 0.004, 0.003, 0.08, 0.069, 104)
  disk(knob, m.chrome, 0.152, 0.012, 0, 0, 0.122)
  disk(knob, m.champagne, 0.142, 0.01, 0, 0, 0.13)
  const brushed = canvas(512)
  circle(brushed, 256, 256, 254, '#bcbab2')
  const conic = brushed.createConicGradient(0.4, 256, 256)
  for (let i = 0; i <= 8; i++) conic.addColorStop(i / 8, i % 2 ? '#ffffffde' : '#75746d8c')
  circle(brushed, 256, 256, 250, conic)
  for (let r = 1; r < 249; r += 3) {
    brushed.beginPath()
    brushed.arc(256, 256, r, 0, TAU)
    brushed.strokeStyle = '#61616149'
    brushed.stroke()
  }
  decal(knob, brushed, 0.274, 0.274, 0, 0, 0.136, { metalness: 0.49, roughness: 0.32 })
  box(knob, m.black, 0.012, 0.066, 0.005, 0.002, 0, 0.108, 0.14)
  type(base, 'VOLUME', 0.215, 0.042, 0, -0.232, 0.002, '#232323', sans, 700)
  return knob
}
function keyArt(id) {
  const c = canvas(360, 240),
    col = id === 'play' ? '#f8f1dd' : '#252728'
  const triangle = (x, y, rot, r) => {
    c.save()
    c.translate(x, y)
    c.rotate(rot)
    c.fillStyle = col
    c.beginPath()
    c.moveTo(r, 0)
    c.lineTo(-r, -r * 1.17)
    c.lineTo(-r, r * 1.17)
    c.fill()
    c.restore()
  }
  if (id === 'play') triangle(183, 120, 0, 58)
  if (id === 'stop') rect(c, 126, 66, 108, 108, 4, col)
  if (id === 'pause') for (const x of [131, 197]) rect(c, x, 61, 32, 118, 3, col)
  if (id === 'ff' || id === 'rew') for (const x of [138, 222]) triangle(x, 120, id === 'rew' ? Math.PI : 0, 42)
  if (id === 'eject') {
    triangle(180, 96, -Math.PI / 2, 47)
    rect(c, 124, 157, 112, 19, 3, col)
  }
  return c
}
function keys(p, m) {
  const keybed = group(p, -0.316, 0.677, 0.154, 'DECK_Keys')
  keybed.rotation.x = 0.693
  box(keybed, m.shadow, 1.49, 0.118, 0.283, 0.033, 0, -0.024, 0)
  return keyNames.map((id, i) => {
    const stem = interactive(
      group(keybed, (i - 2.5) * 0.241, 0.081, 0, 'KEY_' + id.toUpperCase()),
      id,
      id.toUpperCase() + '  ·  ' + keyLabels[i]
    )
    box(stem, m.black, 0.223, 0.115, 0.224, 0.018, 0, -0.055, 0)
    box(stem, id === 'play' ? m.red : m.champagne, 0.228, 0.092, 0.24, 0.021, 0, 0, 0, 4)
    const marked = decal(stem, keyArt(id), 0.185, 0.153, 0, 0.047, 0)
    marked.rotation.x = -Math.PI / 2
    return { id, stem, spring: new Spring(0, 45, 0.68), held: 0 }
  })
}
export function buildDeck(scene, m) {
  const root = group(scene, 1.7, 0, -0.1, 'DECK_Root')
  root.rotation.y = -0.22
  const body = group(root, 0, 0.784, 0, 'DECK_Frame')
  body.rotation.x = -Math.PI / 18
  const casework = interactive(group(body), 'deck', 'STEREO  ·  近看 [3]')
  box(casework, m.gun, 2.234, 1.393, 0.385, 0.073, 0, 0, -0.105, 5)
  box(casework, m.black, 2.214, 1.367, 0.086, 0.036, 0, 0, 0.062)
  box(casework, m.silver, 2.226, 0.214, 0.436, 0.047, 0, -0.599, 0.065, 4)
  box(casework, m.gun, 2.226, 0.121, 0.399, 0.026, 0, 0.546, 0.061)
  box(casework, m.gun, 0.097, 1.14, 0.32, 0.031, -1.061, -0.012, 0.13)
  box(casework, m.ring, 0.124, 1.112, 0.308, 0.024, 0.43, 0, 0.136)
  box(casework, m.silver, 0.689, 1.397, 0.345, 0.049, 0.77, -0.001, 0.125, 4)
  plate(casework, m.champagne, 0.645, 1.349, 0.025, 0.042, 0.767, 0, 0.295, 0.006)
  type(casework, 'Forma', 0.346, 0.098, 0.663, 0.57, 0.311, '#222321', sans, 800)
  type(casework, 'T–02', 0.136, 0.047, 0.942, 0.562, 0.311)
  type(casework, 'STEREO CASSETTE DECK', 0.638, 0.064, -0.615, -0.597, 0.288, '#242424', sans, 700)
  type(casework, '◀  AUTO REVERSE  ▶', 0.462, 0.045, 0.055, -0.597, 0.288, '#242424', mono, 700)
  for (const x of [-1.042, 1.042])
    for (const y of [-0.619, 0.619])
      screw(casework, m, x, x < 0 && y > 0 ? 0.567 : y, x > 0 ? 0.309 : y > 0 ? 0.264 : 0.287, 0.019)
  for (let i = 0; i < 18; i++)
    box(casework, m.black, 0.193, 0.013, 0.047, 0.006, 0.75, -0.398 + i * 0.045, -0.295, 1)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++)
      box(casework, m.rubber, 0.032, 0.018, 0.326, 0.008, side * 1.106, -0.389 + i * 0.035, -0.041, 1)
    const foot = group(root, 0.792 * side, 0, 0)
    tube(
      foot,
      m.silver,
      [
        [0, 0.433, -0.188],
        [0, 0.098, -0.368],
        [0, 0.046, -0.362],
        [0, 0.039, -0.206],
        [0, 0.04, 0.069],
      ],
      0.026
    )
    box(foot, m.rubber, 0.319, 0.123, 0.562, 0.032, 0, 0.0615, -0.052)
  }
  const jack = group(casework, 1.117, 0.384, -0.013, 'DECK_Phones')
  jack.rotation.y = Math.PI / 2
  disk(jack, m.black, 0.089, 0.021, 0, 0, 0)
  disk(jack, m.gold, 0.068, 0.035, 0, 0, 0.006)
  disk(jack, m.shadow, 0.048, 0.039, 0, 0, 0.007)
  type(jack, 'PHONES', 0.209, 0.047, 0, 0.131, 0.003, '#e5e2d9')
  const { hinge, media, carrier } = transport(body, m)
  const { face, needle } = meter(body, m)
  const knob = volume(body, m)
  const count = counter(casework, m, 0.827, 0.017, 0.315, 0.282, 0.093, 3, 'DECK_Counter')
  type(casework, 'TAPE COUNTER', 0.306, 0.032, 0.827, -0.082, 0.312)
  const ledMat = m.std(0x8f331d, 0.3, 0.32, { emissive: 0xff5116 })
  disk(casework, m.gun, 0.05, 0.024, 0.558, 0.016, 0.314)
  const led = disk(casework, ledMat, 0.036, 0.028, 0.558, 0.016, 0.324, 0.011)
  type(casework, 'PWR', 0.104, 0.031, 0.557, -0.06, 0.311)
  led.name = 'DECK_LED'
  const row = keys(body, m)
  const door = new Spring(0, 10, 0.68),
    level = new Spring(0, 22, 0.58),
    wheel = new Spring(0.6, 30)
  const change = new Spring(0, 15, 0.72)
  let lastTape = 0
  ground(root)
  return {
    root,
    body,
    hinge,
    carrier,
    media,
    knob,
    needle,
    row,
    led,
    press(id) {
      const key = row.find((k) => k.id === id)
      if (key) key.held = 0.115
    },
    update(dt, state, travel, rms, dark) {
      door.goal = state.open ? 1 : 0
      hinge.rotation.x = (door.step(dt) * Math.PI) / 4
      if (state.tape !== lastTape) {
        lastTape = state.tape
        change.x = state.exchanging ? 0 : 0.76
        media.change(tapes[lastTape])
      }
      carrier.position.y = 0.479 + door.x * 0.133 + change.step(dt) * 0.195
      const lift = state.tapeLift || 0
      carrier.position.y += lift * 0.885
      carrier.position.z = -Math.min(0.17, lift * 0.88)
      carrier.rotation.y = ((state.tapeTurn || 0) * Math.PI) / 2
      media.wind(tapes[state.tape].external ? 0.5 : state.time / tapes[state.tape].duration, travel)
      const active = ['play', 'ff', 'rew'].includes(state.mode)
      row.forEach((k) => {
        k.held -= dt
        const lock = k.id === state.mode && k.id !== 'stop'
        k.spring.goal = k.held > 0 || lock ? 1 : 0
        k.stem.position.y = 0.081 - k.spring.step(dt) * 0.071
      })
      level.goal = clamp(Math.pow(rms * 6.4, 0.65))
      needle.rotation.z = 0.87 - 1.74 * level.step(dt)
      face.material.emissiveIntensity = 0.09 + dark * 0.49 + (active ? 0.16 : 0)
      ledMat.emissiveIntensity = active ? 2.25 + dark * 2 : 0.085
      wheel.goal = state.volume
      knob.rotation.z = (0.5 - wheel.step(dt)) * 4.74
      count(Math.floor(state.time) % 1000, dt)
    },
  }
}

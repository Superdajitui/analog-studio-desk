import { colors, pad } from './config.js'
import { canvas, rect, label, line, mono, sans, grain } from './textures.js'
import { group, box, plate, disk, type, decal, counter, interactive, screw } from './parts.js'

// All distances are local to CAM_Root. The pack and the slide each have
// a straight run through the door before they can pitch or move sideways.
export const packSeat = 0.266,
  packLevel = 0.209,
  filmPlane = 0.239,
  pullOut = 0.882,
  freeEnd = 1.66
const top = (o) => {
  o.rotation.x = -Math.PI / 2
  return o
}
function fadeGroup(node) {
  const copies = new Map()
  node.traverse((child) => {
    if (!child.material) return
    const src = child.material
    if (!copies.has(src)) {
      const mat = src.clone()
      mat.transparent = true
      copies.set(src, mat)
    }
    child.material = copies.get(src)
  })
  return (alpha) => {
    node.visible = alpha > 0
    for (const mat of copies.values()) mat.opacity = alpha
  }
}

function darkSlide(parent, m) {
  const slide = interactive(
    group(parent, 0, filmPlane - packLevel, 0.022, 'CAM_DarkSlide'),
    'slide',
    'REMOVE DARK SLIDE'
  )
  box(slide, m.black, 1.045, 0.006, 1.058, 0.0028, 0, 0, 0)
  const c = canvas(1024),
    silver = '#c2c2b8'
  rect(c, 0, 0, 1024, 1024, 0, '#191b1a')
  for (let i = 0; i < 12; i++) rect(c, 58 + 7 * i, 52, 4, 40, 1, silver)
  label(c, 'FORMA    /    INSTANT', 963, 74, 29, silver, 500, mono, 'right')
  line(c, 56, 127, 968, 127, silver, 2)
  for (let i = -1; i <= 1; i++) {
    line(c, 458, 333 + i * 46, 512, 368 + i * 46, silver, 9)
    line(c, 512, 368 + i * 46, 566, 333 + i * 46, silver, 9)
  }
  label(c, 'COLOR FILM · ISO 640 · 10 EXP', 512, 540, 40, silver, 500, mono)
  label(c, 'REMOVE / 10 EXP', 512, 796, 77, '#e7e4db', 650, sans)
  line(c, 56, 883, 968, 883, silver, 2)
  label(c, 'DARK SLIDE', 60, 943, 30, silver, 600, mono, 'left')
  label(c, '№   01 — 70', 968, 943, 30, silver, 600, mono, 'right')
  grain(c, 7)
  top(decal(slide, c, 1.04, 1.054, 0, 0.0036, 0, { metalness: 0.38, roughness: 0.46 })).renderOrder = 4
  return slide
}
function pack(root, m, fresh) {
  const node = interactive(
    group(root, 0, packLevel, packSeat, fresh ? 'CAM_FreshPack' : 'CAM_EmptyPack'),
    fresh ? 'insert' : 'pull',
    fresh ? 'INSERT FRESH PACK' : 'PULL EMPTY PACK'
  )
  const plastic = fresh ? m.ivory : m.gun
  box(node, m.rubber, 1.174, 0.043, 1.128, 0.015, 0, -0.009, 0)
  box(node, m.shadow, 1.063, 0.006, 1.08, 0.003, 0, 0.016, 0)
  for (const s of [-1, 1]) {
    box(node, plastic, 0.06, 0.048, 1.126, 0.01, s * 0.56, 0.006, 0)
    for (let j = 0; j < 10; j++) box(node, m.ring, 0.013, 0.033, 0.01, 0.003, s * 0.59, 0, 0.332 + 0.022 * j, 1)
    box(node, m.gold, 0.189, 0.003, 0.242, 0.001, s * 0.304, -0.031, 0.19)
    box(node, m.black, 0.004, 0.003, 0.24, 0.001, s * 0.304, -0.032, 0.19)
    box(node, m.gold, 0.051, 0.003, 0.042, 0.001, s * 0.304, -0.031, 0.379)
  }
  box(node, plastic, 1.076, 0.039, 0.035, 0.006, 0, 0.005, -0.553)
  const rim = box(node, plastic, 1.13, 0.037, 0.018, 0.003, 0, 0.001, 0.562)
  if (fresh) {
    colors.forEach((col, i) =>
      box(node, m.std(col, 0.53), 0.009, 0.003, 0.893, 0.001, -0.574 + 0.009 * i, 0.031, 0, 1)
    )
    colors.forEach((col, i) =>
      box(node, m.std(col, 0.53), 0.053, 0.038, 0.002, 0.0008, (i - 1.5) * 0.053, 0.001, 0.572, 1)
    )
  }
  const ctx = canvas(832, 272)
  const print = top(decal(node, ctx, 0.985, 0.321, 0, 0.0203, 0.364))
  function mark(n) {
    ctx.clearRect(0, 0, 832, 272)
    const silver = '#ccc9bb'
    line(ctx, 12, 28, 820, 28, silver, 2)
    label(ctx, (n ? 'FILM' : 'EMPTY') + ' · ' + pad(n), 416, 132, 91, silver, 600, mono)
    label(ctx, n ? 'EXPOSURES  REMAINING' : 'REMOVE   /   RECYCLE', 416, 224, 26, '#989687', 500, mono)
    print.material.map.needsUpdate = true
  }
  mark(fresh ? 10 : 0)
  const fade = fadeGroup(node)
  fade(0)
  return { node, mark, fade, edge: rim.material }
}

export function buildBay(root, chassis, m) {
  const cavity = group(chassis, 0, 0, 0, 'CAM_FilmChamber')
  // The lower tray ends behind the hinge. No solid block across the loading path.
  box(cavity, m.gun, 1.705, 0.054, 1.793, 0.024, 0, 0.067, -0.034)
  box(cavity, m.shadow, 1.396, 0.024, 1.77, 0.01, 0, 0.103, -0.025)
  box(cavity, m.silver, 1.779, 0.207, 0.446, 0.064, 0, 0.181, -0.732)
  box(cavity, m.rubber, 1.39, 0.182, 0.142, 0.012, 0, 0.194, -0.461)
  box(cavity, m.black, 1.77, 0.032, 1.867, 0.015, 0, 0.302, -0.009)
  box(cavity, m.ivory, 1.823, 0.14, 1.946, 0.058, 0, 0.356, 0.004, 5)
  for (const sign of [-1, 1]) {
    box(cavity, m.silver, 0.203, 0.211, 1.755, 0.045, sign * 0.788, 0.18, 0.067, 5)
    box(cavity, m.rubber, 0.052, 0.194, 1.307, 0.009, sign * 0.666, 0.193, 0.22)
    const rail = group(cavity, sign * 0.619, 0.162, 0.242, 'CAM_Guide' + (sign > 0 ? 'R' : 'L'))
    box(rail, m.silver, 0.028, 0.096, 1.253, 0.005, 0, 0, 0)
    box(rail, m.chrome, 0.087, 0.009, 1.257, 0.003, -sign * 0.037, 0.01, 0)
    box(rail, m.silver, 0.032, 0.006, 1.262, 0.002, 0, 0.048, 0)
    const spring = box(cavity, m.champagne, 0.177, 0.009, 0.574, 0.004, sign * 0.18, 0.142, -0.083)
    spring.rotation.x = -0.106
    box(cavity, m.gold, 0.089, 0.013, 0.132, 0.004, sign * 0.304, 0.121, 0.53)
    box(cavity, m.gold, 0.057, 0.007, 0.169, 0.003, sign * 0.304, 0.147, 0.53).rotation.x = -0.263
  }

  // Hinge y=.068 and outer lip depth=.039 give at least .029 clearance.
  const hinge = interactive(group(root, 0, 0.068, 0.916, 'CAM_FilmHinge'), 'reload', 'FILM LATCH [R]')
  const door = group(hinge, 0, 0, 0, 'CAM_FilmDoor')
  const slot = group(door, 0, filmPlane - 0.068, 0, 'CAM_FilmSlot')
  plate(door, m.silver, 1.364, 0.135, 0.036, 0.021, 0, 0.074, 0.016, 0.009)
  plate(door, m.gun, 1.324, 0.089, 0.015, 0.017, 0, 0.091, -0.005)
  type(door, 'F I L M     •     6 4 0', 0.264, 0.031, 0, 0.073, 0.035, '#505051')
  for (const s of [-1, 1]) {
    box(door, m.gun, 0.085, 0.113, 0.03, 0.012, s * 0.632, 0.151, 0.016)
    disk(door, m.ring, 0.022, 0.143, s * 0.59, 0.019, 0).rotation.y = Math.PI / 2
    screw(door, m, s * 0.574, 0.064, 0.035, 0.014)
    plate(door, m.chrome, 0.061, 0.021, 0.01, 0.006, s * 0.591, 0.195, -0.001)
    const roller = group(slot, 0, s * 0.023, -0.009, s === 1 ? 'CAM_RollerTop' : 'CAM_RollerBottom')
    disk(roller, m.chrome, 0.016, 1.173, 0, 0, 0, 0.002).rotation.y = Math.PI / 2
    for (const end of [-1, 1]) disk(roller, m.ring, 0.019, 0.044, end * 0.564, 0, 0).rotation.y = Math.PI / 2
    box(slot, m.black, 1.23, 0.028, 0.033, 0.006, 0, s * 0.027, 0.017)
    box(slot, m.rubber, 1.188, 0.008, 0.016, 0.003, 0, s * 0.012, 0.031)
  }
  const latch = interactive(group(root, -0.786, 0.184, 0.948, 'CAM_FilmLatch'), 'reload', 'FILM LATCH [R]')
  plate(latch, m.gun, 0.145, 0.118, 0.018, 0.025, 0, 0, 0)
  type(latch, 'OPEN', 0.093, 0.031, 0, 0.033, 0.011, '#eee8dc')
  const release = group(latch, 0, -0.016, 0.013, 'CAM_LatchSlider')
  const button = plate(release, m.champagne.clone(), 0.117, 0.054, 0.029, 0.013, 0, 0, 0)
  button.material.emissive.setHex(0xe78941)
  button.material.emissiveIntensity = 0
  for (let i = -2; i <= 2; i++) box(release, m.ring, 0.004, 0.031, 0.003, 0.001, 0.014 * i, 0, 0.015, 1)
  const count = counter(chassis, m, 0.784, 0.18, 0.95, 0.121, 0.085, 2, 'CAM_Counter')
  const exit = group(root, 0, filmPlane, 0.98, 'CAM_PrintExit')
  const old = pack(root, m, false),
    fresh = pack(root, m, true)
  const slide = darkSlide(fresh.node, m)
  const fadeSlide = fadeGroup(slide)
  const { edge } = fresh
  edge.emissive.setHex(0xebbb76)
  edge.emissiveIntensity = 0
  return { exit, count, hinge, slot, release, latch, button, old, fresh, edge, slide, fadeSlide }
}

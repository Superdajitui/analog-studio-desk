import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { TAU, pad } from './config.js'
import { canvas, texture, label, mono, rect, line } from './textures.js'

const cache = new Map()
function geometry(key, build) {
  if (!cache.has(key)) cache.set(key, build())
  return cache.get(key)
}
export function attach(parent, obj, x, y, z, name) {
  obj.position.set(x, y, z)
  if (name) obj.name = name
  parent.add(obj)
  return obj
}
export function group(parent, x = 0, y = 0, z = 0, name = '') {
  return attach(parent, new T.Group(), x, y, z, name)
}
export function mesh(parent, geo, mat, x, y, z, cast = true) {
  const o = attach(parent, new T.Mesh(geo, mat), x, y, z)
  o.castShadow = cast
  o.receiveShadow = true
  return o
}
export function box(p, m, w, h, d, r, x, y, z, seg = 3) {
  return mesh(
    p,
    geometry(['b', w, h, d, r, seg].join(), () => new RoundedBoxGeometry(w, h, d, seg, r)),
    m,
    x,
    y,
    z
  )
}
export function extrude(shape, depth, bevel, steps = 4) {
  const g = new T.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    steps: 1,
    curveSegments: 24,
    bevelEnabled: true,
    bevelSegments: steps,
    bevelThickness: bevel,
    bevelSize: bevel,
  })
  g.translate(0, 0, bevel - depth * 0.5)
  return g
}
// A plate can have a corner radius larger than its thickness.
export function plate(p, m, w, h, d, r, x, y, z, b = 0.004) {
  b = Math.min(b, d * 0.48, r * 0.9)
  const g = geometry(['p', w, h, d, r, b].join(), () => {
    const a = w * 0.5 - b,
      v = h * 0.5 - b,
      l = r - b
    const s = new T.Shape()
    s.moveTo(-a + l, -v)
    s.lineTo(a - l, -v)
    s.quadraticCurveTo(a, -v, a, -v + l)
    s.lineTo(a, v - l)
    s.quadraticCurveTo(a, v, a - l, v)
    s.lineTo(-a + l, v)
    s.quadraticCurveTo(-a, v, -a, v - l)
    s.lineTo(-a, -v + l)
    s.quadraticCurveTo(-a, -v, -a + l, -v)
    const geo = extrude(s, d, b, 3)
    const pos = geo.attributes.position,
      uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / w, 0.5 + pos.getY(i) / h)
    return geo
  })
  return mesh(p, g, m, x, y, z)
}
export function disk(p, m, r, d, x, y, z, b = 0.003, hole = 0) {
  b = Math.min(d * 0.46, b, (r - hole) * 0.22)
  const g = geometry(['d', r, d, b, hole].join(), () => {
    const s = new T.Shape()
    const steps = r < 0.034 ? 24 : r > 0.1 ? 96 : 64
    const loop = (path, radius, dir) => {
      for (let i = 0; i < steps; i++) {
        const a = ((dir * i) / steps) * TAU
        path[i ? 'lineTo' : 'moveTo'](radius * Math.cos(a), radius * Math.sin(a))
      }
      path.closePath()
    }
    loop(s, r - b, 1)
    if (hole) {
      const path = new T.Path()
      loop(path, hole + b, -1)
      s.holes.push(path)
    }
    return extrude(s, d, b, r > 0.105 ? 5 : 2)
  })
  return mesh(p, g, m, x, y, z)
}
export function bead(p, m, r, t, x, y, z) {
  return mesh(
    p,
    geometry(['t', r, t].join(), () => new T.TorusGeometry(r, t, 8, 96)),
    m,
    x,
    y,
    z,
    false
  )
}
export function ridges(p, m, r, w, h, depth, z, n) {
  const geo = geometry(['r', w, h, depth].join(), () => new RoundedBoxGeometry(w, h, depth, 1, w * 0.32))
  const obj = new T.InstancedMesh(geo, m, n)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU
    obj.setMatrixAt(i, new T.Matrix4().makeRotationZ(a).setPosition(-r * Math.sin(a), r * Math.cos(a), z))
  }
  p.add(obj)
  return obj
}
export function tube(p, m, pts, r, segments = 48) {
  const curve = new T.CatmullRomCurve3(pts.map((a) => new T.Vector3(...a)))
  return mesh(p, new T.TubeGeometry(curve, segments, r, 12, false), m, 0, 0, 0)
}
export function decal(p, ctx, w, h, x, y, z, props = {}) {
  const map = texture(ctx)
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  const mat = new T.MeshStandardMaterial({
    map,
    transparent: true,
    roughness: 0.56,
    alphaTest: 0.015,
    depthWrite: false,
    ...props,
  })
  const o = mesh(
    p,
    geometry(['l', w, h].join(), () => new T.PlaneGeometry(w, h)),
    mat,
    x,
    y,
    z,
    false
  )
  o.renderOrder = 1
  return o
}
export function type(p, text, w, h, x, y, z, color = '#20201f', font = mono, weight = 600) {
  const c = canvas(640, Math.round((640 * h) / w))
  label(c, text, 320, c.canvas.height * 0.52, c.canvas.height * 0.86, color, weight, font, 'center', 631)
  return decal(p, c, w, h, x, y, z)
}
export function screw(p, m, x, y, z, r = 0.022) {
  const obj = group(p, x, y, z)
  obj.rotation.z = (x * 74 + y * 36) % 3
  disk(obj, m.black, r * 1.13, 0.005, 0, 0, 0)
  disk(obj, m.silver, r, 0.007, 0, 0, 0.003)
  for (let i = 0; i < 2; i++)
    box(obj, m.black, r * 1.27, r * 0.24, 0.002, 0.001, 0, 0, 0.007, 1).rotation.z = (i * Math.PI) / 2
  return obj
}
export function interactive(obj, action, title) {
  obj.userData = { ...obj.userData, action, title }
  return obj
}
export function ground(root) {
  root.updateWorldMatrix(true, true)
  const bounds = new T.Box3().setFromObject(root)
  root.position.y -= bounds.min.y
  root.updateWorldMatrix(true, true)
  return root
}
export function counter(p, m, x, y, z, w, h, n, name) {
  const mount = group(p, x, y, z, name)
  plate(mount, m.gun, w + 0.048, h + 0.048, 0.024, 0.022, 0, 0, 0)
  plate(mount, m.shadow, w + 0.021, h + 0.022, 0.012, 0.012, 0, 0, 0.011)
  const c = canvas(n * 112, 150)
  const o = decal(mount, c, w, h, 0, 0, 0.018)
  let previous = -1,
    next = -1,
    elapsed = 1
  return (value, dt) => {
    if (next !== value) {
      previous = next < 0 ? value : next
      next = value
      elapsed = 0
    }
    if (elapsed >= 0.18) return
    elapsed += dt
    const a = pad(previous, n),
      b = pad(next, n),
      frac = 1 - (1 - Math.min(1, elapsed / 0.18)) ** 3
    c.fillStyle = '#090908'
    c.fillRect(0, 0, n * 112, 150)
    for (let i = 0; i < n; i++) {
      const xx = i * 112 + 56,
        off = a[i] === b[i] ? 0 : 150 * frac
      rect(c, xx - 52, 0, 104, 150, 6, '#222220')
      label(c, a[i], xx, 78 - off, 122, '#fff4de', 700, mono)
      if (off) label(c, b[i], xx, 228 - off, 122, '#fff4de', 700, mono)
      line(c, xx - 51, 75, xx + 51, 75, '#0008', 3)
    }
    o.material.map.needsUpdate = true
  }
}

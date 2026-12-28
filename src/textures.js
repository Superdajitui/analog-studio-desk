import * as T from 'three'
import { TAU, random, clamp } from './config.js'

export const mono = 'ui-monospace, "SF Mono", "Space Mono", Consolas, monospace'
export const sans = '"Helvetica Neue", Arial, "Microsoft YaHei", sans-serif'
export function canvas(w, h = w) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el.getContext('2d')
}
export function texture(ctx, data = false, repeat = 1) {
  const tex = new T.CanvasTexture(ctx.canvas)
  if (!data) tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 8
  return tex
}
export function rect(c, x, y, w, h, r, color) {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fillStyle = color
  c.fill()
}
export function circle(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
}
export function line(c, x1, y1, x2, y2, col, width = 1) {
  c.strokeStyle = col
  c.lineWidth = width
  c.beginPath()
  c.moveTo(x1, y1)
  c.lineTo(x2, y2)
  c.stroke()
}
export function label(
  c,
  t,
  x,
  y,
  size,
  color = '#151516',
  weight = 600,
  font = sans,
  align = 'center',
  max = Infinity
) {
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.font = weight + ' ' + size + 'px ' + font
  c.textAlign = align
  c.fillText(t, x, y, Math.min(1e6, max))
}
export function gradient(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1)
  stops.forEach(([n, col]) => g.addColorStop(n, col))
  return g
}
export function grain(c, amount = 12, seed = 827) {
  const { width: w, height: h } = c.canvas
  const img = c.getImageData(0, 0, w, h),
    d = img.data,
    rnd = random(seed)
  for (let i = 0; i < d.length; i += 4) {
    const v = (rnd() + rnd() + rnd() - 1.5) * amount
    d[i] += v
    d[i + 1] += v
    d[i + 2] += v
  }
  c.putImageData(img, 0, 0)
}
export function noise(n, seed) {
  const rnd = random(seed),
    arr = Float32Array.from({ length: n * n }, rnd)
  return (x, y) => {
    x *= n
    y *= n
    const i = Math.floor(x),
      j = Math.floor(y)
    const a = x - i,
      b = y - j,
      u = a * a * (3 - 2 * a),
      v = b * b * (3 - 2 * b)
    const get = (p, q) => arr[((q + n) % n) * n + ((p + n) % n)]
    return (
      (1 - v) * ((1 - u) * get(i, j) + u * get(i + 1, j)) +
      v * ((1 - u) * get(i, j + 1) + u * get(i + 1, j + 1))
    )
  }
}
function pebbles(n) {
  const rnd = random(15),
    dots = Array.from({ length: n * n }, () => [rnd() * 0.85, rnd() * 0.85])
  return (x, y) => {
    x *= n
    y *= n
    let a = 10,
      b = 10
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
      for (let i = Math.floor(x) - 1; i <= Math.floor(x) + 1; i++) {
        const [u, v] = dots[((j + n) % n) * n + ((i + n) % n)],
          d = (i + u - x) ** 2 + (j + v - y) ** 2
        if (d < a) {
          b = a
          a = d
        } else if (d < b) b = d
      }
    return clamp((b - a) * 5)
  }
}
function surface(n, fn) {
  const c = canvas(n),
    img = c.createImageData(n, n)
  let k = 0
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const l = fn(x / n, y / n, x, y)
      img.data[k++] = l
      img.data[k++] = l
      img.data[k++] = l
      img.data[k++] = 255
    }
  c.putImageData(img, 0, 0)
  return c
}
export function buildMaterials() {
  const rnd = random(494),
    coarse = noise(8, 756),
    mid = noise(52, 56),
    fine = noise(230, 26)
  const stone = surface(1024, (x, y) => {
    const f = fine(x, y),
      m = mid(x, y),
      t = coarse(x, y + 0.06 * m)
    const pore = f > 0.8 && rnd() > 0.52 ? rnd() * 41 : 0
    return 231 + t * 13 + m * 6 + f * 6 + (rnd() - 0.5) * 14 - pore
  })
  for (let i = 0; i < 4800; i++) {
    const x = rnd() * 1024,
      y = rnd() * 1024,
      s = rnd() ** 2 * 2
    stone.fillStyle = 'rgba(115,103,84,' + rnd() * 0.22 + ')'
    stone.beginPath()
    stone.ellipse(x, y, s * 1.24, s * 0.71, rnd() * 3, 0, TAU)
    stone.fill()
  }
  const rows = Array.from({ length: 512 }, () => rnd())
  const brush = surface(512, (x, y, i, j) => 172 + rows[j] * 49 + mid(x, y) * 12 + rnd() * 20)
  const cells = pebbles(46)
  const skin = surface(512, (x, y) => 127 + cells(x, y) * 73 + rnd() * 32 + coarse(x, y) * 20)
  const micro = surface(512, () => 134 + rnd() * 110)
  const fiber = surface(512, (x, y) => 158 + fine(x, y) * 34 + rnd() * 54)
  const brushed = texture(brush, true, 2),
    abs = texture(micro, true, 2),
    leather = texture(skin, true, 1.75)
  const std = (color, roughness = 0.48, metalness = 0.05, opts = {}) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, ...opts })
  const phys = (color, opts) => new T.MeshPhysicalMaterial({ color, ...opts })
  function tint(src, weight, repeat, data = false) {
    const c = canvas(src.canvas.width)
    c.fillStyle = '#fff'
    c.fillRect(0, 0, c.canvas.width, c.canvas.height)
    c.globalAlpha = weight
    c.drawImage(src.canvas, 0, 0)
    return texture(c, data, repeat)
  }
  const alu = { map: tint(brush, 0.077, 2), roughnessMap: brushed, bumpMap: brushed, bumpScale: 0.0017 }
  const materials = {
    std,
    phys,
    stone: std(0xded9ce, 0.94, 0, {
      map: texture(stone, false, 92),
      roughnessMap: texture(stone, true, 92),
      bumpMap: texture(stone, true, 92),
      bumpScale: 0.009,
    }),
    ivory: phys(0xefece4, {
      roughness: 0.42,
      clearcoat: 0.1,
      clearcoatRoughness: 0.35,
      map: tint(micro, 0.035, 2),
      roughnessMap: tint(micro, 0.09, 2, true),
      bumpMap: abs,
      bumpScale: 0.0018,
    }),
    silver: std(0xd6d4cf, 0.33, 0.88, alu),
    gun: std(0x2d2f32, 0.39, 0.8, alu),
    champagne: std(0xd7d2c5, 0.36, 0.65, alu),
    chrome: std(0xe1e0de, 0.17, 0.95),
    ring: std(0x484746, 0.3, 0.73),
    leather: std(0x22211f, 0.84, 0.02, {
      map: tint(skin, 0.14, 1.75),
      roughnessMap: leather,
      bumpMap: leather,
      bumpScale: 0.009,
    }),
    rubber: std(0x1e1e1f, 0.67, 0.03, {
      map: tint(micro, 0.035, 2),
      roughnessMap: tint(micro, 0.09, 2, true),
      bumpMap: abs,
      bumpScale: 0.002,
    }),
    black: std(0x121314, 0.46, 0.12),
    shadow: std(0x080808, 0.87, 0),
    red: phys(0xc84634, { roughness: 0.33, clearcoat: 0.3 }),
    gold: std(0xd3a14c, 0.21, 0.88),
    paper: std(0xf5f1e7, 0.78, 0.01, { bumpMap: texture(fiber, true, 3), bumpScale: 0.002 }),
    glass: phys(0x494573, {
      transmission: 0.9,
      ior: 1.52,
      thickness: 0.35,
      roughness: 0.04,
      iridescence: 0.32,
      iridescenceIOR: 1.38,
      clearcoat: 0.13,
      attenuationDistance: 0.38,
      attenuationColor: new T.Color(0x324462),
    }),
    optic: phys(0x182436, { roughness: 0.085, metalness: 0.34, iridescence: 0.72, clearcoat: 0.72 }),
    screen: phys(0xc0afa1, {
      transparent: true,
      opacity: 0.19,
      transmission: 0.32,
      depthWrite: false,
      roughness: 0.12,
      ior: 1.48,
      thickness: 0.028,
      clearcoat: 0.84,
    }),
  }
  return materials
}

import { canvas, circle, rect, line, gradient, grain, noise } from './textures.js'
import { clamp, random, TAU, pad, signed } from './config.js'
import { label, mono } from './textures.js'

const N = 1280
// One geometry for capture, coating and export. The bottom margin carries the data stamp.
export const paper = { width: 1536, height: 2304, border: 96, imageW: 1344, imageH: 1792 }
function polygon(c, col, ...xy) {
  c.fillStyle = col
  c.beginPath()
  c.moveTo(xy[0], xy[1])
  for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1])
  c.fill()
}
function wash(c, x, y, r, inner, outer) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, inner)
  g.addColorStop(1, outer)
  circle(c, x, y, r, g)
}
function architecture(c, rnd) {
  const sky = gradient(c, 0, 0, 0, 900, [
    [0, '#477589'],
    [0.82, '#b6cdd0'],
    [1, '#e8d9bd'],
  ])
  rect(c, 0, 0, N, N, 0, sky)
  circle(c, 403, 229, 78, '#fff9e5')
  polygon(c, '#d68156', 0, 220, 310, 363, 310, N, 0, N)
  polygon(c, '#814237', 310, 363, 485, 279, 485, 1090, 310, N)
  polygon(c, '#a65c41', 669, 169, 941, 286, 941, N, 669, N)
  polygon(
    c,
    gradient(c, 710, 250, 1180, 980, [
      [0, '#ffe3b5'],
      [1, '#eba272'],
    ]),
    669,
    169,
    N,
    27,
    N,
    N,
    669,
    N
  )
  polygon(c, '#f4d5a5', 0, 765, 669, 569, 669, N, 0, N)
  polygon(c, '#804334', 669, 557, 1280, 857, N, N, 669, N)
  c.save()
  c.translate(952, 599)
  c.transform(1, -0.2, 0, 1, 0, 0)
  c.beginPath()
  c.arc(0, 0, 165, Math.PI, TAU)
  c.lineTo(165, 474)
  c.lineTo(-165, 474)
  c.fillStyle = '#462b29'
  c.fill()
  c.clip()
  rect(c, 88, -170, 113, 724, 0, '#a16446')
  c.beginPath()
  c.arc(84, 75, 166, Math.PI, TAU)
  c.lineTo(250, 560)
  c.lineTo(-82, 560)
  c.fillStyle = '#79503f'
  c.fill()
  rect(c, -99, 150, 200, 570, 0, '#50352e')
  c.restore()
  for (let i = 0; i < 13; i++) {
    const y = 799 + i * 39,
      x = 712 - i * 65
    polygon(c, '#fff0c9', x, y, x + 517, y - 57, x + 568, y - 31, x + 27, y + 31)
    polygon(c, '#be6d49', x + 27, y + 31, x + 568, y - 31, x + 568, y + 11, x + 27, y + 72)
    polygon(c, '#71362a', x, y, x + 27, y + 31, x + 27, y + 72, x, y + 43)
  }
  polygon(c, '#dd835a', 0, 699, 239, 789, 239, 1280, 0, 1280)
  polygon(c, '#a9533d', 239, 789, 456, 708, 456, N, 239, N)
  polygon(c, '#f4bf8f', 0, 676, 220, 608, 456, 708, 239, 789)
  polygon(c, '#8d432ecc', 0, 968, 744, N, 0, N)
  for (let i = 0; i < 68000; i++) {
    const x = rnd() * N,
      y = rnd() * N
    if (y > 650 || x > 716) rect(c, x, y, rnd() * 2.5, rnd() * 1.8, 0, rnd() > 0.5 ? '#642d161a' : '#fffed823')
  }
}
function horizon(c, rnd) {
  const sky = gradient(c, 0, 0, 0, 742, [
    [0, '#475f7b'],
    [0.39, '#a28390'],
    [0.73, '#ea9165'],
    [0.975, '#ffd486'],
    [1, '#fb9867'],
  ])
  rect(c, 0, 0, N, 752, 0, sky)
  for (let i = 0; i < 460; i++) {
    const x = rnd() * N,
      y = rnd() ** 0.6 * 611
    c.fillStyle = rnd() > 0.5 ? '#f997741c' : '#ffd78f19'
    c.beginPath()
    c.ellipse(x, y, rnd() * 225, rnd() * 4, -0.022, 0, TAU)
    c.fill()
  }
  wash(c, 815, 616, 418, '#ffe080bf', '#ff803100')
  circle(c, 815, 616, 102, '#fff5c6')
  rect(
    c,
    0,
    741,
    N,
    560,
    0,
    gradient(c, 0, 742, 0, N, [
      [0, '#947173'],
      [0.08, '#bc8272'],
      [0.56, '#406073'],
      [1, '#132933'],
    ])
  )
  for (let i = 0; i < 16000; i++) {
    const t = rnd(),
      y = 743 + t * 537,
      x = rnd() * N,
      bright = Math.exp(-Math.abs(x - 816) / (36 + t * 122))
    const len = 3 + rnd() * (19 + 76 * t)
    const col = bright > rnd() * 0.91 ? '#ffdf8e' : rnd() > 0.5 ? '#d2957b' : '#1e3b52'
    c.globalAlpha = (0.086 + rnd() * 0.52) * (bright + 0.45)
    line(c, x - len * 0.5, y, x + len * 0.5, y + 1.6 * t, col, 0.74 + t * rnd() * 4)
  }
  c.globalAlpha = 1
  for (let j = 0; j < 3; j++) {
    const pts = [0, 761]
    for (let i = 0; i < 587 - j * 109; i += 7)
      pts.push(i, 603 + j * 43 + Math.sin(i * 0.018) * 8 + Math.cos(i * 0.042) * 4 + i * 0.25 + rnd() * 2)
    polygon(c, ['#836065', '#5c4c56', '#353844'][j], ...pts, 608 - j * 112, 755)
  }
  for (let j = 0; j < 5; j++) {
    const x = 187 + rnd() * 416,
      y = 270 + rnd() * 245,
      s = 4 + rnd() * 10
    c.beginPath()
    c.moveTo(x - s, y - s * 0.35)
    c.quadraticCurveTo(x - s * 0.3, y - s * 0.42, x, y + 0.24 * s)
    c.quadraticCurveTo(x + s * 0.44, y - s * 0.5, x + s, y - 0.35 * s)
    c.lineWidth = 2
    c.strokeStyle = '#3e393c'
    c.stroke()
  }
}
function night(c, rnd) {
  rect(
    c,
    0,
    0,
    N,
    N,
    0,
    gradient(c, 0, 0, 420, N, [
      [0, '#152735'],
      [0.56, '#285062'],
      [1, '#0d1d23'],
    ])
  )
  for (let i = 0; i < 19; i++) {
    const x = rnd() * N
    rect(c, x, 0, rnd() * 251, 310 + rnd() * 698, 0, '#06121cc4')
  }
  wash(c, 931, 623, 605, '#25a7cda8', '#0e6b8200')
  wash(c, 122, 614, 566, '#e8571d9f', '#b32d0400')
  c.globalCompositeOperation = 'screen'
  const colors = ['#f88d35', '#fb430c', '#ffd6a1', '#32cbd6', '#398eb5']
  for (let i = 0; i < 107; i++) {
    const x = N * rnd(),
      y = rnd() ** 0.61 * 856
    const col = colors[Math.floor(x < 640 ? rnd() * 3 : 2 + rnd() * 3)]
    const size = 8 + 98 * rnd() ** 2
    wash(c, x, y, size * 1.57, col + 'ad', col + '00')
    circle(c, x, y, size, col + '64')
    c.strokeStyle = col + '63'
    c.lineWidth = 2
    c.stroke()
    if (y > 517) {
      for (let j = 0; j < 19; j++) {
        const u = x + (rnd() - 0.5) * size,
          v = y + 86 + rnd() * 540
        line(c, u, v, u + 3, v + 86 * rnd(), col + '25', rnd() * 16)
      }
    }
  }
  c.globalCompositeOperation = 'source-over'
  c.filter = 'blur(7px)'
  c.drawImage(c.canvas, 0, 0)
  c.filter = 'none'
  for (let i = 0; i < 2300; i++) {
    const x = rnd() * N,
      y = rnd() * N,
      r = 1 + rnd() ** 5 * 12
    c.save()
    c.translate(x, y)
    c.scale(0.82, 1 + rnd() * 0.34)
    if (rnd() < 0.059) line(c, 0, 0, 5, -112 * rnd(), '#b3edff35', 1.2)
    circle(
      c,
      0,
      0,
      r,
      gradient(c, 0, -r, 0, r, [
        [0, '#061215d3'],
        [0.8, '#578d9924'],
        [1, '#fcf5e8ba'],
      ])
    )
    circle(c, -0.19 * r, -0.53 * r, 0.132 * r, '#fffce6b5')
    c.restore()
  }
}
function botanical(c, rnd) {
  rect(
    c,
    0,
    0,
    N,
    N,
    0,
    gradient(c, 0, 0, N, 1000, [
      [0, '#f2ddb2'],
      [1, '#c6b793'],
    ])
  )
  c.filter = 'blur(17px)'
  polygon(c, '#84786199', 0, 554, 1114, 0, 1266, 0, 0, 721)
  polygon(c, '#63645280', 0, 0, 90, 0, 539, 1042, 375, 1031)
  polygon(c, '#79725fab', 0, 0, 828, 0, 0, 366)
  c.filter = 'none'
  rect(
    c,
    0,
    968,
    N,
    330,
    0,
    gradient(c, 0, 968, 0, N, [
      [0, '#bb8c5b'],
      [1, '#79482d'],
    ])
  )
  for (let i = 0; i < 900; i++) {
    const x = rnd() * N,
      y = 969 + rnd() * 314
    line(c, x, y, x + 420 * rnd(), y, '#432a1a28', rnd() * 2)
  }
  function plant(shade) {
    for (let i = 0; i < 11; i++) {
      const x = shade[i][0],
        y = shade[i][1],
        ax = 665,
        ay = 894
      const tilt = Math.atan2(y - ay, x - ax) + Math.PI / 2
      const size = shade[i][2]
      const bX = x - Math.sin(tilt) * size * 0.44,
        bY = y + Math.cos(tilt) * size * 0.44
      c.beginPath()
      c.moveTo(ax, ay)
      c.quadraticCurveTo(ax + Math.sin(tilt) * 64, 610, bX, bY)
      c.strokeStyle = '#485133'
      c.lineWidth = 7
      c.stroke()
      c.save()
      c.translate(x, y)
      c.rotate(tilt)
      const g = gradient(c, -size * 0.3, -size * 0.4, size * 0.3, 0, [
        [0, '#7c9533'],
        [0.51, '#476431'],
        [0.525, '#29492c'],
        [1, '#172f24'],
      ])
      c.beginPath()
      c.moveTo(0, -size * 0.56)
      c.bezierCurveTo(size * 0.44, -size * 0.29, size * 0.36, size * 0.25, 0, 0.49 * size)
      c.bezierCurveTo(-size * 0.45, size * 0.28, -size * 0.39, -size * 0.31, 0, -size * 0.56)
      c.fillStyle = g
      c.fill()
      line(c, 0, -size * 0.43, 0, size * 0.49, '#cbd58e88', 2)
      for (let j = -4; j <= 4; j++)
        for (const sign of [-1, 1])
          line(
            c,
            0,
            j * size * 0.078,
            sign * size * (0.263 - j * j * 0.006),
            (j - 1.75) * size * 0.078,
            '#b3c7723d',
            1.3
          )
      c.restore()
    }
  }
  const leaves = [
    [395, 308, 270],
    [818, 213, 281],
    [954, 328, 238],
    [290, 591, 336],
    [529, 434, 284],
    [696, 336, 208],
    [818, 479, 252],
    [1031, 638, 274],
    [529, 636, 272],
    [697, 547, 212],
    [795, 686, 257],
  ]
  c.save()
  c.translate(372, -94)
  c.globalAlpha = 0.36
  c.filter = 'blur(14px)'
  plant(leaves)
  c.restore()
  c.filter = 'blur(17px)'
  rect(c, 521, 1048, 780, 87, 50, '#281613aa')
  c.filter = 'none'
  const clay = gradient(c, 475, 0, 833, 0, [
    [0, '#c8764f'],
    [0.26, '#f89b67'],
    [0.6, '#bb5532'],
    [1, '#622f20'],
  ])
  polygon(c, clay, 451, 826, 887, 826, 828, 1100, 513, 1100)
  rect(c, 439, 785, 456, 78, 12, clay)
  c.fillStyle = '#4a2b21'
  c.beginPath()
  c.ellipse(667, 793, 221, 26, 0, 0, TAU)
  c.fill()
  plant(leaves)
  rect(c, 439, 801, 456, 59, 10, clay)
  line(c, 468, 862, 876, 862, '#8c3926a4', 9)
}
export function presets() {
  return [architecture, horizon, night, botanical].map((fn, i) => {
    const c = canvas(N)
    fn(c, random(i + 575))
    grain(c, 16, i + 4)
    return c.canvas
  })
}
export function crop(source, resolution = 3840) {
  const w = source.videoWidth || source.width,
    h = source.videoHeight || source.height
  if (!w || !h) throw new Error('画面尚未就绪')
  // Keep both axes of an uploaded original available for panning.
  const ratio = Math.min(1, resolution / Math.max(w, h))
  const c = canvas(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)))
  c.drawImage(source, 0, 0, c.canvas.width, c.canvas.height)
  return c.canvas
}
export function grade(src, ev, seed) {
  const { imageW: w, imageH: h } = paper
  const c = canvas(w, h),
    rnd = random(seed)
  c.drawImage(src, 0, 0, w, h)
  const image = c.getImageData(0, 0, w, h),
    data = image.data
  const exposure = 2 ** (ev * 0.78)
  for (let i = 0; i < data.length; i += 4) {
    const v = (((i / 4) % w) / w - 0.5) ** 2 + (Math.floor(i / 4 / w) / h - 0.5) ** 2
    const factor = (1 - v * v * 0.57) * exposure
    const n = (rnd() + rnd() - 1) * 12
    const l = (data[i] * 0.29 + data[i + 1] * 0.59 + data[i + 2] * 0.12) / 255
    for (let j = 0; j < 3; j++) {
      let x = ((data[i + j] / 255) * 0.91 + 0.09 * l) * factor
      if (x > 0.72) x = 0.72 + 0.28 * (1 - Math.exp((0.72 - x) / 0.28))
      const black = j === 0 ? 12 : j === 1 ? 24 : 26
      const white = j === 0 ? 270 + ev * 8 : j === 1 ? 256 : 232 - ev * 11
      data[i + j] = black + x * (white - black) + n
    }
  }
  c.putImageData(image, 0, 0)
  return c
}
export function chemistry() {
  const c = canvas(512),
    img = c.createImageData(512, 512),
    d = img.data
  const f = noise(6, 256),
    s = noise(19, 131),
    h = noise(80, 48),
    rnd = random(73)
  for (let i = 0; i < d.length; i += 4) {
    const x = ((i / 4) % 512) / 512,
      y = Math.floor(i / 2048) / 512
    const dist = 1 - (Math.abs(x - 0.5) ** 5 + Math.abs(y - 0.5) ** 5) ** 0.2 * 2
    d[i] =
      d[i + 1] =
      d[i + 2] =
        255 * clamp(0.43 * dist + f(x, y) * 0.33 + s(x, y) * 0.15 + h(x, y) * 0.065 + rnd() * 0.025)
    d[i + 3] = 255
  }
  c.putImageData(img, 0, 0)
  return c
}
export function stamp(date, ev, id) {
  const ymd = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('.')
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map((v) => pad(v)).join(':')
  return { ymd, time, ev: 'EV ' + signed(ev), batch: 'AD–' + pad(id, 4) }
}
export function paperFace(meta, back = false, image = null, scale = 1) {
  const { width, height, border, imageW, imageH } = paper
  const c = canvas(width * scale, height * scale)
  c.scale(scale, scale)
  rect(c, 0, 0, width, height, 13, back ? '#232522' : '#f4f0e7')
  if (back) {
    rect(c, 54, 58, 1428, 1864, 8, '#1a1c1c')
    rect(c, 66, 72, 1404, 1840, 6, '#2d302e')
    for (let i = 0; i < 6; i++) rect(c, 133 + i * 232, 112, 112, 11, 3, '#171a18')
    label(c, 'F O R M A    /    I N S T A N T    7 0', 768, 985, 44, '#b7ac92', 500, mono)
    label(c, meta.batch + '   •   ' + meta.ev, 768, 1081, 42, '#aa9479', 600, mono)
    label(c, meta.ymd + '    ' + meta.time, 768, 2064, 60, '#e2cdab', 500, mono)
    label(c, 'ANALOG DESK    —    TYPE 01', 768, 2185, 35, '#a89d88', 500, mono)
  } else {
    rect(c, 94, 94, imageW + 4, imageH + 4, 4, '#d7d3c6')
    label(c, meta.ymd + '  ' + meta.time, 102, 2097, 45, '#54524f', 500, mono, 'left')
    label(c, meta.ev, 1433, 2097, 45, '#54524f', 500, mono, 'right')
  }
  grain(c, 9)
  if (image) c.drawImage(image, border, border, imageW, imageH)
  return c
}

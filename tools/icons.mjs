import { browser } from '../qa/browser.mjs'
import { writeFile } from 'node:fs/promises'

// Draw a miniature of the desk's ivory camera directly to a supersampled canvas.
function render({ size, mask }) {
  const el = document.createElement('canvas')
  el.width = el.height = 1536
  const c = el.getContext('2d', { alpha: false })
  c.scale(3, 3)
  function gradient(top, bottom, a, b) {
    const g = c.createLinearGradient(0, top, 0, bottom)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    return g
  }
  function plate(x, y, w, h, r, paint) {
    c.fillStyle = paint
    c.beginPath()
    c.roundRect(x, y, w, h, r)
    c.fill()
  }
  function circle(x, y, r, paint) {
    c.fillStyle = paint
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  plate(0, 0, 512, 512, 0, gradient(0, 512, '#eae6df', '#d1c9b9'))
  if (mask) {
    c.translate(256, 256)
    c.scale(0.89, 0.89)
    c.translate(-256, -256)
  }
  c.save()
  c.shadowBlur = 82
  c.shadowColor = '#38291962'
  c.shadowOffsetY = 43
  plate(81, 114, 350, 290, 48, '#635f55')
  c.restore()
  plate(81, 108, 350, 292, 48, gradient(110, 400, '#fffffb', '#c9c4b5'))
  plate(84, 111, 344, 280, 45, gradient(110, 400, '#fbf9ef', '#ede8dc'))
  plate(111, 134, 57, 43, 12, '#282b29')
  plate(120, 141, 39, 27, 7, gradient(142, 163, '#5a6b74', '#172129'))
  plate(190, 135, 150, 39, 9, '#afafa3')
  plate(193, 138, 144, 33, 7, '#fcfaee')
  for (let x = 198; x < 332; x += 7) plate(x, 142, 2.6, 25, 1, '#d0cbbc')
  circle(383, 155, 18, '#363a38')
  circle(383, 155, 10, '#1e2528')
  plate(83, 194, 346, 144, 18, gradient(194, 338, '#383833', '#242623'))
  plate(104, 355, 304, 20, 10, '#32322e')
  plate(110, 362, 292, 9, 5, '#191b19')
  ;['#ba4736', '#d49349', '#6c907b', '#4c6c84'].forEach((p, i) => plate(228 + 14 * i, 312, 14, 43, 0, p))
  circle(137, 263, 31, '#171919')
  circle(137, 263, 25, '#bf4934')
  circle(137, 259, 21, gradient(241, 280, '#e67756', '#c74632'))
  circle(375, 267, 27, '#181b19')
  circle(375, 267, 20, '#ebe8db')
  c.fillStyle = '#44453f'
  c.beginPath()
  c.arc(375, 267, 20, 0, Math.PI)
  c.fill()
  circle(256, 265, 89, '#1c1e1c')
  circle(256, 262, 84, gradient(177, 358, '#f5f1e7', '#858579'))
  circle(256, 262, 73, '#252622')
  circle(256, 262, 60, '#0f1315')
  circle(256, 262, 51, '#414546')
  circle(256, 262, 46, gradient(223, 301, '#21282a', '#384953'))
  circle(256, 262, 31, '#101619')
  circle(240, 245, 12, '#afc0c4')
  circle(265, 274, 5, '#6a8088')
  const out = document.createElement('canvas')
  out.width = out.height = size
  const d = out.getContext('2d', { alpha: false })
  d.imageSmoothingQuality = 'high'
  d.drawImage(el, 0, 0, size, size)
  return out.toDataURL('image/png').split(',')[1]
}
const b = await browser()
try {
  const p = await b.newPage()
  for (const [name, size, mask] of [
    ['icon-192', 192, false],
    ['icon-512', 512, false],
    ['icon-maskable-512', 512, true],
    ['apple-touch-icon', 180, false],
  ]) {
    const data = await p.evaluate(render, { size, mask })
    await writeFile('public/' + name + '.png', Buffer.from(data, 'base64'))
  }
} finally {
  await b.close()
}

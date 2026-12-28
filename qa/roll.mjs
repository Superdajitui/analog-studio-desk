import { browser } from './browser.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { crc32 } from 'node:zlib'
import { preview } from 'vite'
import { point } from './camera.mjs'
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
const b = await browser(),
  issues = []
let p
const until = (f) => p.waitForFunction(f, undefined, { timeout: 14000 })
const key = (k) => p.keyboard.press(k)
const click = (id) => p.locator('[data-roll="' + id + '"]').click()
const shot = (id) => p.screenshot({ path: 'qa/out/roll-' + id + '.png' })
const wait = (n) => p.waitForTimeout(n)
const card = (i) => p.locator('.roll-card').nth(i).click()
function png(data) {
  assert.equal(data.toString('ascii', 1, 4), 'PNG')
  assert.equal(data.readUInt32BE(16), 1536)
  assert.equal(data.readUInt32BE(20), 2304)
}
async function download(button, ids) {
  const next = p.waitForEvent('download', { timeout: 20000 })
  await click(button)
  const file = await next
  const zip = ids.length > 1
  assert.ok(file.suggestedFilename().endsWith(zip ? '-' + ids.length + 'pics.zip' : '.png'))
  const path = 'qa/out/roll-' + ids.join('') + (zip ? '.zip' : '.png')
  await file.saveAs(path)
  const data = readFileSync(path)
  if (!zip) {
    png(data)
    return
  }
  const end = data.length - 22
  assert.equal(data.readUInt32LE(end), 0x06054b50)
  assert.equal(data.readUInt16LE(end + 10), ids.length)
  const dir = data.readUInt32LE(end + 16)
  let pos = dir
  for (const id of ids) {
    assert.equal(data.readUInt32LE(pos), 0x02014b50)
    const local = data.readUInt32LE(pos + 42)
    assert.equal(data.readUInt32LE(local), 0x04034b50)
    assert.equal(data.readUInt16LE(local + 8), 0)
    const n = data.readUInt16LE(pos + 28),
      len = data.readUInt32LE(pos + 20)
    const title = data.toString('utf8', pos + 46, pos + 46 + n)
    assert.ok(title.endsWith('-0' + id + '.png'), title)
    const start = local + 30 + n
    const image = data.subarray(start, start + len)
    png(image)
    assert.equal(crc32(image), data.readUInt32LE(pos + 16))
    assert.equal(crc32(image), data.readUInt32LE(local + 14))
    pos += 46 + n
  }
  assert.equal(pos, end)
  console.log('PASS real ZIP download, central + local records, CRC32, PNG size, print IDs', ids)
}
async function launch(mobile = false) {
  p = await b.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 850 },
    acceptDownloads: true,
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  })
  p.setDefaultTimeout(10500)
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) issues.push(m.text())
  })
  if (mobile)
    await p.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true })
      Object.defineProperty(navigator, 'canShare', {
        value: ({ files }) => files.every((f) => f.type === 'image/png'),
      })
      Object.defineProperty(navigator, 'share', {
        value: ({ files }) => {
          window.shared = files.map((f) => [f.name, f.size, navigator.userActivation.isActive])
          return Promise.reject(new DOMException('Cancelled', 'AbortError'))
        },
      })
    })
  await p.goto(url)
  await until(() => !!window.desk && !document.querySelector('#splash'))
  await p.evaluate(() => {
    window.urls = new Set()
    const create = URL.createObjectURL.bind(URL),
      revoke = URL.revokeObjectURL.bind(URL)
    URL.createObjectURL = (blob) => {
      const u = create(blob)
      window.urls.add(u)
      return u
    }
    URL.revokeObjectURL = (u) => {
      window.urls.delete(u)
      revoke(u)
    }
  })
}
async function pathCheck() {
  const result = await p.evaluate(() => {
    const { world: w, finder } = window.desk,
      { camera, cam } = w
    const start = camera.position.clone(),
      target = w.orbit.target.clone()
    const pos = () => cam.root.worldToLocal(camera.position.clone())
    finder.enter()
    const samples = [pos()]
    for (let i = 1; i <= 88; i++) {
      finder.update(0.01, performance.now())
      samples.push(pos())
    }
    const end = pos()
    const eye = cam.root.worldToLocal(cam.eyepiece.getWorldPosition(end.clone()))
    const front = cam.root.worldToLocal(cam.finder.getWorldPosition(end.clone()))
    const dot = camera
      .getWorldDirection(end.clone())
      .dot(front.clone().set(0, 0, 1).applyQuaternion(cam.root.quaternion))
    const crossed = samples.some((v) => Math.abs(v.x) < 0.952 && Math.abs(v.z) < 1.05 && v.y < 2.02)
    finder.exit()
    let retrace = 0
    for (let i = 86; i >= 0; i--) {
      finder.update(0.84 / 87, performance.now())
      retrace = Math.max(retrace, samples[i].distanceTo(pos()))
    }
    finder.update(0.001, performance.now())
    return {
      delta: end.clone().sub(eye).toArray(),
      dot,
      crossed,
      retrace,
      eye: eye.toArray(),
      front: front.toArray(),
      left: Math.min(...samples.map((v) => v.x)),
      recovery: camera.position.distanceTo(start) + w.orbit.target.distanceTo(target),
    }
  })
  assert.ok(!result.crossed && result.left < -1.5 && result.dot > 0.9999999)
  assert.ok(result.recovery < 1e-6 && result.retrace < 1e-5, JSON.stringify(result))
  assert.ok(Math.abs(result.delta[2] + 0.74) < 1e-6)
  for (let i = 0; i < 2; i++)
    assert.ok(Math.abs(result.eye[i] - result.front[i]) < 1e-5 && Math.abs(result.delta[i]) < 1e-6)
  console.log('PASS 87 rear arc steps plus reverse, clearance and pose', result)
}
async function composition() {
  await key('v')
  await until(() => window.desk.finder.ready)
  await p.click('[data-v=lens0]')
  await wait(720)
  for (const [w, h] of [
    [1600, 900],
    [900, 1600],
  ]) {
    await p.evaluate(
      ([w, h]) => {
        const src = document.createElement('canvas')
        src.width = w
        src.height = h
        const c = src.getContext('2d')
        c.fillStyle = '#16233b'
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#ed6350'
        const size = Math.min(w, h * 0.75) / 1.055
        for (const fx of [-0.35, 0.35])
          for (const fy of [-0.4, 0.4]) {
            c.beginPath()
            c.arc(w * 0.5 + fx * size, h * 0.5 + (fy * size * 4) / 3, 0.04 * size, 0, 2 * Math.PI)
            c.fill()
          }
        window.desk.source.select(-1, src)
      },
      [w, h]
    )
    await wait(200)
    const ok = await p.evaluate(() => {
      const image = document.querySelector('#vf-image'),
        g = image.getBoundingClientRect()
      const check = (c) => {
        if (c.width / c.height !== 0.75) return false
        const probe = c.cloneNode(false)
        const ctx = probe.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(c, 0, 0)
        const buf = ctx.getImageData(0, 0, c.width, c.height).data
        const red = (x, y) => buf[4 * (Math.round(x * c.width) + c.width * Math.round(y * c.height))] > 170
        return [0.15, 0.85].every((x) =>
          [0.1, 0.9].every((y) => red(x, y) && !red(x + 0.05, y) && !red(x, y + 0.05))
        )
      }
      return Math.abs(g.width / g.height - 0.75) < 0.001 && check(image) && check(window.desk.source.frame())
    })
    assert.ok(ok, '3:4 markers ' + w + 'x' + h)
  }
  await key('s')
  await until(() => window.desk.prints.items[0]?.done)
  const geo = await p.evaluate(() => {
    const p = window.desk.prints.items[0]
    const g = p.root.children[2].geometry
    g.computeBoundingBox()
    return [
      g.boundingBox.max.x / g.boundingBox.max.y,
      (g.boundingBox.max.x * 2) / (g.boundingBox.max.y - g.boundingBox.min.y),
      p.image.canvas.width / p.image.canvas.height,
    ]
  })
  assert.ok(Math.abs(geo[1] - 0.75) < 0.0001 && geo[2] === 0.75)
  console.log('PASS 16:9 and 9:16 sources, circular registration marks, finder and physical coating')
}
async function expose(n) {
  await p.evaluate((n) => window.desk.dispatch('frame' + n), n)
  await key('s')
  await until(() => window.desk.prints.busy)
  await p.evaluate(() => window.desk.prints.update(2.3))
}
async function pack() {
  await expose(1)
  await expose(3)
  await key('4')
  await until(() => window.desk.roll.visible && !window.desk.world.moving)
  assert.equal(await p.locator('.roll-card').count(), 3)
  assert.equal(await p.textContent('#pack-count'), '本卷 3 张')
  assert.equal(await p.textContent('#remain'), 'FILM 07/10')
  await click('multi')
  await click('all')
  assert.equal(await p.textContent('.roll-options output'), '已选 3 张')
  await click('all')
  await p.evaluate(() => {
    window.desk.prints.items.forEach((p, i) => {
      p.progress.value = i ? 0.1 : 1
    })
  })
  await click('ready')
  assert.equal(await p.textContent('.roll-options output'), '已选 1 张')
  await p.evaluate(() => window.desk.prints.update(8))
  await download('save', [1])
  await until(() => !document.querySelector('[data-roll=save]').disabled)
  const markers = await p.evaluate(async (encoded) => {
    const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + encoded)).blob())
    const el = document.createElement('canvas')
    el.width = 1344
    el.height = 1792
    const c = el.getContext('2d')
    c.drawImage(img, -96, -96)
    const d = c.getImageData(0, 0, 1344, 1792).data
    const red = (x, y) => d[4 * (Math.round(x * 1344) + 1344 * Math.round(y * 1792))] > 160
    img.close()
    return [0.15, 0.85].every((x) =>
      [0.1, 0.9].every((y) => red(x, y) && !red(x + 0.05, y) && !red(x, y + 0.05))
    )
  }, readFileSync('qa/out/roll-1.png').toString('base64'))
  assert.ok(markers, 'PNG marker alignment')
  await card(2)
  await wait(390)
  await shot('selected')
  await key('r')
  await p.waitForSelector('#reload-dialog[open]')
  await wait(380)
  await shot('confirm')
  await click('cancel')
  await until(() => !window.desk.roll.confirming)
  assert.equal(await p.textContent('.roll-options output'), '已选 2 张')
  assert.ok(await p.evaluate(() => window.desk.state.step === 'idle' && window.desk.prints.items.length === 3))
  await download('save', [1, 3])
  await until(() => !document.querySelector('[data-roll=save]').disabled)
  await click('all')
  await download('save', [1, 2, 3])
  await until(() => !document.querySelector('[data-roll=save]').disabled)
  await card(1)
  await key('2')
  await until(() => !window.desk.world.moving)
  await p.mouse.click(...(await point(p, 'latch')))
  await p.waitForSelector('#reload-dialog[open]')
  await key('Escape')
  await until(() => !window.desk.roll.confirming)
  await p.click('nav [data-do=reload]')
  await p.waitForSelector('#reload-dialog[open]')
  assert.match(await p.textContent('#reload-scope'), /已选 2 张/)
  await p.evaluate(() => {
    const d = window.desk
    window.printMaps = d.prints.items.flatMap((p) => p.root.children.map((o) => o.material.map))
    window.mapsUploaded = window.printMaps.filter((t) => d.world.renderer.properties.has(t)).length
    window.freed = [0, 0, 0]
    for (const p of d.prints.items) {
      for (const o of [p.shadow, ...p.root.children]) {
        o.geometry.addEventListener('dispose', () => window.freed[0]++)
        o.material.addEventListener('dispose', () => window.freed[1]++)
        if (o !== p.shadow) o.material.map.addEventListener('dispose', () => window.freed[2]++)
      }
    }
  })
  await download('keep', [1, 3])
  for (const phase of ['pull', 'insert', 'close', 'slide']) {
    await p.waitForFunction((step) => window.desk.state.step === step, phase)
    assert.equal(await p.evaluate(() => window.desk.prints.items.length), phase === 'slide' ? 0 : 3)
    if (phase === 'close')
      await p.evaluate(() => {
        window.before = window.desk.world.renderer.info.memory.textures
      })
    await key('r')
  }
  await until(() => window.desk.state.step === 'idle')
  const disposal = await p.evaluate(() => ({
    uploads: window.mapsUploaded,
    alive: window.printMaps.filter((t) => window.desk.world.renderer.properties.has(t)).length,
    urls: window.urls.size,
    freed: window.freed,
    count: window.desk.prints.items.length,
    orphans: window.desk.world.scene.children.filter((o) => o.name.startsWith('PRINT_')).length,
    before: window.before,
    after: window.desk.world.renderer.info.memory.textures,
  }))
  assert.deepEqual(disposal.freed, [12, 12, 9])
  assert.equal(disposal.urls + disposal.count + disposal.orphans, 0)
  assert.equal(disposal.uploads, 9)
  assert.equal(disposal.alive, 0)
  assert.equal(disposal.before - disposal.after, 9, JSON.stringify(disposal))
  await key('4')
  await until(() => !!window.desk.roll.visible)
  assert.equal(await p.locator('.roll-card').count(), 0)
  assert.equal(await p.textContent('#remain'), 'FILM 10/10')
  assert.equal(await p.textContent('#pack-count'), '本卷 0 张')
  console.log('PASS 3 reload entries, cancellation, save and reload, resource disposal', disposal)
}
async function phone() {
  await p.evaluate(() => {
    for (const [k, v] of [
      ['t', 45],
      ['b', 31],
      ['l', 0],
      ['r', 0],
    ])
      document.documentElement.style.setProperty('--safe-' + k, v + 'px')
  })
  assert.ok(await p.evaluate(() => document.documentElement.classList.contains('is-standalone')))
  await p.tap('nav [data-do=finder]')
  await until(() => window.desk.finder.ready)
  await shot('phone-finder')
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [667, 375],
    [768, 1024],
    [1366, 850],
  ]) {
    await p.setViewportSize({ width, height })
    await p.evaluate((isWide) => {
      for (const [k, v] of [
        ['t', isWide ? 0 : 45],
        ['b', isWide ? 20 : 31],
        ['l', isWide ? 44 : 0],
        ['r', isWide ? 44 : 0],
      ])
        document.documentElement.style.setProperty('--safe-' + k, v + 'px')
    }, width > height)
    await wait(160)
    const boxes = await p.evaluate(() =>
      ['#vf-glass', '.vf-head', '.vf-controls', '[data-v=take]'].map((s) => {
        const r = document.querySelector(s).getBoundingClientRect()
        return [r.left, r.top, r.width, r.height, r.right, r.bottom]
      })
    )
    assert.ok(Math.abs(boxes[0][2] / boxes[0][3] - 0.75) < 0.001 && boxes[0][2] > 110, JSON.stringify(boxes))
    for (const [x, y, , , r, bt] of boxes)
      assert.ok(
        x >= (width > height ? 44 : 0) &&
          y >= (width > height ? 0 : 45) &&
          r <= width - (width > height ? 44 : 0) &&
          bt <= height - (width > height ? 20 : 31),
        JSON.stringify(boxes)
      )
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.evaluate(() => {
    for (const [k, v] of [
      ['t', 45],
      ['b', 31],
      ['l', 0],
      ['r', 0],
    ])
      document.documentElement.style.setProperty('--safe-' + k, v + 'px')
  })
  await p.tap('[data-v=take]')
  await until(() => window.desk.prints.items[0]?.done)
  await expose(1)
  await expose(2)
  await p.tap('[data-do=view3]')
  await until(() => !document.querySelector('[data-roll=share]').hidden)
  await p.tap('[data-roll=share]')
  await until(() => !!window.shared)
  assert.ok(
    await p.evaluate(
      () => window.shared.length === 3 && window.shared.every(([, size, active]) => size > 50000 && active)
    )
  )
  await click('multi')
  await card(0)
  await card(2)
  await wait(350)
  await shot('phone-sheet')
  await click('reload')
  await wait(200)
  await shot('phone-confirm')
  await click('cancel')
  await until(() => !window.desk.roll.confirming)
  for (const [id, c] of ['#EAE6DF', '#151514', '#2A2320'].entries()) {
    await p.evaluate((id) => window.desk.dispatch('theme' + id), id)
    await p.waitForFunction((c) => document.querySelector('meta[name=theme-color]').content === c, c)
    assert.ok(
      await p.evaluate((c) => {
        const div = document.createElement('div')
        div.style.color = c
        return div.style.color === document.documentElement.style.backgroundColor
      }, c)
    )
  }
  console.log(
    'PASS mobile sharing with activation and cancellation, reduced motion, simulated standalone, safe areas and theme-color'
  )
}
try {
  await launch()
  await key('p')
  await until(() => window.desk.state.power === 'ON')
  await pathCheck()
  await composition()
  await pack()
  await p.close()
  await launch(true)
  await phone()
  assert.deepEqual(issues, [])
  console.log('PASS no browser warnings or errors')
} catch (e) {
  console.log(issues)
  await shot('error').catch(() => {})
  throw e
} finally {
  await b.close()
  server.httpServer.close()
}

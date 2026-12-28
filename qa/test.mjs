import { shadowSweep } from './shadows.mjs'
import { cameraChecks, mobileLoad } from './camera.mjs'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { browser } from './browser.mjs'
import { fixtures } from './media.mjs'
import { Spring } from '../src/config.js'

const report = { checks: [], errors: [], warnings: [], external: [], metrics: {} }
const log = (msg, data) => {
  console.log('PASS', msg, data || '')
  report.checks.push(msg)
  if (data) report.metrics[msg] = data
}
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
const b = await browser()
const watch = (page) => {
  page.on('pageerror', (e) => {
    console.error(e)
    report.errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text())
      report.errors.push(m.text())
    }
    if (m.type() === 'warning') report.warnings.push(m.text())
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(new URL(url).origin)) report.external.push(r.url())
  })
}
const page = await b.newPage({ viewport: { width: 1366, height: 820 }, acceptDownloads: true, permissions: [] })
watch(page)
const shot = async (name) => page.screenshot({ path: 'qa/out/test-' + name + '.png' })
const wait = (ms) => page.waitForTimeout(ms)
const state = () => page.evaluate(() => window.desk.state)
const key = (code) => page.keyboard.press(code)
const button = async (id) =>
  page
    .locator('button[data-do="' + id + '"]:visible')
    .first()
    .click({ timeout: 4000 })
const until = (f, timeout = 8000) => page.waitForFunction(f, undefined, { timeout })
async function part(name) {
  return page.evaluate((name) => {
    const { world, prints, input } = window.desk
    const deck = world.deck,
      cam = world.cam
    const obj =
      {
        shutter: cam.cap,
        ev: cam.dial,
        volume: deck.knob,
        tape: deck.carrier,
        print: prints.items.at(-1)?.root,
        camera: cam.root.getObjectByName('CAM_Lens'),
      }[name] || deck.row.find((k) => k.id === name)?.stem
    const v = obj.position.clone().set(0, 0, 0)
    if (deck.row.some((k) => k.stem === obj)) v.y = 0.047
    if (name === 'volume') v.z = 0.145
    if (name === 'ev' || name === 'tape') v.z = 0.084
    if (name === 'camera') v.z = 0.258
    obj.localToWorld(v).project(world.camera)
    const x = ((v.x + 1) * innerWidth) / 2,
      y = ((1 - v.y) * innerHeight) / 2
    return { x, y, actual: input.cast(x, y)?.action, el: document.elementFromPoint(x, y)?.id }
  }, name)
}
async function hit(name) {
  const p = await part(name)
  assert.equal(p.actual, name, 'incorrect 3D target ' + name + ': ' + JSON.stringify(p))
  assert.equal(p.el, 'desk', 'HUD in the way: ' + name + ' ' + JSON.stringify(p))
  await page.mouse.click(p.x, p.y)
  await wait(98)
}
async function drag(name, dx, dy) {
  const p = await part(name)
  assert.equal(p.actual, name)
  await page.mouse.move(p.x, p.y)
  await page.mouse.down()
  await page.mouse.move(p.x + dx, p.y + dy, { steps: 6 })
  await page.mouse.up()
}
async function loadDrop(name, base64, type) {
  await page.evaluate(
    ({ name, base64, type }) => {
      const d = new DataTransfer()
      d.items.add(new File([Uint8Array.from(atob(base64), (v) => v.charCodeAt(0))], name, { type }))
      for (const event of ['dragover', 'drop'])
        document
          .querySelector('#desk')
          .dispatchEvent(new DragEvent(event, { bubbles: true, cancelable: true, dataTransfer: d }))
    },
    { name, base64, type }
  )
}
async function measureAudio() {
  return page.evaluate(async () => {
    const { sound, world } = window.desk
    let rms = 0,
      min = 5,
      max = -5
    for (let i = 0; i < 14; i++) {
      await new Promise((r) => setTimeout(r, 55))
      rms = Math.max(rms, sound.rms())
      min = Math.min(min, world.deck.needle.rotation.z)
      max = Math.max(max, world.deck.needle.rotation.z)
    }
    return { rms, spread: max - min }
  })
}
try {
  const formats = fixtures()
  await page.goto(url)
  await until(() => !!window.desk, 30000)
  await shot('overview')
  const initial = await page.evaluate(() => {
    const { world: w } = window.desk
    const box = (o) => {
      const b = w.bounds(o)
      return { min: b.min.y, extent: b.max.clone().sub(b.min).toArray() }
    }
    return {
      cam: box(w.cam.root),
      deck: box(w.deck.root),
      loop: box(w.trim.loop),
      wire: box(w.trim.phones),
      fov: w.camera.fov,
      pos: w.camera.position.toArray(),
      target: w.orbit.target.toArray(),
      limits: [w.orbit.minDistance, w.orbit.maxDistance, w.orbit.minPolarAngle, w.orbit.maxPolarAngle],
    }
  })
  for (const x of ['cam', 'deck', 'loop', 'wire']) assert.ok(Math.abs(initial[x].min) < 1e-7)
  assert.equal(initial.fov, 34)
  assert.ok(initial.target.every((x, i) => Math.abs(x - [0, 0.72, 0.15][i]) < 1e-10))
  assert.deepEqual(initial.limits, [2.8, 12.5, 0.18, Math.PI / 2 - 0.06])
  assert.ok(initial.pos.every((x, i) => Math.abs(x - [0.1, 3.1, 7.6][i]) < 1e-5))
  log('grounding and product camera', initial)
  const idle = await page.evaluate(() => {
    const {
      state,
      world: { cam },
    } = window.desk
    return [
      state.power,
      cam.optics.mid.position.z,
      cam.optics.front.position.z,
      cam.power.knob.position.x,
      cam.power.led.emissiveIntensity,
    ]
  })
  assert.deepEqual(idle, ['OFF', 0, -0.098, -0.064, 0])
  await key('s')
  assert.equal((await state()).remaining, 10)
  assert.ok((await page.textContent('#notice')).includes('POWER OFF'))
  await key('p')
  await until(() => window.desk.state.power === 'ON')
  log('cold start retracted, LED off and shutter locked until power on')
  const sweep = await shadowSweep(page)
  assert.ok(Object.values(sweep).every((v) => v.p95 < 2.5 && v.p99 < 4))
  log('reprojected shadow stability', sweep)
  const simulate = (fps) => {
    const s = new Spring(0, 11, 0.58)
    s.goal = 1
    for (let i = 0; i < fps / 2; i++) s.step(1 / fps)
    return s.x
  }
  assert.ok(Math.abs(simulate(120) - simulate(30)) < 1e-10)
  log('framerate-independent spring')
  await drag('ev', 64, -24)
  assert.ok((await state()).ev > 0.85)
  await drag('ev', -78, 20)
  assert.ok(Math.abs((await state()).ev) < 0.3)
  await drag('volume', -36, 13)
  assert.ok((await state()).volume < 0.4)
  await drag('volume', 53, -12)
  assert.ok((await state()).volume > 0.6)
  assert.ok(!(await page.evaluate(() => window.desk.world.manual)))
  log('raycast EV and volume drags with orbit suppressed')
  await hit('play')
  await until(() => window.desk.state.time > 0.35)
  const levels = [await measureAudio()]
  assert.ok(levels[0].rms > 0.003 && levels[0].spread > 0.01)
  await hit('pause')
  const pause = await state()
  await wait(230)
  assert.equal(pause.mode, 'pause')
  assert.equal(pause.time, (await state()).time)
  await hit('ff')
  await wait(1070)
  const forward = await state()
  assert.ok(forward.time > pause.time + 10)
  const radii = await page.evaluate(() => window.desk.world.deck.media.windings.map((o) => o.scale.x * 0.18))
  assert.ok(Math.abs(radii[0] ** 2 + radii[1] ** 2 - (0.18 ** 2 + 0.098 ** 2)) < 1e-6)
  await hit('rew')
  await wait(290)
  assert.ok((await state()).time < forward.time)
  await hit('play')
  await wait(240)
  const keys = await page.evaluate(() => window.desk.world.deck.row.map((k) => k.spring.x))
  assert.ok(keys[0] > 0.99 && keys.slice(1).every((x) => Math.abs(x) < 0.01))
  await hit('stop')
  await wait(218)
  assert.equal((await state()).mode, 'stop')
  assert.ok(await page.evaluate(() => window.desk.world.deck.row.every((k) => Math.abs(k.spring.x) < 0.02)))
  log('3D key interlocks, time and winding area', radii)
  for (let i = 1; i <= 2; i++) {
    await hit('play')
    await hit('eject')
    await wait(850)
    assert.equal((await state()).mode, 'stop')
    assert.ok((await state()).open)
    assert.ok(await page.evaluate(() => Math.abs(window.desk.world.deck.hinge.rotation.x - Math.PI / 4) < 0.01))
    await hit('tape')
    assert.equal((await state()).tape, i)
    await key('e')
    assert.ok(!(await state()).open)
    await key('Space')
    await wait(410)
    levels.push(await measureAudio())
    await shot('tape' + (i + 1))
  }
  assert.ok(levels.every((m) => m.rms > 0.003 && m.spread > 0.01))
  await key('m')
  assert.ok((await state()).muted)
  await wait(220)
  assert.equal(await page.evaluate(() => window.desk.sound.rms()), 0)
  await button('mute')
  assert.ok(!(await state()).muted)
  await key('Space')
  assert.equal((await state()).mode, 'pause')
  await key('ArrowRight')
  assert.equal((await state()).mode, 'ff')
  await key('ArrowLeft')
  await key('x')
  assert.equal((await state()).mode, 'stop')
  log('three live scores and VU response, door motion, mute, shortcuts', levels)
  await button('source')
  await button('frame1')
  assert.equal((await state()).source, 1)
  await page.evaluate(() => {
    const { world, prints } = window.desk
    window.metrics = { flash: 0, peakEmission: 0, trough: 10, deckCollision: false }
    const light = world.scene.children.find((o) => o.isPointLight)
    function record() {
      const p = prints.items[0],
        m = window.metrics
      if (p) {
        const b = world.bounds(p.root)
        m.trough = Math.min(m.trough, b.min.y)
        m.flash = Math.max(m.flash, light.intensity)
        m.peakEmission = Math.max(m.peakEmission, world.cam.flash.emissiveIntensity)
        if (b.intersectsBox(world.bounds(world.deck.root))) m.deckCollision = true
        if (p.done) return
      }
      requestAnimationFrame(record)
    }
    requestAnimationFrame(record)
  })
  await hit('shutter')
  await until(() => window.desk.prints.items[0]?.done)
  assert.equal((await state()).remaining, 9)
  const metrics = await page.evaluate(() => window.metrics)
  assert.ok(metrics.flash > 50 && metrics.peakEmission > 10 && !metrics.deckCollision && metrics.trough > 0)
  log('flash pulse and print travel', metrics)
  await hit('print')
  await until(() => !!window.desk.prints.focus)
  await wait(740)
  const before = await page.evaluate(() => {
    const p = window.desk.prints.focus
    return p.progress.value - p.age / 7.32
  })
  const pt = await part('print')
  await page.mouse.move(pt.x, pt.y)
  await page.mouse.down()
  for (const dx of [64, -82, 75, -72, 83, -84]) await page.mouse.move(pt.x + dx, pt.y)
  await page.mouse.up()
  const boost = await page.evaluate(() => {
    const p = window.desk.prints.focus
    return p.progress.value - p.age / 7.32
  })
  assert.ok(boost > before + 0.04, 'shake did not accelerate')
  await until(() => window.desk.prints.focus.progress.value >= 1)
  await shot('inspect')
  // Follow the same patches on the emulsion as the card tilts into the inspection light.
  const samplePrint = () =>
    page.evaluate(() => {
      const { world: w, prints } = window.desk
      const card = prints.focus.root
      const frame = w.renderer.domElement
      w.render(card, prints.lift.x)
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      const samples = []
      for (const x of [-0.18, 0, 0.18])
        for (const y of [-0.18, 0.05, 0.24]) {
          const v = card.localToWorld(card.position.clone().set(x, y, 0.0007)).project(w.camera)
          c.drawImage(
            frame,
            ((1 + v.x) * frame.width) / 2 - 5,
            ((1 - v.y) * frame.height) / 2 - 5,
            10,
            10,
            0,
            0,
            10,
            10
          )
          const data = c.getImageData(0, 0, 10, 10).data
          let sum = 0
          for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2]
          samples.push(sum / 300)
        }
      return samples
    })
  const flat = await samplePrint()
  await page.mouse.move(pt.x, pt.y)
  await page.mouse.down()
  await page.mouse.move(pt.x - 26, pt.y - 45, { steps: 4 })
  await wait(610)
  const tilt = await samplePrint()
  assert.ok(await page.evaluate(() => window.desk.prints.rotateX.x < -0.32))
  await page.mouse.up()
  const change = flat.reduce((sum, value, i) => sum + Math.abs(tilt[i] - value), 0) / flat.length
  assert.ok(change < 5, JSON.stringify({ flat, tilt, change }))
  log('print stays readable under tilted inspection light', { change })
  await button('flip')
  await wait(920)
  assert.ok(await page.evaluate(() => window.desk.prints.flipAngle.x > 3))
  await shot('reverse')
  await page.mouse.dblclick(pt.x, pt.y)
  await wait(740)
  assert.ok(await page.evaluate(() => Math.abs(window.desk.prints.flipAngle.x) < 0.01))
  const downloading = page.waitForEvent('download', { timeout: 6000 })
  await button('export')
  const download = await downloading
  await download.saveAs('qa/out/card.png')
  const png = readFileSync('qa/out/card.png')
  assert.equal(png.readUInt32BE(16), 1536)
  assert.equal(png.readUInt32BE(20), 2304)
  await key('Escape')
  await until(() => !window.desk.prints.focus)
  log('inspection, shake, double-click, reverse stamp and 1536 x 2304 PNG', { boost, bytes: png.length })
  await page.setInputFiles('#picture', 'qa/out/card.png')
  await until(() => window.desk.state.source === -1)
  await button('source')
  await button('frame2')
  await loadDrop('import.png', png.toString('base64'), 'image/png')
  await until(() => window.desk.state.source === -1)
  await button('source')
  await button('webcam')
  await until(() => !window.desk.source.busy && window.desk.state.source === -1)
  assert.ok((await page.textContent('#notice')).includes('模拟取景'))
  await page.context().grantPermissions(['camera'])
  await button('source')
  await button('webcam')
  await until(() => window.desk.state.source === -2)
  await key('s')
  await until(() => window.desk.prints.items.length === 2)
  await button('source')
  await button('frame3')
  assert.equal((await state()).source, 3)
  assert.ok(await page.evaluate(() => !window.desk.ui.video.srcObject))
  log('file picker and image drop, camera denied and fake camera accepted')
  for (const ext of formats) {
    const bytes = readFileSync('qa/out/sweep.' + ext)
    await loadDrop(
      'sweep.' + ext,
      bytes.toString('base64'),
      'audio/' + { wav: 'wav', mp3: 'mpeg', m4a: 'mp4', ogg: 'ogg', flac: 'flac' }[ext]
    )
    await page.waitForFunction(
      (ext) =>
        window.desk.state.tape >= 3 &&
        window.desk.tapes[window.desk.state.tape].blob.type ===
          'audio/' + { wav: 'wav', mp3: 'mpeg', m4a: 'mp4', ogg: 'ogg', flac: 'flac' }[ext] &&
        window.desk.state.mode === 'play' &&
        document.querySelector('#song').textContent === 'sweep',
      ext,
      { timeout: 6000 }
    )
    const audio = await measureAudio()
    assert.ok(audio.rms > 0.01)
    await key('x')
    log('audio drop ' + ext, audio)
  }
  await key('1')
  await until(() => !window.desk.world.moving)
  for (const theme of [1, 2, 0]) {
    await button('light')
    await button('theme' + theme)
    await wait(1250)
    assert.equal((await state()).theme, theme)
    await shot('theme' + theme)
  }
  log('day, darkroom and dusk switching')
  for (let i = 2; i < 10; i++) {
    await until(() => !window.desk.prints.busy)
    await page.evaluate((i) => window.desk.dispatch('frame' + (i % 4)), i)
    await key('s')
    await page.waitForFunction((i) => window.desk.prints.serial === i + 1, i, { timeout: 5000 })
    await page.evaluate(() => window.desk.prints.update(7.5))
  }
  await key('s')
  const stack = await page.evaluate(() => {
    const { prints, world } = window.desk
    return prints.items.map((p) => {
      const b = world.bounds(p.root)
      return {
        id: p.id,
        y: p.root.position.y,
        min: b.min.y,
        max: b.max.y,
        x: p.root.position.x,
        z: p.root.position.z,
      }
    })
  })
  assert.equal(stack.length, 10)
  assert.equal((await state()).remaining, 0)
  assert.equal(stack[0].id, 1)
  assert.ok(
    stack.every(
      (p, i) =>
        Math.abs(p.y - (0.008 + i * 0.006)) < 1e-7 &&
        (!i || p.min > stack[i - 1].max) &&
        p.x >= -3.2 &&
        p.x <= -0.1 &&
        p.z >= 1.55 &&
        p.z <= 2.75
    )
  )
  assert.ok((await page.textContent('#notice')).includes('FILM EMPTY'))
  await hit('camera')
  await page.waitForSelector('#reload-dialog[open]')
  assert.match(await page.textContent('#reload-text'), /10 张/)
  await page.click('[data-roll=cancel]')
  await page.waitForSelector('#reload-dialog:not([open])', { state: 'attached' })
  await key('4')
  await until(() => !window.desk.world.moving)
  assert.equal(await page.locator('.roll-card').count(), 10)
  await shot('ten')
  await button('print0')
  await until(() => window.desk.prints.focus?.id === 1)
  await button('down')
  await until(() => !window.desk.prints.focus)
  await key('1')
  await until(() => !window.desk.world.moving)
  await hit('camera')
  await page.click('[data-roll=skip]')
  for (const step of ['pull', 'insert', 'close', 'slide']) {
    await page.waitForFunction((n) => window.desk.state.step === n, step, { timeout: 5500 })
    await key('s')
    assert.equal((await state()).remaining, 0)
    await key('r')
  }
  await until(() => window.desk.state.step === 'idle')
  assert.equal((await state()).remaining, 10)
  await key('4')
  await until(() => !window.desk.world.moving)
  await shot('empty')
  assert.equal(await page.locator('.roll-card').count(), 0)
  assert.equal(await page.evaluate(() => window.desk.prints.items.length), 0)
  log('ten-shot pack, ten nonintersecting cards, empty lock, cancellation and reload', stack)
  await key('2')
  await until(() => !window.desk.world.moving)
  await shot('camera')
  log('power and interactive film loading', await cameraChecks(page))
  await key('3')
  await until(() => !window.desk.world.moving)
  await shot('deck')
  await key('e')
  await wait(950)
  await shot('open')
  await key('1')
  await until(() => !window.desk.world.moving)
  await page.mouse.move(640, 236)
  await page.mouse.down()
  await page.mouse.move(915, 1, { steps: 8 })
  await page.mouse.up()
  await page.mouse.wheel(0, -4900)
  await wait(310)
  assert.ok(
    await page.evaluate(() => {
      const { world: w } = window.desk
      return (
        w.manual &&
        w.camera.position.y > 0 &&
        w.orbit.getDistance() >= 2.799 &&
        w.orbit.getPolarAngle() < Math.PI / 2
      )
    })
  )
  await wait(850)
  const pose = () =>
    page.evaluate(() => {
      const { world: w } = window.desk
      return [...w.camera.position.toArray(), ...w.orbit.target.toArray(), w.camera.zoom]
    })
  const prior = await pose()
  await key('s')
  await until(() => !window.desk.prints.busy)
  const after = await pose()
  assert.ok(await page.evaluate(() => window.desk.world.manual && !window.desk.world.moving))
  assert.ok(
    after.every((x, i) => Math.abs(x - prior[i]) < 0.018),
    JSON.stringify({ prior, after })
  )
  await key('1')
  await until(() => !window.desk.world.moving)
  log('four camera views, manual pose retention and orbit limits')
  await page.close()
  const mobile = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 3,
  })
  watch(mobile)
  await mobile.goto(url)
  await mobile.waitForFunction(() => !!window.desk, undefined, { timeout: 30000 })
  assert.equal(await mobile.evaluate(() => window.desk.world.renderer.getPixelRatio()), 2)
  await mobile.screenshot({ path: 'qa/out/test-phone.png' })
  await mobile.tap('.take[data-do=power]')
  await mobile.waitForFunction(() => window.desk.state.power === 'ON')
  await mobile.tap('.take[data-do=shutter]')
  await mobile.waitForFunction(() => window.desk.prints.items[0]?.done)
  await mobileLoad(mobile)
  await mobile.tap('[data-do=view2]')
  await mobile.waitForFunction(() => !window.desk.world.moving)
  await mobile.tap('#deckbar [data-do=play]')
  await mobile.waitForFunction(() => window.desk.state.time > 0)
  await mobile.screenshot({ path: 'qa/out/test-phone-deck.png' })
  const tests = []
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
  ]) {
    await mobile.setViewportSize({ width, height })
    await mobile.waitForTimeout(150)
    const result = await mobile.evaluate(() => {
      const { world: w } = window.desk
      const visible = (el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight && r.top >= 0
      }
      w.setView(0, true)
      w.updateView(0.1, true)
      function framed(root) {
        const box = w.bounds(root)
        for (const x of [box.min.x, box.max.x])
          for (const y of [box.min.y, box.max.y])
            for (const z of [box.min.z, box.max.z]) {
              const v = root.position.clone().set(x, y, z).project(w.camera)
              if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return false
            }
        return true
      }
      return {
        buttons: Array.from(document.querySelectorAll('nav button')).every(visible),
        framed: framed(w.cam.root) && framed(w.deck.root),
      }
    })
    tests.push([width, height, result])
  }
  assert.ok(
    tests.every((t) => t[2].buttons && t[2].framed),
    JSON.stringify(tests)
  )
  log('touch, DPR cap and nine viewport sizes', tests)
  assert.deepEqual(report.errors, [])
  assert.deepEqual(report.warnings, [])
  assert.deepEqual(report.external, [])
  log('no browser errors or external network requests')
} catch (error) {
  await shot('failure').catch(() => {})
  report.errors.push(String(error))
  throw error
} finally {
  writeFileSync('qa/out/report.json', JSON.stringify(report, null, 2))
  await b.close()
  server.httpServer.close()
}

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { preview } from 'vite'
import { browser } from './browser.mjs'
import { fixtures } from './media.mjs'
import { parseShare, splitTitle, songID, encrypted } from '../src/tape-store.js'
import { identify } from '../src/capture.js'

for (const name of ['ncm', 'qmc0', 'qmc3', 'qmcflac', 'mgg', 'mflac', 'kgm', 'kgma'])
  assert.ok(encrypted('source.' + name))
assert.deepEqual(splitTitle('碳灰 - 湖边.wav'), { name: '湖边', artist: '碳灰' })
assert.equal(parseShare('分享 Forma 的单曲《湖边》 https://music.163.com/song?id=123').platform, 'netease')
assert.equal(parseShare('https://c6.y.qq.com/base/fcgi-bin/u?x=abc').platform, 'qq')
assert.equal(parseShare('https://t1.kugou.com/xyz').platform, 'kugou')
assert.equal(parseShare('https://music.apple.com/item').platform, 'local')
assert.equal(songID('https://music.163.com/#/song?id=123'), '123')
assert.equal(songID('https://music.163.com.fake.example/#/song?id=123'), '')
for (const [label, lens] of [
  ['Ultra Wide 0.5x', 0],
  ['Rear 1x', 1],
  ['Back Camera 0', 1],
  ['Telephoto', 2],
  ['远摄镜头', 2],
  ['', null],
])
  assert.equal(identify(label).lens, lens)

const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
const b = await browser()
const errors = []
let p
async function launch(viewport, mock = false) {
  p = await b.newPage({ viewport, hasTouch: viewport.width < 500, isMobile: viewport.width < 500 })
  p.setDefaultTimeout(6800)
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  p.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) errors.push(m.text())
  })
  await p.route('**/*', (route) => {
    const dst = new URL(route.request().url())
    if (dst.origin === new URL(url).origin) return route.continue()
    if (dst.hostname === 'music.163.com' && dst.pathname === '/outchain/player')
      return route.fulfill({
        body: '<!doctype html><title>Test player boundary</title>',
        contentType: 'text/html',
      })
    errors.push('unexpected request ' + dst.href)
    return route.abort()
  })
  if (mock) await p.addInitScript(mockCamera)
  await p.goto(url)
  await until(() => !!window.desk)
}
function mockCamera() {
  const media = navigator.mediaDevices
  window.trace = []
  window.activeTracks = []
  const cameras = [
    ['main', 'Back Camera 0'],
    ['wide', 'Rear Ultra Wide'],
    ['tele', 'Back Tele 3x'],
    ['front', 'Front Camera'],
    ['unknown', ''],
    ['tele', 'Duplicate'],
  ]
  const sources = []
  media.enumerateDevices = async () => {
    window.trace.push('list')
    return [
      ...cameras.map(([deviceId, label]) => ({ kind: 'videoinput', label, deviceId })),
      { kind: 'audioinput', deviceId: 'mic' },
    ]
  }
  media.getUserMedia = async ({ video }) => {
    if (window.activeTracks.some((t) => t.readyState === 'live')) window.trace.push('overlap')
    const deviceId = video.deviceId?.exact || (video.facingMode.ideal === 'user' ? 'front' : 'main')
    window.trace.push('start:' + deviceId)
    const el = document.createElement('canvas')
    el.width = el.height = 288
    sources.push(el)
    const ctx = el.getContext('2d')
    const stream = el.captureStream(20)
    const track = stream.getVideoTracks()[0]
    track.getSettings = () => ({ deviceId, facingMode: deviceId === 'front' ? 'user' : 'environment' })
    window.activeTracks.push(track)
    function render() {
      if (track.readyState === 'ended') return
      ctx.fillStyle = '#e12a18'
      ctx.fillRect(0, 0, 144, 288)
      ctx.fillStyle = '#136aDE'
      ctx.fillRect(144, 0, 144, 288)
      requestAnimationFrame(render)
    }
    render()
    return stream
  }
}
const until = (f, v) => p.waitForFunction(f, v, { timeout: 11500 })
const evalPage = (fn) => p.evaluate(fn)
const click = (s) => p.locator(s).first().click()
const press = (k) => p.keyboard.press(k)
const shot = (k) => p.screenshot({ path: 'qa/out/ext-' + k + '.png' })
async function hit(part) {
  const point = await p.evaluate((part) => {
    const { world: w, input } = window.desk
    const target = part === 'lens' ? w.cam.optics.ring : w.cam.finder
    const pos = target.position.clone()
    if (part === 'lens') pos.set(0.335, 0, 0.206)
    else pos.set(0, 0, 0.01)
    target.localToWorld(pos).project(w.camera)
    const x = (innerWidth * (pos.x + 1)) / 2,
      y = (innerHeight * (1 - pos.y)) / 2
    return { x, y, action: input.cast(x, y)?.action }
  }, part)
  assert.equal(point.action, part)
  await p.mouse.click(point.x, point.y)
}
const testFrame = async () =>
  evalPage(() => {
    const { world: w, state: s, source } = window.desk
    const cam = w.cam
    const o = cam.optics
    const b = w.bounds(o.front)
    return {
      z: o.mid.position.z + o.front.position.z,
      deck: b.intersectsBox(w.bounds(w.deck.root)),
      door: b.intersectsBox(w.bounds(cam.bay.hinge)),
      min: b.min.y,
      lens: s.lens,
      power: s.power,
      zoom: source.zoom,
      scale: o.front.scale.z,
    }
  })
const keySafety = async (selector) => {
  const snapshot = () =>
    evalPage(() => {
      const s = window.desk.state
      return [s.mode, s.step, s.power, s.remaining, s.lens, s.finder, s.open, window.desk.library.visible]
    })
  const before = await snapshot()
  await p.focus(selector)
  await p.keyboard.type('s p r v l t 1234 m e x')
  assert.deepEqual(await snapshot(), before)
  await p.fill(selector, '')
}
async function lensChecks() {
  await press('p')
  await until(() => window.desk.state.power === 'ON')
  await press('2')
  await until(() => !window.desk.world.moving)
  const std = await testFrame()
  await hit('lens')
  await p.waitForTimeout(675)
  const tele = await testFrame()
  await shot('tele')
  await press('l')
  await p.waitForTimeout(655)
  const wide = await testFrame()
  assert.ok(tele.z > std.z && std.z > wide.z && tele.zoom > std.zoom && std.zoom > wide.zoom)
  await press('p')
  await until(() => window.desk.state.power === 'OFF')
  await press('l')
  await press('l')
  const off = await testFrame()
  assert.equal(off.lens, 2)
  assert.ok(Math.abs(off.z + 0.098) < 1e-6)
  for (const v of [std, tele, wide, off])
    assert.ok(!v.deck && !v.door && v.min > 0.43 && v.scale === 1, JSON.stringify(v))
  const start = await evalPage(() => window.desk.world.orbit.target.toArray())
  await hit('finder')
  await until(() => window.desk.finder.ready)
  assert.ok(
    await evalPage(
      () => window.desk.state.power === 'ON' && window.desk.state.lens === 2 && !window.desk.world.orbit.enabled
    )
  )
  assert.equal(await p.locator('#viewfinder').evaluate((el) => el.style.opacity), '1')
  await click('[data-v=lens0]')
  await p.waitForTimeout(550)
  await click('[data-v=lens1]')
  await p.waitForTimeout(450)
  await shot('finder')
  const value = () => evalPage(() => window.desk.source.frame().toDataURL().slice(0, 4096))
  const before = await value()
  const rect = await p.locator('#vf-image').boundingBox()
  const x = rect.x + rect.width * 0.45,
    y = rect.y + rect.height * 0.5
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 57, y + 42, { steps: 5 })
  await p.mouse.up()
  assert.notEqual((await value()) === before, true)
  await p.locator('#vf-slider').evaluate((el) => {
    el.value = 0.7
    el.dispatchEvent(new Event('input'))
  })
  await press('s')
  await until(() => !window.desk.state.finder && window.desk.prints.busy)
  assert.deepEqual(await evalPage(() => window.desk.world.orbit.target.toArray()), start)
  assert.ok(
    await evalPage(
      () =>
        window.desk.world.view === 1 &&
        window.desk.prints.items[0].ev === 0.7 &&
        window.desk.world.orbit.enabled
    )
  )
  await until(() => !window.desk.prints.busy)
  await press('l')
  await press('r')
  await click('[data-roll=skip]')
  await until(() => window.desk.state.step === 'pull')
  await press('v')
  assert.equal(await evalPage(() => window.desk.finder.active), false)
  assert.equal((await testFrame()).door, false)
  console.log(
    'PASS optical ring, three travel stops, off persistence, finder push, panning, EV and ejection',
    JSON.stringify([wide, std, tele, off])
  )
}
async function deviceChecks() {
  await click('[data-do=finder]')
  await until(() => window.desk.finder.ready)
  const current = (id) => until((id) => !window.desk.source.busy && window.desk.source.device?.id === id, id)
  await click('[data-v=flip]')
  await current('main')
  await until(() => document.querySelectorAll('[data-v=device]').length === 5)
  await click('[data-v=lens2]')
  await current('tele')
  await click('[data-device=wide]')
  await current('wide')
  assert.equal(await evalPage(() => window.desk.state.lens), 0)
  await click('[data-device=unknown]')
  await current('unknown')
  await p.selectOption('#vf-bind', '2')
  await click('[data-v=lens1]')
  await current('main')
  await click('[data-v=lens2]')
  await current('unknown')
  await click('[data-v=flip]')
  await current('front')
  const mirror = () =>
    evalPage(() => {
      const c = window.desk.source.frame().getContext('2d')
      const rgb = c.getImageData(68, 55, 1, 1).data
      return rgb[2] > rgb[0]
    })
  assert.ok(await mirror())
  await click('[data-v=mirror]')
  assert.equal(await mirror(), false)
  await p.waitForTimeout(300)
  await shot('multicam')
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [844, 390],
    [768, 1024],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(110)
    const ok = await evalPage(() =>
      ['#vf-glass', '.vf-head', '.vf-shoot [data-v=take]', '#vf-devices', '.vf-lenses'].every((s) => {
        const r = document.querySelector(s).getBoundingClientRect()
        return (
          r.width > 30 &&
          r.height > 20 &&
          r.x >= 0 &&
          r.right <= innerWidth + 1 &&
          r.y >= 0 &&
          r.bottom <= innerHeight + 1
        )
      })
    )
    assert.ok(ok, 'unframed finder at ' + width + ' × ' + height)
    if (width === 667) await shot('landscape')
  }
  await press('Escape')
  await until(() => !window.desk.finder.active)
  const events = await evalPage(() => ({
    calls: window.trace,
    stopped: window.activeTracks.every((t) => t.readyState === 'ended'),
  }))
  assert.ok(events.stopped && !events.calls.includes('overlap'))
  events.calls.forEach((c, i) => {
    if (c.startsWith('start:')) assert.equal(events.calls[i + 1], 'list')
  })
  console.log('PASS mocked multi-camera switching, immediate enumeration, mirror and track release', events)
}
async function musicChecks() {
  fixtures()
  const bytes = readFileSync('qa/out/sweep.wav')
  const file = (name) => ({ name, mimeType: 'audio/wav', buffer: bytes })
  await press('t')
  await keySafety('#lib-query')
  await click('.lib-head [data-cmd=files]')
  await click('.lib-tabs [data-cmd=share]')
  await keySafety('#lib-share')
  await p.fill('#lib-share', '分享 北岸 的单曲《晨光》 https://music.163.com/song?id=123')
  assert.equal(await p.inputValue('#lib-add [name=artist]'), '北岸')
  assert.equal(await p.inputValue('#lib-add [name=title]'), '晨光')
  await click('#lib-add button')
  await until(() => window.desk.tapes.length === 4)
  await click('[data-cmd=listen]')
  await p.waitForSelector('.lib-player iframe')
  assert.match(await p.getAttribute('.lib-player iframe', 'src'), /outchain.*auto=0/)
  await click('[data-cmd=listen]')
  assert.equal(await p.locator('.lib-player iframe').count(), 0)
  await click('.lib-item [data-cmd=load]')
  await until(() => window.desk.state.tape === 3 && !window.desk.state.exchanging)
  await press('Space')
  await until(() => window.desk.library.visible)
  assert.ok(
    await evalPage(
      () => window.desk.state.time === 0 && window.desk.state.mode === 'play' && !window.desk.sound.session
    )
  )
  await press('x')
  // Use the actual binding button to set the destination, then provide a local signal.
  const chooser = p.waitForEvent('filechooser')
  await click('[data-cmd=bind]')
  await (await chooser).setFiles(file('assigned.wav'))
  await until(
    () => window.desk.tapes[3].local && window.desk.state.mode === 'play' && window.desk.state.tape === 3
  )
  await press('x')
  await press('t')
  await click('.lib-head [data-cmd=files]')
  await p.setInputFiles('#music', [file('林海 - Morning.wav'), file('Rain.wav')])
  await until(() => document.querySelectorAll('.lib-draft').length === 2)
  await p.locator('.lib-draft [name=platform]').first().selectOption('qq')
  await p.locator('.lib-draft [name=tag]').first().fill('sunrise')
  await click('[data-cmd=commit]')
  await until(
    () => window.desk.tapes.length === 6 && window.desk.state.mode === 'play' && window.desk.state.tape === 4
  )
  await until(() => window.desk.sound.rms() > 0.005)
  await press('t')
  await click('[data-filter=qq]')
  await p.fill('#lib-query', '林 sunrise')
  assert.equal(await p.locator('.lib-item').count(), 1)
  await click('[data-cmd=star]')
  await click('[data-cmd=edit]')
  await p.fill('#lib-edit [name=title]', '清晨重制')
  await click('#lib-edit button')
  await p.waitForSelector('#lib-query')
  await p.selectOption('#lib-status', 'favorite')
  await p.selectOption('#lib-sort', 'name')
  assert.equal(await p.locator('.lib-caption strong').innerText(), '清晨重制')
  await p.reload()
  await until(() => window.desk?.tapes.length === 6)
  await press('t')
  await p.waitForTimeout(360)
  await shot('library')
  await p.selectOption('#lib-status', 'favorite')
  await click('.lib-item [data-cmd=load]')
  await until(() => window.desk.state.mode === 'play' && window.desk.sound.rms() > 0.005)
  await press('t')
  await click('[data-cmd=delete]')
  await click('[data-cmd=erase]')
  await until(() => window.desk.tapes.length === 5)
  assert.ok(
    await evalPage(
      () => window.desk.state.tape === 0 && window.desk.state.mode === 'stop' && !window.desk.sound.local
    )
  )
  await p.evaluate(() => {
    const d = new DataTransfer()
    for (const ext of ['ncm', 'qmc0', 'kgm']) d.items.add(new File(['raw'], 'test.' + ext))
    document
      .querySelector('#desk')
      .dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d }))
  })
  await p.waitForSelector('[data-section=cache]:visible')
  await p.reload()
  await until(() => window.desk?.tapes.length === 5)
  assert.equal(await evalPage(() => window.desk.tapes.some((t) => t.name === '清晨重制')), false)
  console.log(
    'PASS search shortcut isolation, sharing and iframe boundary, binding, batch, filtering, Web Audio, IndexedDB reload/delete, encrypted cache message'
  )
}
try {
  await launch({ width: 1280, height: 800 })
  await lensChecks()
  await p.reload()
  await until(() => !!window.desk)
  await musicChecks()
  await p.close()
  await launch({ width: 390, height: 844 }, true)
  await deviceChecks()
  assert.deepEqual(errors, [])
  console.log('PASS no unexpected network, console or runtime errors')
} catch (e) {
  await shot('errors').catch(() => {})
  console.log('Unexpected console messages', errors)
  throw e
} finally {
  await b.close()
  server.httpServer.close()
}

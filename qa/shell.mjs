import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { preview } from 'vite'
import { browser } from './browser.mjs'
const manifest = JSON.parse(readFileSync('docs/manifest.webmanifest', 'utf8'))
assert.equal(manifest.display, 'standalone')
assert.equal(manifest.orientation, 'any')
assert.equal(manifest.scope, './')
assert.equal(manifest.start_url, './')
assert.equal(manifest.theme_color, '#EAE6DF')
assert.equal(manifest.background_color, '#EAE6DF')
for (const [file, size] of [
  ['icon-192', 192],
  ['icon-512', 512],
  ['icon-maskable-512', 512],
  ['apple-touch-icon', 180],
]) {
  const bytes = readFileSync('docs/' + file + '.png')
  assert.equal(bytes.readUInt32BE(16), size)
  assert.equal(bytes.readUInt32BE(20), size)
  if (file !== 'apple-touch-icon')
    assert.ok(
      manifest.icons.some(
        (i) =>
          i.src === './' + file + '.png' &&
          i.sizes === size + 'x' + size &&
          i.purpose === (file.includes('maskable') ? 'maskable' : 'any')
      )
    )
}
const server = await preview({
  build: { outDir: 'docs' },
  preview: { host: '127.0.0.1', port: 0, open: false },
})
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
const b = await browser()
const p = await b.newPage({ viewport: { width: 1260, height: 840 } })
p.setDefaultTimeout(13500)
const issues = []
p.on('pageerror', (e) => issues.push(e.message))
p.on('console', (m) => {
  if (['warning', 'error'].includes(m.type())) issues.push(m.text())
})
const wait = (t) => p.waitForTimeout(t)
async function pill(group, active, delay = 390) {
  await wait(delay)
  const data = await p.evaluate(
    ([group, active]) => {
      const g = document.querySelector(group),
        el = g.querySelector(active),
        bg = g.querySelector('.motion-pill')
      const pos = new DOMMatrixReadOnly(getComputedStyle(bg).transform)
      return [
        pos.m41 - el.offsetLeft,
        pos.m42 - el.offsetTop,
        bg.offsetWidth - el.offsetWidth,
        bg.offsetHeight - el.offsetHeight,
        el.offsetHeight,
      ]
    },
    [group, active]
  )
  assert.ok(data[4] > 0 && data.slice(0, 4).every((n) => Math.abs(n) <= 1), group + ' ' + JSON.stringify(data))
}
try {
  await p.goto(url)
  await p.waitForFunction(
    () => window.desk && !document.querySelector('#splash') && !!navigator.serviceWorker.controller
  )
  assert.ok(
    await p.evaluate(() => document.querySelector('meta[name=viewport]').content.includes('viewport-fit=cover'))
  )
  await p.click('[data-do=view1]')
  await pill('nav', '[data-do=view1]')
  await p.click('nav [data-do=light]')
  await p.click('[data-do=theme2]')
  await pill('#light', '[data-do=theme2]', 380)
  await wait(180)
  await p.keyboard.press('v')
  await p.waitForFunction(() => window.desk.finder.ready)
  await p.click('[data-v=lens2]')
  await pill('.vf-lenses', '[data-v=lens2]')
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => !window.desk.finder.active)
  await p.keyboard.press('t')
  await p.click('[data-filter=qq]')
  await pill('.lib-chips', '[data-filter=qq]')
  await p.setViewportSize({ width: 390, height: 844 })
  await pill('.lib-chips', '[data-filter=qq]', 560)
  await pill('nav', '[data-do=view1]', 50)
  await p.fill('#lib-query', 's p r v l t')
  await p.locator('#lib-query').selectText()
  assert.ok(
    await p.evaluate(() => {
      const input = document.querySelector('#lib-query')
      return (
        getComputedStyle(input).userSelect === 'text' &&
        input.selectionEnd - input.selectionStart === input.value.length
      )
    })
  )
  console.log('PASS manifest, four PNGs, all sliding indicators, responsive resizing and text selection')
  await p.context().setOffline(true)
  const response = await p.reload()
  assert.ok(response.fromServiceWorker() && response.ok())
  await p.waitForFunction(() => window.desk && !document.querySelector('#splash'))
  assert.equal(await p.evaluate(() => window.desk.state.power), 'OFF')
  await p.keyboard.press('4')
  await p.click('[data-roll=power]')
  await p.waitForFunction(() => window.desk.state.power === 'ON')
  await p.keyboard.press('s')
  await p.waitForFunction(() => window.desk.prints.items[0]?.done)
  assert.deepEqual(issues, [])
  console.log('PASS cached Pages shell offline reload, shutter and print')
} catch (e) {
  console.log(issues)
  await p.screenshot({ path: 'qa/out/shell-error.png' }).catch(() => {})
  throw e
} finally {
  await b.close()
  server.httpServer.close()
}

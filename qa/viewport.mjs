import assert from 'node:assert/strict'
import { preview } from 'vite'
import { webkit } from 'playwright-core'
import { browser } from './browser.mjs'

// Exercise the same page with the system Chromium browser or Playwright WebKit.
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/?qa'
const b = process.argv.includes('--webkit') ? await webkit.launch() : await browser()
const issues = []
async function open(standalone) {
  const page = await b.newPage({
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    screen: { width: 390, height: 844 },
    viewport: { width: 390, height: 797 },
  })
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(m.text())
  })
  await page.addInitScript((value) => {
    Object.defineProperty(navigator, 'standalone', { value })
  }, standalone)
  await page.goto(url)
  await page.waitForFunction(() => !!window.desk && !document.querySelector('#splash'))
  return page
}

async function checkLayout(page, width, height, top = 0, bottom = 0, side = 0) {
  await page.waitForFunction(
    ([w, h]) => {
      const rect = document.querySelector('#desk').getBoundingClientRect()
      return rect.height === h && rect.width === w
    },
    [width, height],
    { timeout: 5000 }
  )
  const faults = await page.evaluate(
    ([w, h, t, b, l]) => {
      const { world, ui, prints, state } = window.desk
      const errors = []
      for (const [key, value] of Object.entries({ t, b, l, r: l }))
        document.documentElement.style.setProperty('--safe-' + key, value + 'px')
      const box = (el) => el.getBoundingClientRect()
      const q = (s) => document.querySelector(s)
      for (const sel of ['#desk', '#hud', '.vignette', '.grain']) {
        const r = box(q(sel))
        if (r.x !== 0 || r.y !== 0 || r.bottom !== h || r.right !== w) errors.push('gap ' + sel)
      }
      const canvas = q('#desk')
      if (canvas.width !== w || canvas.height !== h || Math.abs(world.camera.aspect - w / h) > 1e-6)
        errors.push('drawing buffer or projection')
      const check = (selectors) => {
        const shown = []
        for (const el of document.querySelectorAll(selectors)) {
          const r = box(el)
          if (!r.width || getComputedStyle(el).visibility !== 'visible') continue
          const id = el.id || el.className || el.tagName
          if (r.left < l - 1 || r.right > w - l + 1 || r.top < t - 1 || r.bottom > h - b + 1)
            errors.push('edge ' + id)
          for (const [name, a] of shown) {
            if (
              Math.min(a.right, r.right) - Math.max(a.left, r.left) > 1 &&
              Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 1
            )
              errors.push('overlap ' + name + ' / ' + id)
          }
          shown.push([id, r])
        }
      }
      const header = '.title,header .row,.source,.help,.hint,nav'
      for (const view of [1, 2, 0]) {
        world.setView(view, true)
        ui.update(state, prints, world)
        check(header + ',.actions button,.context')
      }
      ui.toast('已切换镜头 · 测试较长提示内容的自动换行与安全边距')
      check(header + ',#notice')
      for (const name of ['source', 'help', 'light']) {
        ui.panel(name)
        check('nav,#' + name)
        if (q('#' + name).scrollWidth > q('#' + name).clientWidth + 1) errors.push('overflow ' + name)
      }
      ui.panel()
      for (const el of document.querySelectorAll('nav button')) {
        const rect = box(el)
        if (!el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)))
          errors.push('unreachable ' + el.dataset.do)
      }
      return errors
    },
    [width, height, top, bottom, side]
  )
  assert.deepEqual(faults, [], width + ' × ' + height + ' ' + JSON.stringify(faults))
}
try {
  // A 390 × 844 screen with a 47px shorter initial viewport in Home Screen mode.
  const app = await open(true)
  await checkLayout(app, 390, 844, 47, 34)
  await app.setViewportSize({ width: 390, height: 844 })
  await app.evaluate(() => window.dispatchEvent(new Event('pageshow')))
  await checkLayout(app, 390, 844, 47, 34)
  await app.keyboard.press('v')
  await app.waitForFunction(() => window.desk.finder.ready)
  assert.equal(await app.locator('#viewfinder').evaluate((el) => el.clientHeight), 844)
  await app.locator('#vf-label').click()
  await app.setViewportSize({ width: 844, height: 390 })
  await app.evaluate(() => {
    for (const [k, v] of Object.entries({ t: 0, b: 21, l: 47, r: 47 }))
      document.documentElement.style.setProperty('--safe-' + k, v + 'px')
  })
  await app.waitForFunction(() => document.querySelector('#viewfinder').clientHeight === 390)
  const tray = await app.locator('.vf-tray').boundingBox()
  const tools = await app.locator('.vf-controls').boundingBox()
  assert.ok(tray.x >= 47 && tray.x + tray.width <= tools.x && tools.x + tools.width <= 797)
  await app.close()

  // Identical metrics in a browser tab must leave its toolbar space alone.
  const tab = await open(false)
  await checkLayout(tab, 390, 797)
  const layouts = [
    [320, 480],
    [320, 568],
    [375, 667],
    [390, 664],
    [390, 844, 47, 34],
    [430, 932, 59, 34],
    [568, 320],
    [667, 375],
    [844, 390, 0, 21, 47],
    [768, 1024],
    [1081, 675],
    [1366, 850],
  ]
  for (const dimensions of layouts) {
    const [width, height] = dimensions
    await tab.setViewportSize({ width, height })
    await checkLayout(tab, ...dimensions)
  }
  await tab.setViewportSize({ width: 390, height: 844 })
  await checkLayout(tab, 390, 844)
  await tab.evaluate(() => window.desk.library.open('share'))
  await tab.focus('#lib-add [name="tag"]')
  await tab.evaluate(() => {
    Object.defineProperty(visualViewport, 'height', { configurable: true, value: 364 })
    Object.defineProperty(visualViewport, 'offsetTop', { configurable: true, value: 70 })
    visualViewport.dispatchEvent(new Event('resize'))
  })
  await tab.waitForSelector('.keyboard-open #library', { timeout: 5000 })
  for (const selector of ['#library', '#lib-add [name="tag"]']) {
    const r = await tab.locator(selector).boundingBox()
    assert.ok(r.y >= 70 && r.y + r.height <= 434, selector + ' ' + JSON.stringify(r))
  }
  await tab.evaluate(() => {
    delete visualViewport.height
    delete visualViewport.offsetTop
    visualViewport.dispatchEvent(new Event('resize'))
  })
  await tab.waitForSelector('.keyboard-open', { state: 'detached' })
  await tab.keyboard.press('Escape')
  await tab.waitForSelector('#library', { state: 'hidden' })
  await checkLayout(tab, 390, 844)
  assert.deepEqual(issues, [])
  console.log(
    'PASS',
    b.browserType().name(),
    'standalone vs tab, toolbar, 12 layouts, panels, rotation and keyboard'
  )
} finally {
  await b.close()
  server.httpServer.close()
}

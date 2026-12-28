import { browser } from './browser.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const b = await browser()
const errors = [],
  requests = []
try {
  const page = await b.newPage({ viewport: { width: 1440, height: 900 }, offline: true })
  page.on('request', (r) => requests.push(r.url()))
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text())
  })
  await page.goto(pathToFileURL('dist/Analog-Desk.html').href)
  await page.waitForSelector('.listen', { timeout: 20000 })
  await page.waitForTimeout(700)
  await page.screenshot({ path: 'qa/out/offline-desk.png' })
  await page.click('.listen')
  await page.waitForFunction(() => document.querySelector('#time').textContent === 'TAPE 00:01')
  assert.equal(await page.textContent('#power'), 'CAM OFF')
  await page.click('.take[data-do=power]')
  await page.click('.take[data-do=shutter]')
  await page.waitForFunction(() => document.querySelector('#remain').textContent === 'FILM 09/10')
  await page.waitForTimeout(2400)
  await page.keyboard.press('4')
  await page.waitForSelector('#printbar [data-do=print0]', { timeout: 5000 })
  await page.click('#printbar [data-do=print0]')
  await page.waitForSelector('#inspection:not([hidden])')
  await page.waitForTimeout(800)
  assert.deepEqual(errors, [])
  assert.equal(requests.length, 1)
  console.log('PASS offline file, music, shutter, staged print, inspection and single request')
} finally {
  await b.close()
}

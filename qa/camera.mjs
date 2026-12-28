import assert from 'node:assert/strict'

async function waitState(page, key, value) {
  await page.waitForFunction(([k, v]) => window.desk.state[k] === v, [key, value], { timeout: 6800 })
}
// Find an exposed area with the same ray as the user's pointer.
export async function point(page, id) {
  const xy = await page.evaluate((id) => {
    const { world: w, input } = window.desk
    const { bay, power, cap } = w.cam
    const [obj, action, y, z] = {
      latch: [bay.release, 'reload', 0, 0.014],
      door: [bay.hinge, 'reload', 0.105, -0.01],
      power: [power.knob, 'power', 0, 0.029],
      shutter: [cap, 'shutter', 0, 0.042],
      pull: [bay.old.node, 'pull', 0.029, 0.364],
      insert: [bay.fresh.node, 'insert', 0.034, 0],
      slide: [bay.slide, 'slide', 0.004, 0.118],
    }[id]
    const v = obj.localToWorld(obj.position.clone().set(0, y, z)).project(w.camera)
    const x = ((v.x + 1) * innerWidth) / 2,
      top = ((1 - v.y) * innerHeight) / 2
    for (const r of [0, -3, 3, -6, 6, -9, 9, -14, 14, -20, 20]) {
      const ray = input.cast(x, top + r)
      if (ray?.action === action && document.elementFromPoint(x, top + r)?.id === 'desk') return [x, top + r]
    }
    return {
      x,
      top,
      hit: input.cast(x, top)?.action,
      tag: document.elementFromPoint(x, top)?.outerHTML.slice(0, 85),
    }
  }, id)
  assert.ok(Array.isArray(xy), id + ': ' + JSON.stringify(xy))
  return xy
}

async function manipulate(p, id, dx = 0, dy = 0) {
  const [x, y] = await point(p, id)
  await p.mouse.move(x, y)
  await p.mouse.down()
  if (dx || dy) {
    await p.mouse.move(x + dx, y + dy, { steps: 9 })
    assert.equal(await p.evaluate(() => window.desk.world.orbit.enabled), false)
  }
  await p.mouse.up()
  assert.equal(await p.evaluate(() => window.desk.world.orbit.enabled), true)
}

export async function cameraChecks(p) {
  const k = (s) => p.keyboard.press(s)
  const step = (s) => waitState(p, 'step', s)
  const power = (s) => waitState(p, 'power', s)
  const shot = (name) => p.screenshot({ path: 'qa/out/test-' + name + '.png' })
  await p.evaluate(() => {
    const { world: w, state: s, prints } = window.desk
    const { optics, bay } = w.cam
    const deck = w.bounds(w.deck.root)
    const m = (window.mechanical = {
      frames: 0,
      minDoor: 1,
      minLoad: 1,
      minGap: 1,
      deck: false,
      paper: false,
      ground: 0,
      minZ: 1,
      maxZ: 0,
      maxTwist: 0,
      phases: [],
      ticks: [],
      movingShots: 0,
    })
    function sample() {
      m.frames++
      const door = w.bounds(bay.hinge)
      const glass = w.bounds(optics.front)
      m.ground = Math.max(m.ground, Math.abs(w.bounds(w.cam.root).min.y))
      m.minDoor = Math.min(m.minDoor, door.min.y)
      m.maxTwist = Math.max(m.maxTwist, (optics.front.rotation.z * 180) / Math.PI)
      const z = optics.mid.position.z + optics.front.position.z
      m.maxZ = Math.max(m.maxZ, z)
      m.minZ = Math.min(m.minZ, z)
      if (door.intersectsBox(deck) || glass.intersectsBox(deck)) m.deck = true
      if (m.phases.at(-1) !== s.step) m.phases.push(s.step)
      if (s.step === 'count' && m.ticks.at(-1) !== s.remaining) m.ticks.push(s.remaining)
      if ((s.power !== 'ON' || s.step !== 'idle') && prints.busy) m.movingShots++
      for (const obj of [bay.old.node, bay.fresh.node, bay.slide]) {
        if (!obj.visible || !obj.parent.visible) continue
        const b = w.bounds(obj)
        m.minLoad = Math.min(m.minLoad, b.min.y)
        if (b.intersectsBox(deck)) m.deck = true
        if (['pull', 'removing', 'offer', 'insert', 'seating', 'close'].includes(s.step))
          m.minGap = Math.min(m.minGap, b.min.y - door.max.y)
        if (prints.items.some((item) => b.intersectsBox(w.bounds(item.root)))) m.paper = true
      }
      if (!m.stop) requestAnimationFrame(sample)
    }
    sample()
  })
  await manipulate(p, 'power')
  await k('s')
  await power('OFF')
  await manipulate(p, 'shutter')
  await shot('retracted')
  assert.ok((await p.textContent('#notice')).includes('POWER OFF'))
  assert.equal(await p.evaluate(() => window.desk.state.remaining), 10)
  await k('p')
  await p.waitForTimeout(192)
  await k('p')
  await power('OFF')
  await k('p')
  await power('ON')
  // Keep a built-in tape running during the entire swap.
  await k('e')
  await p.evaluate(() => window.desk.dispatch('tape'))
  await k('Space')
  await manipulate(p, 'shutter')
  await k('p')
  await k('r')
  assert.ok(
    await p.evaluate(
      () => window.desk.state.power === 'ON' && window.desk.state.bay === 'CLOSED' && window.desk.prints.busy
    )
  )
  await p.click('[data-roll=skip]')
  await step('pull')
  await power('OFF')
  assert.ok(
    await p.evaluate(
      () => window.desk.world.view === 1 && !window.desk.world.moving && window.desk.state.remaining === 9
    )
  )
  await shot('pull')
  await manipulate(p, 'pull', -28, 78)
  await step('insert')
  await shot('insert')
  await manipulate(p, 'insert', -14, 7)
  await p.waitForTimeout(380)
  assert.equal(await p.evaluate(() => window.desk.state.step), 'insert')
  await manipulate(p, 'insert', 108, -32)
  await step('close')
  await shot('bay')
  await manipulate(p, 'door')
  await step('wait')
  await p.waitForTimeout(450)
  assert.ok(await p.evaluate(() => window.desk.state.step === 'wait' && window.desk.state.remaining === 0))
  await p.click('#load-step')
  await step('slide')
  await shot('slide')
  await k('s')
  assert.match(await p.textContent('#notice'), /REMOVE DARK SLIDE/)
  await manipulate(p, 'slide', 18, 12)
  await step('idle')
  const m = await p.evaluate(() => {
    window.mechanical.stop = true
    const { state: s, world: w } = window.desk
    return { ...window.mechanical, time: s.time, mode: s.mode, remaining: s.remaining, manual: w.manual }
  })
  assert.equal(m.remaining, 10)
  assert.equal(m.mode, 'play')
  assert.ok(m.time > 6 && !m.manual)
  assert.ok(m.minDoor > 0.02 && m.minLoad > 0.14 && m.minGap > 0, JSON.stringify(m))
  assert.ok(!m.movingShots && !m.deck && !m.paper && m.ground < 1e-7)
  assert.ok(m.maxTwist >= 12 && m.maxTwist <= 18 && m.maxZ - m.minZ > 0.29)
  assert.ok(m.ticks.includes(0) && m.ticks.includes(10) && m.ticks.length >= 7)
  await k('x')
  await manipulate(p, 'latch')
  await step('pull')
  await manipulate(p, 'pull')
  await step('insert')
  await manipulate(p, 'insert')
  await step('close')
  await k('r')
  await step('slide')
  await manipulate(p, 'slide')
  await step('idle')
  await p.click('#cambar [data-do=shutter]')
  await p.waitForFunction(() => !window.desk.prints.busy)
  assert.equal(await p.evaluate(() => window.desk.world.view), 1)
  await p.click('[data-do=latest]')
  await p.waitForFunction(() => window.desk.prints.lift.x > 0.95)
  await k('Escape')
  await p.waitForFunction(() => !window.desk.prints.focus)
  return m
}

export async function mobileLoad(p) {
  await p.tap('[data-do=view1]')
  await p.waitForFunction(() => !window.desk.world.moving)
  await p.tap('#cambar [data-do=power]')
  await waitState(p, 'power', 'OFF')
  await p.tap('nav [data-do=reload]')
  if (await p.locator('#reload-dialog[open]').count()) await p.tap('[data-roll=skip]')
  for (const name of ['pull', 'insert', 'close', 'wait', 'slide']) {
    await waitState(p, 'step', name)
    if (name === 'insert') await p.screenshot({ path: 'qa/out/test-mobile-swap.png' })
    if (name === 'slide') await p.touchscreen.tap(...(await point(p, 'slide')))
    else await p.tap('#load-step')
  }
  await waitState(p, 'step', 'idle')
  assert.ok(
    await p.evaluate(
      () =>
        window.desk.state.remaining === 10 && window.desk.state.power === 'ON' && window.desk.world.view === 1
    )
  )
}

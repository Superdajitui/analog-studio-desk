import * as T from 'three'
import { Spring, clamp, ease, lerp, lenses } from './config.js'
import { packSeat, packLevel, filmPlane, pullOut, freeEnd } from './film-bay.js'

const stages = {
  idle: 'CLOSED',
  opening: 'OPENING',
  pop: 'OPENING',
  pull: 'AWAITING_REMOVE',
  removing: 'AWAITING_REMOVE',
  offer: 'AWAITING_INSERT',
  insert: 'AWAITING_INSERT',
  seating: 'AWAITING_INSERT',
  close: 'CLOSING',
  closing: 'CLOSING',
  wait: 'DARK_SLIDE_PENDING',
  feeding: 'DARK_SLIDE_PENDING',
  slide: 'DARK_SLIDE_PENDING',
  take: 'DARK_SLIDE_PENDING',
  count: 'DARK_SLIDE_PENDING',
}
const slideStop = 1.266
const settle = (s, value) => {
  s.x = s.goal = value
  s.v = 0
}
const hint = {
  opening: 'OPENING BAY',
  pop: 'RELEASING PACK',
  pull: 'PULL PACK [R]',
  removing: 'REMOVING PACK',
  offer: 'FRESH PACK',
  insert: 'INSERT FRESH PACK [R]',
  seating: 'LOADING FILM',
  close: 'CLOSE BAY [R]',
  closing: 'CLOSING BAY',
  wait: 'POWER OFF · PRESS [P]',
  feeding: 'DARK SLIDE',
  slide: 'REMOVE DARK SLIDE [R]',
  take: 'DARK SLIDE',
  count: 'FILM COUNTER',
}

export function cameraMechanics(world, state, prints, sound, ui) {
  const { cam } = world,
    { bay, power, optics } = cam
  const { old, fresh, slide } = bay
  const initialPower = Number(state.power === 'ON')
  const middle = new Spring(initialPower, 17, 0.82),
    focus = new Spring(initialPower, 18, 0.77)
  const barrelDistance = new Spring(lenses[1].barrel, 18, 0.81)
  const ringDistance = new Spring(lenses[1].focus, 16, 0.79)
  const turn = new Spring(0, 19, 0.69)
  let zooming = 0
  function setLens(i) {
    if (i === state.lens || !lenses[i]) return
    const dir = Math.sign(i - state.lens)
    state.lens = i
    optics.engrave(i)
    const lens = lenses[i]
    if (state.power === 'OFF') {
      settle(barrelDistance, lens.barrel)
      settle(ringDistance, lens.focus)
      settle(turn, 0)
      return
    }
    barrelDistance.goal = lens.barrel
    ringDistance.goal = lens.focus
    turn.v = dir * 8.8
    zooming = 0.46
    if (state.power === 'ON') sound.zoom(dir)
  }
  const slider = new Spring(initialPower, 34, 0.68),
    lever = new Spring(0, 38, 0.67)
  const door = new Spring(0, 16, 0.87),
    travel = new Spring(0, 18, 0.85)
  let on = Boolean(initialPower),
    motion = 0,
    age = 0,
    breath = 0,
    phase = 'idle'
  let pendingPower = false,
    pendingReload = false,
    gripping = false,
    projection,
    amount = 0
  let startFraction = 0,
    lift = 0,
    grippedLift = 0
  const motorBusy = () => prints.busy || phase === 'feeding'
  function powerToggle() {
    if (motorBusy()) {
      pendingPower = !pendingPower
      ui.toast(pendingPower ? '出纸结束后切换电源' : '已取消电源切换', 1050)
      return
    }
    on = !on
    state.power = 'MOVING'
    motion = 0
    slider.goal = Number(on)
    if (on) middle.goal = 1
    else focus.goal = 0
    sound.motor(on ? 'extend' : 'retract')
  }
  function lens(dt) {
    if (pendingPower && !motorBusy()) {
      pendingPower = false
      powerToggle()
    }
    if (state.power === 'MOVING') {
      const from = motion
      motion += dt
      // Split the integration at engagement of the second cam track.
      const first = Math.max(0, Math.min(dt, 0.148 - from))
      middle.step(first)
      focus.step(first)
      if (motion >= 0.148) {
        middle.goal = focus.goal = Number(on)
        middle.step(dt - first)
        focus.step(dt - first)
      }
      if (motion >= 0.62) {
        state.power = on ? 'ON' : 'OFF'
        settle(middle, Number(on))
        settle(focus, Number(on))
        sound.foley('lock')
      }
    }
    if (zooming > 0) {
      zooming -= dt
      if (zooming <= 0) {
        if (state.power === 'ON') sound.foley('lock')
        for (const s of [turn, barrelDistance, ringDistance]) settle(s, s.goal)
      }
    }
    optics.mid.position.z = barrelDistance.step(dt) * middle.x
    optics.front.position.z = -0.098 + ringDistance.step(dt) * focus.x
    optics.front.rotation.z = ((1 - focus.x) * Math.PI) / 12 + turn.step(dt) * focus.x
    power.knob.position.x = (slider.step(dt) - 0.5) * 0.128
    const moving = state.power === 'MOVING'
    power.led.emissive.setHex(moving ? 0xf19c43 : 0x9ce195)
    power.led.emissiveIntensity = moving ? 0.38 + 1.3 * Math.sin(6 * motion) ** 2 : on ? 0.88 : 0
    power.led.color.setHex(moving ? 0x946436 : on ? 0x709572 : 0x2c2c2a)
  }
  function step(next) {
    phase = state.step = next
    state.bay = stages[next]
    age = 0
    if (next === 'idle') pendingReload = false
  }
  function reject(message) {
    cam.dry()
    sound.foley('dry')
    ui.toast(message, 1580)
    return false
  }
  function allowShot() {
    if (state.power === 'OFF') return reject('POWER OFF · PRESS [P]')
    if (state.power === 'MOVING') return reject('LENS MOVING')
    if (phase !== 'idle') return reject(hint[phase])
    if (!state.remaining) {
      breath = 1
      return reject('FILM EMPTY · PRESS [R]')
    }
    return true
  }
  function reload() {
    if (gripping) return
    if (prints.busy) {
      pendingReload = true
      ui.toast('相纸吐出后自动开舱')
      return
    }
    if (phase === 'wait') {
      ui.toast(state.power === 'OFF' ? '请按 P 开机，自动送出遮光卡' : '等待镜头就位')
      return
    }
    if (phase === 'count' || phase === 'take') return
    if (!['idle', 'pull', 'insert', 'close', 'slide'].includes(phase)) {
      pendingReload = true
      return
    }
    pendingReload = false
    startFraction = clamp(travel.x)
    settle(travel, 0)
    if (phase === 'idle') {
      ui.panel()
      old.mark(state.remaining)
      old.node.userData.title = state.remaining ? 'PULL FILM PACK' : 'PULL EMPTY PACK'
      old.node.position.set(0, packLevel, packSeat)
      old.node.rotation.x = 0
      old.fade(1)
      lever.goal = 1
      sound.foley('release')
      step('opening')
    } else if (phase === 'pull') {
      state.remaining = 0
      sound.foley('pull')
      step('removing')
    } else if (phase === 'insert') {
      grippedLift = lift
      if (0.61 * startFraction >= 0.54) sound.foley('insert')
      step('seating')
    } else if (phase === 'close') {
      door.goal = 0
      sound.foley('door')
      step('closing')
    } else if (phase === 'slide') {
      sound.foley('paper')
      step('take')
    }
  }

  // Drag distance is projected onto the physical extraction/insertion path,
  // including after the observer has orbited to the other side.
  function project(x, y, z) {
    const p = cam.root.localToWorld(new T.Vector3(x, y, z)).project(world.camera)
    return new T.Vector2(p.x * world.size.width * 0.5, -p.y * world.size.height * 0.5)
  }
  function begin(kind) {
    if (kind !== phase || !['pull', 'insert', 'slide'].includes(kind)) return false
    const into = kind === 'insert',
      card = kind === 'slide'
    const a = into
      ? project(-0.32, 0.5, freeEnd)
      : project(0, card ? filmPlane : packLevel, card ? slideStop : pullOut)
    projection = (into ? project(0, packLevel, 1) : project(0, card ? filmPlane : packLevel, freeEnd)).sub(a)
    if (projection.length() < 12) projection.set(0, into ? -44 : 44)
    amount = 0
    gripping = true
    return true
  }
  function drag(dx, dy) {
    if (!gripping) return
    amount = clamp((dx * projection.x + dy * projection.y) / projection.lengthSq())
    if (phase === 'slide') amount = Math.max(amount, clamp(Math.hypot(dx, dy) / 80))
    travel.goal = phase === 'insert' && amount > 0.62 ? 1 : amount
  }
  function release(cancelled = false, tap = false) {
    if (!gripping) return
    gripping = false
    const accepted = amount >= (phase === 'insert' ? 0.62 : phase === 'pull' ? 0.25 : 0.09)
    if (!cancelled && (tap || accepted)) reload()
    else travel.goal = 0
  }
  function placeFresh(t, float) {
    // Complete alignment outside the lip. Only then engage the rails.
    const a = 1 - ease(t / 0.54)
    fresh.node.position.set(
      -0.32 * a,
      packLevel + (0.296 + float) * a,
      freeEnd - (freeEnd - packSeat) * ease((t - 0.54) / 0.46)
    )
    fresh.node.rotation.x = 0.178 * a
    fresh.node.rotation.y = -0.082 * a
  }
  function update(dt) {
    age += dt
    breath = Math.max(0, breath - dt)
    lens(dt)
    if (pendingReload && !prints.busy && ['idle', 'pull', 'insert', 'close', 'slide'].includes(phase)) reload()
    bay.release.position.y = -0.016 - 0.019 * lever.step(dt)
    bay.release.position.z = 0.013 + 0.017 * lever.x
    bay.button.material.emissiveIntensity = 0.85 * Math.sin(Math.PI * breath) ** 2
    const hingeDt = phase === 'opening' ? clamp(age - 0.094, 0, dt) : dt
    if (phase === 'opening' && hingeDt > 0) door.goal = 1
    bay.hinge.rotation.x = (door.step(hingeDt) * 69 * Math.PI) / 180
    const a = clamp(travel.step(dt))
    switch (phase) {
      case 'opening':
        if (age >= 0.58) {
          settle(door, 1)
          step('pop')
          sound.foley('pull')
        }
        break
      case 'pop':
        old.node.position.z = lerp(packSeat, pullOut, ease(age / 0.427))
        if (age >= 0.427) step('pull')
        break
      case 'pull':
        old.node.position.z = lerp(pullOut, freeEnd, a)
        break
      case 'removing': {
        const t = ease((age - 0.352) / 0.46)
        old.node.position.set(
          -0.76 * t,
          packLevel + 0.39 * t,
          lerp(pullOut, freeEnd, lerp(startFraction, 1, ease(age / 0.352))) + 0.056 * t
        )
        old.node.rotation.x = 0.22 * t
        old.fade(1 - ease((t - 0.2) / 0.8))
        if (t === 1) {
          old.node.position.set(0, packLevel, packSeat)
          fresh.node.add(slide)
          slide.position.set(0, filmPlane - packLevel, 0.022)
          slide.rotation.set(0, 0, 0)
          bay.fadeSlide(0)
          step('offer')
        }
        break
      }
      case 'offer': {
        const t = ease(age / 0.484)
        placeFresh(0, (1 - t) * 0.127)
        fresh.node.position.x -= (1 - t) * 0.293
        fresh.fade(t)
        bay.fadeSlide(t)
        if (t === 1) step('insert')
        break
      }
      case 'insert':
        lift = Math.sin(age * 3.33) * 0.014
        bay.edge.emissiveIntensity = 0.085 + lift * 3
        placeFresh(0.61 * a, lift)
        break
      case 'seating': {
        // The first portion is the same path used for direct manipulation.
        const t = 0.61 * startFraction
        const duration = 0.916 - t * 0.64
        const fraction = lerp(t, 1, clamp(age / duration))
        const engagement = ((0.54 - t) * duration) / (1 - t)
        if (age >= engagement && age - dt < engagement) sound.foley('insert')
        placeFresh(fraction, grippedLift)
        bay.edge.emissiveIntensity = 0
        if (age >= duration) {
          sound.foley('seated')
          bay.hinge.userData.title = 'CLOSE DOOR [R]'
          step('close')
        }
        break
      }
      case 'close':
        fresh.node.position.z = packSeat + 0.011 * Math.exp(-19 * age) * Math.sin(59 * age)
        break
      case 'closing':
        fresh.node.position.z = packSeat
        if (age > 0.144) lever.goal = 0
        if (age >= 0.406) {
          settle(door, 0)
          sound.foley('closed')
          bay.hinge.userData.title = 'FILM LATCH [R]'
          // Commit the new pack only after the latch has closed.
          prints.clearPack()
          step('wait')
        }
        break
      case 'wait':
        if (state.power === 'ON') {
          cam.root.attach(slide)
          slide.position.set(0, filmPlane, packSeat + 0.022)
          sound.motor('slide')
          step('feeding')
        }
        break
      case 'feeding':
        slide.position.z = lerp(packSeat + 0.022, slideStop, ease(age / 0.841))
        if (age >= 0.841) step('slide')
        break
      case 'slide':
        slide.position.z = lerp(slideStop, freeEnd, a)
        break
      case 'take': {
        const t = ease((age - 0.25) / 0.324)
        slide.position.set(
          0.13 * t,
          filmPlane + 0.261 * t,
          lerp(slideStop, freeEnd, lerp(startFraction, 1, ease(age / 0.25))) + 0.153 * t
        )
        slide.rotation.x = 0.21 * t
        bay.fadeSlide(1 - t)
        if (t === 1) {
          fresh.fade(0)
          slide.position.set(0, filmPlane, packSeat)
          step('count')
        }
        break
      }
      case 'count': {
        const n = Math.min(10, Math.floor(age / 0.083))
        if (n !== state.remaining) sound.foley('ratchet')
        state.remaining = n
        if (age >= 0.992) {
          step('idle')
          ui.toast('装填完毕 · 10 / 10', 1300)
        }
        break
      }
    }
  }
  return {
    update,
    powerToggle,
    reload,
    allowShot,
    setLens,
    prepareFinder() {
      if (phase !== 'idle') return reject(hint[phase])
      if (prints.busy) {
        ui.toast('请等相纸完全吐出')
        return false
      }
      if (!on) powerToggle()
      return true
    },
    begin,
    drag,
    release,
    get moving() {
      return (
        zooming > 0 ||
        pendingReload ||
        pendingPower ||
        gripping ||
        breath > 0 ||
        state.power === 'MOVING' ||
        !['idle', 'pull', 'close', 'slide', 'wait'].includes(phase) ||
        (phase === 'wait' && state.power === 'ON')
      )
    },
  }
}

import * as T from 'three'
import { clamp, signed } from './config.js'

export function bindInput({ world, state, prints, ui, sound, dispatch, importFiles, mechanics, library }) {
  const el = world.renderer.domElement
  const point = new T.Vector2(),
    ray = new T.Raycaster()
  let pressed,
    hover,
    highlight,
    doubleAt = 0
  const cast = (x, y) => {
    point.set((x / world.size.width) * 2 - 1, 1 - (y / world.size.height) * 2)
    ray.setFromCamera(point, world.camera)
    const targets = prints.focus
      ? [prints.focus.root]
      : [world.cam.root, world.deck.root, ...prints.items.map((p) => p.root)]
    const hits = ray.intersectObjects(targets, true)
    for (const hit of hits) {
      let ancestor = hit.object
      while (ancestor && ancestor.visible) ancestor = ancestor.parent
      if (ancestor) continue
      let part = hit.object
      while (part && !part.userData.action) part = part.parent
      // Until the rollers take it, the dark slide is part of the fresh pack.
      if (part === world.cam.bay.slide && part.parent === world.cam.bay.fresh.node) part = part.parent
      if (
        part &&
        ['insert', 'pull', 'slide'].includes(part.userData.action) &&
        state.step !== part.userData.action
      )
        return null
      if (part)
        return { root: part, mesh: hit.object, action: part.userData.action, title: part.userData.title }
    }
    return null
  }
  const title = (hit) => {
    if (hit.action === 'tape' && state.open) return 'CHANGE TAPE  ·  点击换带'
    if (hit.action === 'camera' && !state.remaining && state.bay === 'CLOSED') return 'RELOAD  ·  装填胶片'
    if (hit.action === 'print' && prints.focus)
      return prints.focus.progress.value < 1 ? 'SHAKE TO DEVELOP' : 'DOUBLE CLICK  ·  翻面'
    if (hit.action === 'volume') return 'VOL  ' + Math.round(state.volume * 100) + '%  ·  拖动'
    if (hit.action === 'ev') return 'EV  ' + signed(state.ev) + '  ·  拖动'
    return hit.title
  }
  function clear() {
    if (highlight) {
      const { mesh, original } = highlight
      mesh.material.dispose()
      mesh.material = original
      highlight = null
    }
    hover = null
    ui.tip('')
    el.style.cursor = 'grab'
  }
  function over(e) {
    if (!e || e.buttons || e.pointerType !== 'mouse' || world.moving) return
    const hit = cast(e.clientX, e.clientY)
    if (hit?.root !== hover?.root) {
      clear()
      hover = hit
      if (
        hit &&
        !['camera', 'deck', 'print', 'tape', 'slide', 'insert', 'pull', 'power'].includes(hit.action)
      ) {
        const mesh = hit.mesh,
          original = mesh.material
        if (original.emissive) {
          mesh.material = original.clone()
          mesh.material.emissive.setHex(0x38230d)
          mesh.material.emissiveIntensity = 0.44
          highlight = { mesh, original }
        }
      }
    }
    if (!hit) return
    el.style.cursor = ['ev', 'volume'].includes(hit.action)
      ? 'ew-resize'
      : ['insert', 'pull', 'slide'].includes(hit.action)
        ? 'grab'
        : 'pointer'
    ui.tip(title(hit), e.clientX, e.clientY)
  }
  addEventListener('pointerdown', () => sound.unlock(), { capture: true })
  el.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0 || !e.isPrimary) return
      clear()
      if (library.visible) {
        library.close()
        e.stopImmediatePropagation()
        return
      }
      if (ui.active) {
        ui.panel()
        e.stopImmediatePropagation()
        return
      }
      const x = e.clientX,
        y = e.clientY
      const hit = cast(x, y)
      const kind = hit?.action
      const captured = !!prints.focus || (!!kind && !['camera', 'deck'].includes(kind))
      pressed = {
        id: e.pointerId,
        load: mechanics.begin(kind),
        hit,
        x,
        y,
        lastX: x,
        lastY: y,
        captured,
        distance: 0,
        ev: state.ev,
        vol: state.volume,
      }
      if (captured) {
        e.stopImmediatePropagation()
        el.setPointerCapture(e.pointerId)
        world.orbit.enabled = false
      }
      el.style.cursor = 'grabbing'
    },
    true
  )
  el.addEventListener('pointermove', (e) => {
    if (!pressed) {
      over(e)
      return
    }
    const p = pressed
    if (p.id !== e.pointerId) return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    p.distance = Math.max(p.distance, Math.hypot(dx, dy))
    if (p.load) mechanics.drag(dx, dy)
    const change = (dx - dy) / Math.min(184, world.size.width * 0.42)
    const kind = p.hit?.action
    if (kind === 'ev') state.ev = Math.round(clamp(p.ev + change * 2, -1, 1) * 10) / 10
    if (kind === 'volume') {
      state.volume = clamp(p.vol + change)
      sound.set(state.volume, state.muted)
    }
    if (kind === 'volume' || kind === 'ev') ui.tip(title(p.hit), e.clientX, e.clientY)
    if (prints.focus && kind === 'print')
      prints.drag(e.clientX - p.lastX, e.clientY - p.lastY, performance.now() / 1000)
    p.lastX = e.clientX
    p.lastY = e.clientY
  })
  const release = (e) => {
    if (!pressed || pressed.id !== e.pointerId) return
    const p = pressed
    pressed = null
    clear()
    if (p.captured && el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId)
    world.orbit.enabled = !prints.focus && !state.finder
    if (prints.focus) prints.release()
    if (p.load) return mechanics.release(e.type !== 'pointerup', p.distance <= 6)
    if (e.type !== 'pointerup' || p.distance > 6) return
    if (prints.focus) {
      const now = performance.now()
      if (!p.hit) dispatch('down')
      else if (now - doubleAt < 355) {
        dispatch('flip')
        doubleAt = 0
      } else doubleAt = now
      return
    }
    if (!p.hit) return
    if (p.hit.action === 'print') {
      if (!prints.pick(p.hit.root)) ui.toast('相纸正在吐出')
      doubleAt = 0
    } else if (!['ev', 'volume'].includes(p.hit.action)) dispatch(p.hit.action)
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(name, release)
  el.addEventListener('pointerleave', clear)
  el.addEventListener('wheel', clear, { passive: true })
  addEventListener('blur', () => {
    clear()
    pressed = null
    mechanics.release(true)
    prints.release()
    world.orbit.enabled = !prints.focus && !state.finder
  })
  const keys = {
    KeyS: 'shutter',
    KeyT: 'library',
    KeyV: 'finder',
    KeyL: 'lens',
    KeyP: 'power',
    KeyR: 'reload',
    Space: 'toggle',
    KeyE: 'eject',
    KeyM: 'mute',
    KeyX: 'stop',
    ArrowLeft: 'rew',
    ArrowRight: 'ff',
    Digit1: 'view0',
    Digit2: 'view1',
    Digit3: 'view2',
    Digit4: 'view3',
    Escape: 'escape',
  }
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    if (
      e.code !== 'Escape' &&
      (e.target?.isContentEditable || e.target?.closest?.('input,textarea,select,[contenteditable=true]'))
    )
      return
    const action = keys[e.code]
    if (!action || ((e.code === 'Space' || e.code === 'Enter') && e.target.tagName === 'BUTTON')) return
    e.preventDefault()
    if (!e.repeat) {
      sound.unlock()
      clear()
      dispatch(action)
    }
  })
  const files = (e) => e.dataTransfer?.types.includes('Files')
  addEventListener('dragover', (e) => {
    if (!files(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    ui.nodes.drop.hidden = false
  })
  addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) ui.nodes.drop.hidden = true
  })
  addEventListener('drop', (e) => {
    e.preventDefault()
    clear()
    ui.nodes.drop.hidden = true
    sound.unlock()
    if (e.dataTransfer.files.length) importFiles([...e.dataTransfer.files], true)
  })
  for (const file of [ui.nodes.picture, ui.nodes.music])
    file.addEventListener('change', () => {
      if (file.files.length) importFiles([...file.files])
      file.value = ''
    })
  return {
    cast,
    clear,
    get pressed() {
      return pressed
    },
  }
}

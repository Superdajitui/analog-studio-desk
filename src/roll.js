import { icon } from './hud.js'
import { pad, ease } from './config.js'
import { packExporter } from './export.js'
import { layer } from './motion.js'

const check =
  '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4.5 4.5L19 7"/></svg>'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const action = (id, title, glyph = '') =>
  '<button type="button" data-roll="' + id + '">' + glyph + '<span>' + title + '</span></button>'

export function contactSheet({ ui, prints, world, state, mechanics, dispatch, mechanism, library }) {
  const panel = ui.nodes.printbar,
    dialog = document.createElement('dialog')
  const exporter = packExporter()
  const selected = new Set(),
    cards = new Map()
  const q = (s) => panel.querySelector(s)
  const query = (id) => q('[data-roll="' + id + '"]')
  document.body.append(panel, dialog)
  panel.setAttribute('aria-label', '本卷成片')
  panel.innerHTML = `
    <div class="roll-head">
      <div><small>CONTACT SHEET &nbsp; / &nbsp; 70</small><h2 aria-live="polite"></h2></div>
      ${action('multi', '多选')}${action('close', '', icon('close'))}
    </div>
    <div class="roll-options" hidden>${action('all', '全选')}${action('ready', '仅选已显影')}<output></output></div>
    <div class="roll-empty">${icon('print')}<span>本卷已拍 0 / 10 张</span>${action('shoot', '按 S 拍摄', icon('shutter'))}${action('power', '按 P 开机', icon('power'))}</div>
    <div class="roll-grid"></div>
    <div class="roll-foot">${action('reload', '装填胶片', icon('reload'))}<div>${action('share', '系统分享 / 存相册', icon('upload'))}${action('save', '保存本卷', icon('download'))}</div></div>`
  dialog.id = 'reload-dialog'
  dialog.setAttribute('aria-labelledby', 'reload-title')
  dialog.setAttribute('aria-describedby', 'reload-text')
  dialog.innerHTML = `<div class="roll-dialog"><small>FORMA &nbsp; / &nbsp; NEW PACK</small>
  <h2 id="reload-title">更换相纸盒</h2>
  <p id="reload-text"></p><p id="reload-scope"></p>
  ${action('keep', '保存并重新装填', icon('download'))}
  ${action('skip', '不保存，直接装填')}${action('cancel', '取消')}</div>`
  const count = q('h2'),
    grid = q('.roll-grid'),
    empty = q('.roll-empty'),
    options = q('.roll-options')
  const save = query('save'),
    share = query('share'),
    multi = query('multi'),
    inspectSave = ui.nodes.inspection.querySelector('[data-do=export]')
  query('close').setAttribute('aria-label', '关闭成片面板')
  dialog.querySelector('[data-roll=cancel]').autofocus = true
  let open = false,
    selecting = false,
    busy = false,
    shareFiles = [],
    signature = '',
    lastTick = -1,
    closing = false
  const photos = (fallback = false) =>
    selecting && (!fallback || selected.size)
      ? prints.items.filter((p) => selected.has(p))
      : prints.items.slice()
  function reset() {
    selected.clear()
    selecting = false
    shareFiles = []
    signature = ''
    cards.clear()
    grid.replaceChildren()
    exporter.clear()
    prints.replacing = false
    refresh()
  }
  prints.onClear = reset
  function show(visible) {
    open = visible
    sync()
  }
  function sync() {
    const visible =
      open && !prints.focus && !state.finder && !library.visible && state.step === 'idle' && !ui.active
    if (visible === panel.classList.contains('is-open')) return
    layer(panel, visible)
    document.body.classList.toggle('roll-open', visible)
    if (visible) refresh()
  }
  function compose(p) {
    const b = document.createElement('button')
    b.dataset.do = 'print' + (p.id - 1)
    b.className = 'roll-card'
    b.innerHTML =
      '<span class="roll-paper"><canvas width="180" height="240"></canvas><span><b>' +
      pad(p.id) +
      '</b><time>' +
      p.meta.time +
      '</time></span></span><span class="roll-tick">' +
      check +
      '</span><span class="roll-state"></span>'
    b.setAttribute('aria-label', '相纸 ' + pad(p.id) + ' · ' + p.meta.time + ' · ' + p.meta.ev)
    const c = b.querySelector('canvas').getContext('2d')
    grid.append(b)
    cards.set(p, { b, c, label: b.querySelector('.roll-state'), last: -1 })
  }
  function draw() {
    for (const [p, card] of cards) {
      const { c, label } = card,
        step = Math.floor(p.progress.value * 100)
      if (card.last === step) continue
      card.last = step
      c.fillStyle = '#79847a'
      c.fillRect(0, 0, 180, 240)
      c.globalAlpha = ease(p.progress.value)
      c.drawImage(p.image.canvas, 0, 0, 180, 240)
      c.globalAlpha = 1
      label.textContent = p.done ? (step === 100 ? p.meta.ev : '显影 ' + step + '%') : '出纸中'
    }
  }
  function refresh() {
    const n = prints.items.length
    for (const p of prints.items) if (!cards.has(p)) compose(p)
    panel.classList.toggle('selecting', selecting)
    count.textContent = '本卷 ' + n + ' 张'
    empty.hidden = n > 0
    grid.hidden = !n
    grid.dataset.columns = n > 8 ? '5' : n > 6 ? '4' : '3'
    multi.hidden = !n
    multi.setAttribute('aria-pressed', String(selecting))
    multi.querySelector('span').textContent = selecting ? '完成' : '多选'
    options.hidden = !selecting
    query('all').querySelector('span').textContent = selected.size === n ? '取消全选' : '全选'
    options.querySelector('output').textContent = '已选 ' + selected.size + ' 张'
    for (const [p, { b }] of cards) {
      if (selecting) b.setAttribute('aria-pressed', String(selected.has(p)))
      else b.removeAttribute('aria-pressed')
    }
    const list = photos()
    save.querySelector('span').textContent = selecting ? '保存所选' : '保存本卷'
    save.disabled = busy || !list.length
    save.hidden = !n
    const key = list.map((p) => p.id).join(',')
    if (signature !== key) {
      signature = key
      shareFiles = []
      share.hidden = true
      if (exporter.supportsShare && list.length) {
        Promise.all(list.map(exporter.prepare))
          .then((files) => {
            if (signature !== key || !files.every(Boolean) || !exporter.canShare(files)) return
            shareFiles = files
            share.hidden = false
          })
          .catch(() => {})
      }
    } else share.hidden = !shareFiles.length
    draw()
  }
  async function download(list, button, after) {
    if (busy || !list.length) return
    busy = true
    button.dataset.job = 'saving'
    button.setAttribute('aria-busy', 'true')
    button.disabled = true
    let ok = false
    try {
      await exporter.save(list)
      button.dataset.job = 'saved'
      ok = true
      await wait(570)
    } catch {
      if (dialog.open)
        dialog.querySelector('#reload-scope').textContent = '保存失败，照片仍在。可取消后分批保存。'
      else ui.toast('保存失败，请重试或分批保存')
    } finally {
      button.removeAttribute('aria-busy')
      delete button.dataset.job
      button.disabled = busy = false
    }
    if (ok) after?.()
  }
  function start() {
    if (prints.focus) prints.putDown()
    prints.replacing = true
    show(false)
    if (world.view === 3 && !world.manual) world.setView(1)
    mechanism()
    mechanics.reload()
  }
  function request() {
    if (dialog.open || busy) return
    if (state.step !== 'idle' || prints.replacing) return mechanics.reload()
    library.close()
    ui.panel()
    const n = prints.items.length
    if (!n) return start()
    dialog.querySelector('#reload-text').textContent =
      '重新装填将清空当前这卷的 ' + n + ' 张成片（桌面与成片区都会移除），是否先保存照片？'
    const list = photos(true)
    dialog.querySelector('#reload-scope').textContent =
      (selected.size
        ? '仅保存已选 ' + list.length + ' 张，其余 ' + (n - list.length) + ' 张将移除'
        : '保存本卷全部 ' + n + ' 张') +
      ' · ' +
      (list.length > 1 ? 'ZIP' : 'PNG')
    dialog.showModal()
  }
  async function dismiss(proceed = false) {
    if (!dialog.open || busy || closing) return
    closing = true
    dialog.classList.add('leaving')
    await wait(matchMedia('(prefers-reduced-motion: reduce)').matches ? 55 : 165)
    dialog.close()
    dialog.classList.remove('leaving')
    closing = false
    if (proceed) start()
  }
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault()
    dismiss()
  })
  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b || busy || closing) return
    if (b.dataset.roll === 'keep') download(photos(true), b, () => dismiss(true))
    else dismiss(b.dataset.roll === 'skip')
  })
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b || busy) return
    b.blur()
    if (b.dataset.do) {
      const p = prints.items[Number(b.dataset.do.slice(5))]
      if (!p) return
      if (!selecting) return dispatch(b.dataset.do)
      if (selected.has(p)) selected.delete(p)
      else selected.add(p)
      return refresh()
    }
    switch (b.dataset.roll) {
      case 'close':
        return show(false)
      case 'power':
        return dispatch('power')
      case 'shoot':
        return dispatch('shutter')
      case 'reload':
        return dispatch('reload')
      case 'save':
        return download(photos(), b)
      case 'share': {
        if (!shareFiles.length) return
        const list = photos()
        try {
          navigator.share({ files: shareFiles }).catch((e) => {
            if (e.name !== 'AbortError') download(list, save)
          })
        } catch {
          download(list, save)
        }
        return
      }
      case 'multi':
        selecting = !selecting
        selected.clear()
        break
      case 'all': {
        const clear = selected.size === prints.items.length
        selected.clear()
        if (!clear) prints.items.forEach((p) => selected.add(p))
        break
      }
      case 'ready':
        selected.clear()
        prints.items.filter((p) => p.progress.value >= 1).forEach((p) => selected.add(p))
        break
    }
    refresh()
  })
  function update(ms) {
    sync()
    if (!panel.classList.contains('is-open')) return
    if (cards.size !== prints.items.length) refresh()
    if (!prints.items.length) {
      query('power').hidden = state.power !== 'OFF'
      query('shoot').hidden = state.power === 'OFF'
      query('shoot').disabled = state.power === 'MOVING'
    }
    if (ms - lastTick > 90 || prints.items.some((p) => p.progress.value === 1 && cards.get(p)?.last !== 100)) {
      draw()
      lastTick = ms
    }
  }
  return {
    show,
    request,
    dismiss,
    update,
    exportFocus() {
      if (prints.focus) return download([prints.focus], inspectSave)
    },
    get confirming() {
      return dialog.open
    },
    get visible() {
      return panel.classList.contains('is-open')
    },
  }
}

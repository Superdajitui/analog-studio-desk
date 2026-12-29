import { canvas, grain } from './textures.js'
import { pad, clock, frameNames, signed, themes, tapes, lenses, keyNames, keyLabels } from './config.js'

const paths = {
  finder: '<path d="M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4M8 12h8m-4-4v8"/>',
  switch:
    '<path d="M2 10a10 10 0 0 1 17-5l2 3m0-5v5h-5m6 6a10 10 0 0 1-17 5l-2-3m0 5v-5h5"/><circle cx="12" cy="12" r="3"/>',
  library: '<path d="M4 4h4v16H4zm7 0v16m3-16 4-1 4 16-4 1z"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20l-5 1zM13 7l4 4"/>',
  delete: '<path d="M3 6h18M6 6l1 15h10l1-15m-9 0V3h6v3m-5 4v7m4-7v7"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  star: '<path d="m12 3 2.8 5.8 6.5.9-4.7 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.7-4.5 6.5-.9z"/>',
  arrow: '<path d="M7 17 18 6M7 6h11v11"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  power: '<path d="M12 3v9M7 5.9a8.4 8.4 0 1 0 10 0"/>',
  camera:
    '<path d="M5 7h2l2-3h6l2 3h2q3 0 3 3v8q0 2-3 2H5q-3 0-3-2v-8q0-3 3-3Z"/><circle cx="12" cy="13" r="4"/><path d="M18.5 10h.1"/>',
  tape: '<rect x="2" y="5" width="20" height="14" rx="3"/><circle cx="8" cy="11" r="2.1"/><circle cx="16" cy="11" r="2.1"/><path d="m6 19 2-3h8l2 3"/>',
  print:
    '<g transform="rotate(9 12 12)"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M4 17h16M8 6h8v7H8Z" /></g>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 14v5q0 2 2 2h12q2 0 2-2v-5"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16m10-16v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/>',
  reload: '<path d="M20 11A8 8 0 1 0 18 18M20 5v6h-6"/><path d="M12 9v6m-3-3h6"/>',
  sun: '<circle cx="12" cy="12" r="4.4"/><path d="M12 1.5v2M12 20.5v2M1.5 12h2m17 0h2M4.5 4.5l1.5 1.5m12 12 1.5 1.5m0-15L18 6M6 18l-1.5 1.5"/>',
  moon: '<path d="M19.9 15.7A9 9 0 0 1 8.3 4.1a9 9 0 1 0 11.6 11.6Z"/>',
  dusk: '<path d="M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 3v3M3 7l2 2m16-2-2 2"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2.24C12.8 12 12 12.4 12 14m0 3h.01"/>',
  orbit:
    '<path d="M16 6.5c3.8.85 6 2.4 6 5.5s-4.48 6-10 6S2 15.31 2 12s4.48-6 10-6m-2.5-2.5L12 6 9.5 8.5"/><circle cx="12" cy="12" r="1"/>',
  flip: '<path d="M12 2v3m0 6v2m0 6v3M9 7 3 5v14l6-2zm6 0 6-2v14l-6-2Z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  back: '<path d="m10 5-6 6 6 6M4 11h11c4 0 6 3 6 7"/>',
  shutter: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.4" fill="currentColor" stroke="none"/>',
  play: '<path fill="currentColor" stroke="none" d="M6 3v18l15-9Z"/>',
  stop: '<rect fill="currentColor" x="6" y="6" width="12" height="12" rx="1"/>',
  pause: '<path stroke-width="4" stroke-linecap="butt" d="M8 5v14m8-14v14"/>',
  rew: '<path fill="currentColor" stroke="none" d="M12 5V19L2 12Zm10 0V19L12 12Z"/>',
  ff: '<path fill="currentColor" stroke="none" d="M2 5V19L12 12Zm10 0V19L22 12Z"/>',
  eject: '<path d="M4 18.5h16"/><path fill="currentColor" d="M12 5 4 14h16Z"/>',
  music:
    '<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="17" rx="3" ry="2.5"/><ellipse cx="18" cy="15" rx="3" ry="2.5"/>',
}
export const icon = (id) =>
  '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  paths[id] +
  '</svg>'
const btn = (action, contents, tip = '', cls = '') =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  action +
  '" ' +
  (tip ? 'data-tip="' + tip + '" aria-label="' + tip + '"' : '') +
  '>' +
  contents +
  '</button>'
const key = (k) => '<kbd>' + k + '</kbd>'
const viewNames = ['全景', '拍立得', '卡带机', '成片']
const shortcuts = [
  ['拍摄相纸', 'S'],
  ['相机电源', 'P'],
  ['换片下一步', 'R'],
  ['播放 / 暂停', 'Space'],
  ['后退 / 快进', '←   →'],
  ['停止', 'X'],
  ['磁带舱门', 'E'],
  ['镜头切换', '1 – 4'],
  ['全局静音', 'M'],
  ['取景器', 'V'],
  ['切换焦段', 'L'],
  ['磁带库', 'T'],
  ['退出检视', 'Esc'],
]
const promptText = {
  opening: '打开片舱',
  pop: '弹出片盒',
  pull: '抽出旧片盒',
  removing: '回收旧盒',
  offer: '取出新片盒',
  insert: '装入新片盒',
  seating: '推入片盒',
  close: '合上舱门',
  closing: '合上舱门',
  wait: '开机出卡',
  feeding: '送出遮光卡',
  slide: '取下遮光卡',
  take: '取下遮光卡',
  count: '计数器归位',
}
const views = viewNames
  .map((name, i) =>
    btn(
      'view' + i,
      icon(['grid', 'camera', 'tape', 'print'][i]) + '<span>' + name + '</span>' + key(i + 1),
      '',
      'view'
    )
  )
  .join('')
const transport = keyNames
  .map((name, i) =>
    btn(name, icon(name), keyLabels[i] + [' · Space', ' · Space', ' · ←', ' · →', ' · X', ' · E'][i])
  )
  .join('')
const div = '<span class="divider"></span>'
const make = (name, contents, cls = '') =>
  '<section class="panel glass ' + cls + '" id="' + name + '" hidden>' + contents + '</section>'
function text(el, value) {
  if (el.textContent !== value) el.textContent = value
}

export function hud(root, frames, dispatch) {
  const q = (sel) => root.querySelector(sel)
  root.innerHTML =
    '<div class="vignette"></div><div class="grain"></div>' +
    '<header><div class="title"><i class="mark"><b></b><b></b><b></b><b></b></i><strong>ANALOG DESK</strong><span>— 01/02</span></div>' +
    '<div class="row film-line">' +
    icon('film') +
    '<span id="remain"></span><i></i><span id="ev"></span><i></i>' +
    btn('roll', '<span id="pack-count"></span>', '', 'pack-count') +
    '</div>' +
    '<div class="row">' +
    icon('tape') +
    '<span id="time"></span><i></i><span id="song"></span></div>' +
    '<button type="button" class="row" id="camera-state" data-do="power" aria-label="切换相机电源 · P">' +
    icon('power') +
    '<span id="power"></span><i></i><span id="bay"></span></button>' +
    '<button type="button" id="load-step" hidden aria-live="polite" class="glass"></button></header>' +
    btn(
      'source',
      '<div class="frame-info"><small id="frame-no"></small><span><span id="frame-name"></span>' +
        icon('down') +
        '</span></div><span class="stack"><canvas width="114" height="152"></canvas></span>',
      '',
      'source'
    ) +
    '<div class="actions" id="actions">' +
    btn('power', icon('power') + '开机' + key('P'), '', 'take') +
    btn('toggle', icon('play') + '播放' + key('Space'), '', 'listen') +
    '</div>' +
    '<div class="bottom"><div class="hint">' +
    icon('orbit') +
    '<span>拖动旋转&nbsp;&nbsp;·&nbsp;&nbsp;滚轮缩放</span></div>' +
    '<nav class="glass">' +
    views +
    div +
    btn('finder', icon('finder') + '<span>取景器</span>', '取景器 · V', 'nav-extra') +
    btn('image', icon('upload'), '上传照片') +
    btn('reload', icon('reload'), '装填胶片 · R') +
    div +
    btn('library', icon('library') + '<span>磁带库</span>', '磁带库 · T', 'nav-extra') +
    btn('light', icon('sun'), '切换布光') +
    btn('mute', icon('sound'), '静音 · M') +
    '</nav>' +
    btn('help', icon('help') + '<span>操作指南</span>', '', 'help') +
    '</div>' +
    '<div class="context glass" hidden id="deckbar">' +
    transport +
    div +
    btn('audio', icon('music'), '导入音频') +
    '</div>' +
    '<div class="context glass" hidden id="cambar">' +
    btn('power', icon('power'), '相机电源 · P') +
    div +
    btn('shutter', '<i class="dot"></i>拍摄' + key('S')) +
    div +
    btn('lens', '<span id="lens-label"></span>', '切换焦段 · L') +
    btn('source', icon('camera') + '<span>画面来源</span>', '画面来源') +
    btn('latest', icon('print') + '<span>最近成片</span>', '最近成片') +
    '</div>' +
    '<aside class="glass" hidden id="printbar"></aside>' +
    '<div class="context glass" id="inspection" hidden>' +
    btn('flip', icon('flip') + '翻面') +
    btn('export', icon('download') + '导出 PNG') +
    div +
    btn('down', icon('back') + '放回桌面') +
    '</div>' +
    '<div id="develop" hidden></div>' +
    make(
      'source',
      '<div class="head">画面来源' +
        btn('dismiss', icon('close')) +
        '</div><div class="gallery">' +
        frames
          .map((f, i) =>
            btn('frame' + i, '<canvas width="270" height="270"></canvas><span>' + frameNames[i] + '</span>')
          )
          .join('') +
        '</div><div class="choice">' +
        btn('image', icon('upload') + '本地照片') +
        btn('webcam', icon('camera') + '实时取景') +
        '</div><video muted autoplay playsinline hidden></video>'
    ) +
    make(
      'light',
      themes
        .map((v, i) =>
          btn('theme' + i, icon(['sun', 'moon', 'dusk'][i]) + v.title + '<small>' + v.id + '</small>')
        )
        .join('')
    ) +
    make(
      'help',
      '<div class="head">操作指南' +
        btn('dismiss', icon('close')) +
        '</div><div class="help-content"><div class="help-grid">' +
        shortcuts.map(([n, k]) => '<div>' + n + key(k) + '</div>').join('') +
        '</div><p>拖动桌面旋转，滚轮或双指缩放。点机身看特写。黑白拨轮调曝光，金属旋钮调音量。</p><p>右上角选画面。点相纸放大，左右摇动加速显影，双击翻面。按 4 多选并打包保存成片。</p><p>按 P 开关机。按 R 或点按部件开舱、抽旧盒、装新盒、合舱、取遮光卡。合舱会清空上一卷。</p><p>点取景窗，拖动画面构图，点银色镜环切换焦段。弹舱后点磁带换带，或到磁带库导入音乐、收藏链接。</p></div><div class="choice">' +
        btn('image', icon('upload') + '导入照片') +
        btn('audio', icon('music') + '导入音频') +
        '</div>'
    ) +
    '<div id="tip" hidden></div><div id="notice" role="status" aria-live="polite" hidden></div>' +
    '<div id="drop" hidden>松开以导入照片或音乐</div>' +
    '<input hidden type="file" id="picture" accept="image/*"><input hidden type="file" id="music" multiple accept="audio/*,.m4a,.wav,.mp3,.ogg,.flac,.ncm,.qmc0,.qmc3,.qmcflac,.kgm,.kgma,.mgg,.mflac">'
  const gr = canvas(226)
  gr.fillStyle = '#7e7e7e'
  gr.fillRect(0, 0, 226, 226)
  grain(gr, 97)
  q('.grain').style.backgroundImage = 'url(' + gr.canvas.toDataURL() + ')'
  const preview = q('.stack canvas').getContext('2d')
  const gallery = [...root.querySelectorAll('.gallery canvas')]
  frames.forEach((f, i) => gallery[i].getContext('2d').drawImage(f, 0, 0, 270, 270))
  let current = '',
    lightTimer,
    timer,
    previous = {}
  const panels = [...root.querySelectorAll('.panel')]
  const nodes = Object.fromEntries([...root.querySelectorAll('[id]')].map((el) => [el.id, el]))
  document.body.append(nodes.notice)
  const tabs = [...root.querySelectorAll('.view')]
  const latest = q('[data-do=latest]'),
    power = q('#cambar [data-do=power]'),
    loadStep = nodes['load-step']
  const listen = q('.listen'),
    light = q('nav [data-do=light]'),
    mute = q('nav [data-do=mute]')
  function panel(name = '') {
    clearTimeout(lightTimer)
    current = current === name ? '' : name
    panels.forEach((n) => {
      n.hidden = n.id !== current
    })
    root.classList.toggle('panel-open', !!current)
    if (current) nodes.notice.hidden = true
  }
  function showSource(id, src, name) {
    text(nodes['frame-no'], id >= 0 ? 'FRAME ' + pad(id + 1) + ' / 04' : id === -1 ? 'LOCAL FILE' : 'LIVE VIEW')
    text(nodes['frame-name'], name)
    gallery.forEach((g, i) => g.parentNode.classList.toggle('chosen', i === id))
    preview.drawImage(src, 0, 0, preview.canvas.width, preview.canvas.height)
  }
  showSource(0, frames[0], frameNames[0])
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    b.blur()
    const id = b.dataset.do
    if (id?.startsWith('theme')) {
      dispatch(id)
      clearTimeout(lightTimer)
      lightTimer = setTimeout(() => {
        if (current === 'light') panel()
      }, 470)
      return
    }
    if (['light', 'source', 'help'].includes(id)) {
      panel(id)
      return
    }
    panel()
    if (id !== 'dismiss') dispatch(id)
  })
  function toast(message, ms = 2300) {
    text(nodes.notice, message)
    nodes.notice.hidden = false
    clearTimeout(timer)
    timer = setTimeout(() => (nodes.notice.hidden = true), ms)
  }
  function tip(name, x, y) {
    nodes.tip.hidden = !name
    if (!name) return
    text(nodes.tip, name)
    nodes.tip.style.left = clampPx(x + 15, root.clientWidth - nodes.tip.offsetWidth - 10) + 'px'
    nodes.tip.style.top = clampPx(y + 17, root.clientHeight - 48) + 'px'
  }
  const update = (s, prints, world) => {
    const t = tapes[s.tape],
      playing = s.mode === 'play',
      inspect = !!prints.focus
    text(nodes.remain, 'FILM ' + pad(s.remaining) + '/10')
    text(nodes.ev, 'EV ' + signed(s.ev))
    text(nodes['pack-count'], '本卷 ' + prints.items.length + ' 张')
    if (s.step !== previous.step || s.power !== previous.power) {
      text(nodes.power, 'CAM ' + s.power)
      text(
        nodes.bay,
        s.bay === 'CLOSED' ? 'BAY CLOSED' : s.bay === 'DARK_SLIDE_PENDING' ? 'DARK SLIDE' : 'BAY OPEN'
      )
      power.setAttribute('aria-pressed', String(s.power === 'ON'))
      nodes['camera-state'].setAttribute('aria-pressed', String(s.power === 'ON'))
      const seekPower = s.step === 'wait' && s.power === 'OFF'
      const action = seekPower ? 'power' : 'reload'
      const ready = seekPower || ['pull', 'insert', 'close', 'slide'].includes(s.step)
      loadStep.hidden = s.step === 'idle'
      loadStep.dataset.do = action
      loadStep.disabled = !ready
      if (!loadStep.hidden)
        loadStep.innerHTML =
          icon(seekPower ? 'power' : 'film') +
          (s.step === 'wait' && !seekPower ? '等待开机' : promptText[s.step]) +
          (ready ? key(seekPower ? 'P' : 'R') : '')
    }
    if (previous.ev !== s.ev)
      preview.canvas.style.filter =
        'brightness(' + 2 ** (s.ev * 0.7) + ') sepia(' + Math.max(0, s.ev * 0.18) + ')'
    text(nodes.time, 'TAPE ' + clock(s.time))
    text(nodes.song, (t.external ? '外链 · ' : '') + t.name)
    text(nodes['lens-label'], lenses[s.lens].mm + 'mm')
    if (t.external) text(nodes.time, 'LINK  ·  模拟')
    if (previous.theme !== s.theme) {
      light.innerHTML = icon(['sun', 'moon', 'dusk'][s.theme])
      document.body.classList.toggle('dark', s.theme === 1)
      const tint = ['#EAE6DF', '#151514', '#2A2320'][s.theme]
      document.querySelector('meta[name="theme-color"]').content = tint
      document.documentElement.style.backgroundColor = tint
      Array.from(nodes.light.querySelectorAll('button')).forEach((el, i) =>
        el.classList.toggle('chosen', s.theme === i)
      )
    }
    if (previous.muted !== s.muted) {
      mute.innerHTML = icon(s.muted ? 'mute' : 'sound')
      if (previous.muted !== undefined) mute.firstElementChild.classList.add('icon-switch')
      mute.setAttribute('aria-pressed', String(s.muted))
      mute.dataset.tip = s.muted ? '取消静音 · M' : '静音 · M'
      mute.setAttribute('aria-label', mute.dataset.tip)
    }
    if (previous.mode !== s.mode) {
      listen.innerHTML = icon(playing ? 'pause' : 'play') + (playing ? '暂停' : '播放') + key('Space')
      for (const el of nodes.deckbar.querySelectorAll('button'))
        el.classList.toggle('locked', el.dataset.do === s.mode && s.mode !== 'stop')
    }
    tabs.forEach((el, i) => {
      if (previous.view !== world.view) el.setAttribute('aria-pressed', String(i === world.view))
    })
    if (inspect !== previous.inspect) root.classList.toggle('inspecting', inspect)
    if (world.view !== previous.view) {
      root.classList.toggle('staging', world.view === 3)
      root.classList.toggle('close-view', world.view === 1 || world.view === 2)
    }
    nodes.inspection.hidden = !inspect
    nodes.develop.hidden = !inspect
    if (inspect) {
      const p = prints.focus
      text(
        nodes.develop,
        p.progress.value < 1
          ? '显影 ' + Math.floor(p.progress.value * 100) + '%   ·   左右轻摇加速'
          : '拖动旋转   ·   双击翻面'
      )
    }
    const show = world.view === 0 && !world.manual && !world.moving && !inspect
    nodes.actions.hidden = !show
    const take = nodes.actions.firstElementChild
    if (s.power !== previous.power) {
      const off = s.power === 'OFF'
      take.dataset.do = off ? 'power' : 'shutter'
      take.disabled = s.power === 'MOVING'
      take.innerHTML = off ? icon('power') + '开机' + key('P') : '<i class="dot"></i>拍摄' + key('S')
    }
    take.hidden = s.step !== 'idle'
    nodes.actions.classList.toggle('printed', prints.items.length > 0)
    if (show) {
      const scale = Math.min(world.size.height / 900, world.size.width / 1200)
      const a = clampPx(world.size.width * 0.5 - 310 * scale, world.size.width * 0.5 - 70)
      const b = Math.min(world.size.width - 68, world.size.width * 0.5 + 316 * scale)
      take.style.left = a + 'px'
      listen.style.left = b + 'px'
    }
    nodes.cambar.hidden = world.view !== 1 || inspect || s.step !== 'idle' || prints.busy
    nodes.deckbar.hidden = world.view !== 2 || inspect
    latest.hidden = !prints.items.at(-1)?.done
    previous = {
      view: world.view,
      step: s.step,
      power: s.power,
      ev: s.ev,
      mode: s.mode,
      theme: s.theme,
      muted: s.muted,
      inspect,
    }
  }
  return {
    update,
    toast,
    tip,
    panel,
    showSource,
    nodes,
    preview,
    video: q('video'),
    get active() {
      return current
    },
  }
}
function clampPx(v, max) {
  return Math.max(8, Math.min(v, max))
}

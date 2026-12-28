import { layer } from './motion.js'
import { icon } from './hud.js'
import { tapes, pad, clock } from './config.js'
import {
  platforms,
  encrypted,
  standard,
  splitTitle,
  songID,
  parseShare,
  newTape,
  styleTape,
} from './tape-store.js'

const clean = (s) =>
  String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\\s·,，/]+/g, '')
const labels = {
  all: '全部',
  builtin: '内置',
  netease: '网易云',
  qq: 'QQ音乐',
  kugou: '酷狗',
  local: '本地 / 其他',
}
const options = Object.entries(platforms)
  .filter(([k]) => k !== 'builtin')
  .map(([k, v]) => '<option value="' + k + '">' + v.name + '</option>')
  .join('')
const encryptedMessage =
  '检测到平台加密缓存格式（.ncm / .qmc / .kgm 等），浏览器无法直接解码播放。请导入已转换的标准音频（.mp3 / .flac / .wav / .m4a），或选择「分享链接」先生成专属收藏磁带。'
function glyph(action, title, art = action) {
  return (
    '<button data-cmd="' +
    action +
    '" aria-label="' +
    title +
    '" title="' +
    title +
    '">' +
    icon(art) +
    '</button>'
  )
}
const formMarkup = `
 <div class="lib-fields">
   <label>歌名<input name="title" required maxlength="140" placeholder="输入歌名"></label>
   <label>歌手<input name="artist" maxlength="100" placeholder="可选"></label>
   <label>来源<select name="platform">${options}</select></label>
   <label>备注标签<input name="tag" maxlength="100" placeholder="如 通勤、爵士"></label>
 </div>`

export function createLibrary({ store, state, sound, ui, loadTape, unload, world, mechanism }) {
  const root = document.createElement('aside')
  root.id = 'library'
  root.className = 'glass'
  root.hidden = true
  root.setAttribute('aria-label', '磁带库')
  root.innerHTML = `
  <div class="lib-head"><div><small>FORMA  /  T–02</small><h2>磁带库</h2></div>
    <button data-cmd="files" class="lib-accent">${icon('music')}导入音乐</button>${glyph('close', '收起磁带库')}
  </div>
  <div class="lib-tabs" hidden>
   <button data-cmd="list">${icon('back')} 曲库</button>
   <button data-cmd="files">标准音频</button><button data-cmd="share">分享链接</button><button data-cmd="cache">加密缓存</button>
  </div>
  <div class="lib-note" role="status" hidden></div>
  <section data-section="list">
    <label class="lib-search">${icon('search')}<input type="search" id="lib-query" placeholder="搜索歌名、歌手或标签" aria-label="搜索磁带"></label>
    <div class="lib-chips">${Object.entries(labels)
      .map(([k, v]) => '<button data-filter="' + k + '">' + v + ' <b></b></button>')
      .join('')}</div>
    <div class="lib-order"><select id="lib-status" aria-label="筛选状态"><option value="all">全部状态</option><option value="favorite">★ 收藏</option><option value="direct">可直放音频</option><option value="link">外链卡片</option></select>
     <span id="lib-total"></span><select id="lib-sort" aria-label="排序"><option value="added">最近添加</option><option value="name">按歌名</option><option value="duration">时长降序</option></select>
    </div>
    <div class="lib-results"></div>
  </section>
  <section data-section="files" hidden>
    <button class="lib-choose" data-cmd="pick">${icon('upload')} 选择音频或拖到桌面<small>MP3  ·  FLAC  ·  WAV  ·  M4A  ·  OGG</small></button>
    <p>支持多选。音频与标签仅保存在此浏览器，清除站点数据会移除收藏。</p>
    <div class="lib-drafts"></div>
  </section>
  <section data-section="share" hidden>
    <label class="lib-text">分享文案、口令或链接<textarea id="lib-share" rows="3" placeholder="粘贴网易云音乐、QQ音乐、酷狗等分享内容"></textarea></label>
    <p id="lib-detected"></p>
    <form id="lib-add">${formMarkup}<button class="lib-accent">制作收藏磁带</button></form>
    <p>只保存分享信息。可打开原平台，或为卡片绑定一份你拥有的音频。</p>
  </section>
  <section data-section="cache" hidden><h3>加密缓存</h3><p>${encryptedMessage}</p>
   <button class="lib-accent" data-cmd="share">用分享链接建带</button></section>
  <section data-section="edit" hidden>
    <button data-cmd="list">${icon('back')} 返回曲库</button>
    <form id="lib-edit">${formMarkup}<button class="lib-accent">保存修改</button></form>
  </section>
  <div class="lib-footer"><span></span><button data-cmd="current">当前磁带 ${icon('tape')}</button></div>
  <input id="lib-bind" type="file" hidden accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg">`
  document.body.append(root)
  const q = (s) => root.querySelector(s)
  const results = q('.lib-results'),
    drafts = q('.lib-drafts'),
    query = q('#lib-query'),
    status = q('#lib-status'),
    sort = q('#lib-sort')
  const share = q('#lib-share'),
    add = q('#lib-add'),
    edit = q('#lib-edit'),
    attach = q('#lib-bind'),
    note = q('.lib-note')
  let filter = 'all',
    page = 'list',
    editing,
    binding,
    expanded,
    removing,
    player,
    link = '',
    jobs = Promise.resolve()
  const say = (msg) => {
    note.textContent = msg
    note.hidden = !msg
  }
  const setFields = (form, t) => {
    for (const [key, value] of Object.entries({
      title: t.name,
      artist: t.artist,
      platform: t.platform,
      tag: t.tag,
    }))
      form.querySelector('[name=' + key + ']').value = value || ''
  }
  function values(form) {
    const get = (k) => form.querySelector('[name=' + k + ']').value.trim()
    return { name: get('title'), artist: get('artist'), platform: get('platform'), tag: get('tag') }
  }
  function card(t, index) {
    const row = document.createElement('article')
    row.dataset.id = t.id
    row.className = 'lib-item'
    row.classList.toggle('loaded', t === tapes[state.tape])
    row.style.setProperty('--tint', t.bands[0])
    row.style.setProperty('--stripe2', t.bands[1])
    row.style.setProperty('--stripe3', t.bands[2])
    row.innerHTML = `
    <div class="lib-track">
    <button class="lib-load" data-cmd="load" title="装入卡带机">
      <span class="lib-mini"><b></b><i></i></span>
      <span class="lib-caption"><strong></strong><span></span><small></small></span>
    </button>
    <div class="lib-tools">${glyph('star', t.favorite ? '取消收藏' : '收藏')}${t.builtin ? '' : glyph('edit', '编辑') + glyph('delete', '删除')}</div>
    </div>`
    row.querySelector('.lib-mini b').textContent = 'A   ' + (t.mark || 'C-60')
    row.querySelector('strong').textContent = t.name
    const who = t.artist || (t.external ? '外链收藏' : '本地音频')
    row.querySelector('.lib-caption>span').textContent = who + (t.tag ? ' · ' + t.tag : '')
    row.querySelector('.lib-caption small').textContent =
      pad(index + 1) +
      '    ' +
      labels[t.platform] +
      '  /  ' +
      (t.external ? '外链卡片' : clock(t.duration) + ' 直放')
    row.querySelector('[data-cmd=star]').setAttribute('aria-pressed', String(!!t.favorite))
    if (t.external || t.url) {
      const extra = document.createElement('div')
      extra.className = 'lib-links'
      if (t.url) {
        const a = document.createElement('a')
        a.href = t.url
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        a.textContent = '打开原链接 ↗'
        a.title = t.url
        extra.append(a)
      }
      if (songID(t.url)) extra.insertAdjacentHTML('beforeend', '<button data-cmd="listen">官方试听</button>')
      if (t.external) extra.insertAdjacentHTML('beforeend', '<button data-cmd="bind">绑定本地音频</button>')
      row.append(extra)
      if (t.url) {
        const url = document.createElement('small')
        url.textContent = t.url
        url.className = 'lib-url'
        row.append(url)
      }
    }
    if (t === removing)
      row.insertAdjacentHTML(
        'beforeend',
        '<div class="lib-confirm">从本机删除这盒磁带？<button data-cmd="cancel">取消</button><button data-cmd="erase">确认删除</button></div>'
      )
    return row
  }
  function collapsePlayer() {
    player?.remove()
    player = null
    expanded = null
    const b = q('[data-cmd=listen][aria-expanded=true]')
    if (b) {
      b.textContent = '官方试听'
      b.setAttribute('aria-expanded', 'false')
    }
  }
  function listen(t, el) {
    const close = expanded === t
    collapsePlayer()
    if (close) return
    const id = songID(t.url)
    if (!id) return
    if (state.mode === 'play' && !tapes[state.tape].external) ui.toast('内嵌试听独立播放，请按空格暂停桌面音乐')
    expanded = t
    player = document.createElement('div')
    player.className = 'lib-player'
    player.innerHTML =
      '<p>网易云官方播放器 · 请在下方点播放。部分 VIP、版权曲目或网络环境无法试听，可打开原链接。音量和暂停由播放器独立控制。</p>'
    const frame = document.createElement('iframe')
    frame.title = '网易云音乐官方试听'
    frame.src = 'https://music.163.com/outchain/player?type=2&id=' + id + '&auto=0&height=66'
    frame.referrerPolicy = 'no-referrer'
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox')
    player.append(frame)
    el.closest('article').append(player)
    el.setAttribute('aria-expanded', 'true')
    el.textContent = '收起试听'
    player.scrollIntoView({ block: 'nearest' })
  }
  function sync() {
    q('.lib-footer span').textContent = 'IN DECK    /    ' + tapes[state.tape].name
    for (const row of results.children) row.classList.toggle('loaded', row.dataset.id === tapes[state.tape].id)
  }
  function render() {
    if (page !== 'list') return
    collapsePlayer()
    const terms = query.value.trim().split(/\s+/).map(clean)
    const found = tapes.filter((t) => {
      if (
        (status.value === 'favorite' && !t.favorite) ||
        (status.value === 'link' && !t.external) ||
        (status.value === 'direct' && t.external)
      )
        return false
      const hay = clean([t.name, t.artist, t.tag, labels[t.platform]].join(' '))
      return terms.every((part) => hay.includes(part))
    })
    for (const b of root.querySelectorAll('[data-filter]')) {
      const key = b.dataset.filter
      b.setAttribute('aria-pressed', String(key === filter))
      b.querySelector('b').textContent =
        key === 'all' ? found.length : found.filter((t) => t.platform === key).length
    }
    const rows = found.filter((t) => filter === 'all' || filter === t.platform)
    rows.sort((a, b) =>
      sort.value === 'name'
        ? a.name.localeCompare(b.name, 'zh-Hans-CN')
        : sort.value === 'duration'
          ? b.duration - a.duration
          : b.added - a.added
    )
    q('#lib-total').textContent = rows.length + ' 盒'
    const cards = rows.map((t) => card(t, tapes.indexOf(t)))
    results.replaceChildren(...cards)
    if (!cards.length)
      results.innerHTML =
        '<div class="lib-empty">没有匹配的磁带<button data-cmd="reset">清除筛选</button></div>'
    sync()
  }
  function open(next = 'list', msg = '') {
    ui.panel()
    layer(root, true)
    document.body.classList.add('library-open')
    page = next
    removing = null
    collapsePlayer()
    for (const section of root.querySelectorAll('[data-section]'))
      section.hidden = section.dataset.section !== next
    q('.lib-tabs').hidden = next === 'list' || next === 'edit'
    q('.lib-head [data-cmd=files]').hidden = next !== 'list'
    for (const b of q('.lib-tabs').children) b.setAttribute('aria-pressed', String(b.dataset.cmd === page))
    say(msg)
    sync()
    render()
  }
  function close() {
    if (!root.classList.contains('is-open')) return
    root.querySelector(':focus')?.blur()
    collapsePlayer()
    layer(root, false)
    document.body.classList.remove('library-open')
  }
  function reset() {
    query.value = ''
    status.value = filter = 'all'
    render()
  }
  function refresh(t) {
    if (t === tapes[state.tape]) world.deck.media.change(t)
    mechanism()
    render()
  }
  async function save(t) {
    if (!tapes.includes(t)) {
      t.added = Math.max(t.added, (tapes.at(-1)?.added || 0) + 1)
      tapes.push(t)
    }
    await store.write(t)
    refresh(t)
  }
  async function erase(t) {
    if (!t || t.builtin) return
    if (!(await store.write(t, true)) && store.available) return
    const i = tapes.indexOf(t)
    if (i < 3) return
    unload(t)
    if (state.tape > i) state.tape--
    tapes.splice(i, 1)
    if (binding === t) binding = null
    if (editing === t) editing = null
    if (removing === t) removing = null
    if (expanded === t) collapsePlayer()
    t.blob = null
    refresh(tapes[state.tape])
  }
  async function addRows(rows) {
    const batch = []
    for (const row of rows) {
      const data = values(row)
      if (!data.name) {
        say('请填写歌名')
        row.querySelector('input').focus()
        return
      }
      batch.push(newTape({ ...data, blob: row.audio, duration: row.duration }))
    }
    if (!batch.length) return
    drafts.replaceChildren()
    for (const t of batch) await save(t)
    reset()
    close()
    loadTape(batch[0])
  }
  async function readFiles(files, drop, bindTo) {
    await store.ready
    const blocked = files.some((f) => encrypted(f.name))
    const valid = files.filter((f) => !encrypted(f.name) && standard(f))
    if (!valid.length) {
      open(blocked ? 'cache' : 'files', blocked ? '' : '请导入标准音频或粘贴分享链接')
      return
    }
    const quick = drop && valid.length === 1 && !blocked
    if (!quick && !bindTo) open('files')
    const failed = []
    let first
    for (const [i, f] of valid.entries()) {
      if (!quick) say('正在读取 ' + (i + 1) + ' / ' + valid.length + '   ' + f.name)
      try {
        const duration = (await sound.decode(f)).duration
        if (!Number.isFinite(duration) || duration <= 0) throw Error()
        const blob = f.slice(0, f.size, f.type)
        if (bindTo) {
          if (!tapes.includes(bindTo)) return
          styleTape(Object.assign(bindTo, { duration, blob }))
          await save(bindTo)
          close()
          loadTape(bindTo)
          return
        }
        const values = splitTitle(f.name)
        if (quick) {
          first = newTape({ ...values, duration, blob })
          await save(first)
        } else {
          const row = document.createElement('div')
          row.className = 'lib-draft'
          row.innerHTML = '<div><small></small>' + glyph('discard', '移除', 'close') + '</div>' + formMarkup
          row.querySelector('small').textContent = clock(duration) + '   /   ' + f.name
          row.audio = blob
          row.duration = duration
          setFields(row, { ...values, platform: 'local' })
          drafts.append(row)
        }
      } catch {
        failed.push(f.name)
      }
    }
    if (first) {
      close()
      loadTape(first)
      ui.toast('正装入 ' + first.name + ' · 按 T 编辑磁带', 2200)
    } else {
      const messages = [
        blocked ? encryptedMessage : '',
        failed.length ? '浏览器无法解码 ' + failed.join('、').slice(0, 130) : '',
      ].filter(Boolean)
      if (quick) open('files')
      say(messages.join(' '))
      draftAction()
    }
  }
  function draftAction() {
    drafts.querySelector('[data-cmd=commit]')?.remove()
    const n = drafts.children.length
    if (n)
      drafts.insertAdjacentHTML(
        'beforeend',
        '<button class="lib-accent" data-cmd="commit">导入 ' + n + ' 盒并播放第一首</button>'
      )
  }
  function importFiles(files, drop = false, to = null) {
    if (!files.length) return
    sound.unlock()
    jobs = jobs.then(() => readFiles(files, drop, to)).catch(() => open('files', '无法读取文件，请重新选择'))
    return jobs
  }
  attach.addEventListener('change', () => {
    importFiles([...attach.files], false, binding)
    binding = null
    attach.value = ''
  })
  share.addEventListener('input', () => {
    const info = parseShare(share.value)
    setFields(add, info)
    link = info.url
    q('#lib-detected').textContent = share.value.trim()
      ? link
        ? '识别为 ' +
          (info.platform === 'local' ? '外链收藏' : labels[info.platform]) +
          ' · ' +
          new URL(link).hostname
        : '未识别链接，可先保存文字卡，再绑定标准音频'
      : ''
  })
  add.addEventListener('submit', async (e) => {
    e.preventDefault()
    const info = values(add)
    if (!info.name || !share.value.trim()) {
      say('请粘贴分享内容并填写歌名')
      return
    }
    const t = newTape({ ...info, url: link })
    share.value = link = ''
    add.reset()
    q('#lib-detected').textContent = ''
    await save(t)
    reset()
    open('list', '已收藏 ' + t.name + ' · 可绑定本地音频')
  })
  edit.addEventListener('submit', async (e) => {
    e.preventDefault()
    const data = values(edit)
    if (!data.name) {
      say('请填写歌名')
      return
    }
    if (!editing || !tapes.includes(editing)) return
    styleTape(Object.assign(editing, data))
    await save(editing)
    editing = null
    open()
  })
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('button')
    if (!b) return
    b.blur()
    const action = b.dataset.cmd
    const id = b.closest('article')?.dataset.id
    const t = tapes.find((t) => t.id === id)
    if (b.dataset.filter) {
      filter = b.dataset.filter
      render()
      return
    }
    if (['files', 'share', 'cache', 'list'].includes(action)) open(action)
    if (action === 'close') close()
    if (action === 'reset') reset()
    if (action === 'pick') ui.nodes.music.click()
    if (action === 'commit') await addRows([...drafts.querySelectorAll('.lib-draft')])
    if (action === 'discard') {
      b.closest('.lib-draft').remove()
      draftAction()
    }
    if (action === 'current') {
      reset()
      open()
      q('.loaded')?.scrollIntoView({ block: 'nearest' })
    }
    if (!t) return
    if (action === 'load') {
      close()
      loadTape(t)
    }
    if (action === 'star') {
      t.favorite = !t.favorite
      await save(t)
      const row = Array.from(results.children).find((row) => row.dataset.id === t.id)
      row?.querySelector('[data-cmd=star]')?.classList.add('icon-switch')
    }
    if (action === 'listen') listen(t, b)
    if (action === 'bind') {
      binding = t
      attach.click()
    }
    if (action === 'edit') {
      editing = t
      setFields(edit, t)
      open('edit')
    }
    if (action === 'delete' || action === 'cancel') {
      removing = action === 'delete' ? t : null
      render()
    }
    if (action === 'erase') {
      b.disabled = true
      await erase(t)
    }
  })
  query.addEventListener('input', render)
  status.addEventListener('change', () => {
    status.blur()
    render()
  })
  sort.addEventListener('change', () => {
    sort.blur()
    render()
  })
  store.ready.then(() => {
    if (!root.hidden) render()
  })
  function externalPlay(t) {
    if (expanded === t) ui.toast('外链卡片模式 · 请在官方试听条点播放，卷盘为模拟转动', 3700)
    else {
      reset()
      open(
        'list',
        t.url
          ? '外链卡片模式 · 卷盘模拟转动。请打开原链接、展开官方试听或绑定音频。'
          : '文字卡片模式 · 卷盘模拟转动。请绑定本地音频。'
      )
      q('.loaded')?.scrollIntoView({ block: 'nearest' })
    }
  }
  return {
    open,
    close,
    sync,
    importFiles,
    collapsePlayer,
    externalPlay,
    get visible() {
      return root.classList.contains('is-open')
    },
  }
}

import { tapes } from './config.js'

export const platforms = {
  builtin: { name: '内置', mark: 'FORMA' },
  netease: { name: '网易云音乐', mark: 'NCM', stripe: '#A84A4A', color: 0xa1655b },
  qq: { name: 'QQ音乐', mark: 'QQM', stripe: '#5D8A73', color: 0x799582 },
  kugou: { name: '酷狗音乐', mark: 'KUGOU', stripe: '#4D6D8C', color: 0x657d92 },
  local: { name: '本地 / 其他', mark: 'LOCAL', stripe: '#6B655D', color: 0x756f68 },
}
export const encrypted = (name) => /\.(?:ncm|qmc[\w-]*|mgg|mflac|kgm[a-z0-9]*|kgg|vpr|bkcflac)$/i.test(name)
export const standard = (file) =>
  /\.(?:mp3|m4a|wav|flac|ogg|aac|opus)$/i.test(file.name) || file.type.startsWith('audio/')
export function splitTitle(s) {
  const text = s.trim().replace(/\.(?:mp3|m4a|wav|flac|ogg|aac|opus)$/i, '')
  const m =
    text.match(/^(.+?)(?:\s+[-–—－]\s*|\s*[-–—－]\s+)(.+)$/) ||
    (/[\u3400-\u9fff]/u.test(text) && text.match(/^(.+?)[-–—－](.+)$/))
  return { artist: m ? m[1].trim() : '', name: m ? m[2].trim() : text }
}
function platformOf(s) {
  if (/music\.163\.com|163cn\.tv|网易云/i.test(s)) return 'netease'
  if (/y\.qq\.com|qq\s*音乐|qqmusic/i.test(s)) return 'qq'
  if (/kugou\.com|酷狗/i.test(s)) return 'kugou'
  return 'local'
}
export function safeLink(text) {
  try {
    const u = new URL(text)
    if (!['https:', 'http:'].includes(u.protocol) || u.username || u.password) return ''
    return u.href
  } catch {
    return ''
  }
}
export function songID(url) {
  if (!url) return ''
  const u = new URL(url)
  if (u.hostname !== 'music.163.com') return ''
  const path = u.hash.startsWith('#/') ? u.hash.slice(1) : u.pathname + u.search
  if (!/^\/(?:m\/)?(?:song|outchain\/player)(?:\/|\?)/.test(path)) return ''
  const id = new URL(path, u.origin).searchParams.get('id') || path.match(/song\/(\d+)/)?.[1]
  return /^\d{1,18}$/.test(id) ? id : ''
}
export function parseShare(text) {
  const raw =
    text
      .match(
        /(?:https?:\/\/|(?:music\.163\.com|163cn\.tv|(?:c6\.)?y\.qq\.com|(?:t1\.)?kugou\.com)\/)[^\s<>"'）】》。，、，！；【]+/i
      )?.[0]
      ?.replace(/[.,;!）)\]]+$/, '') || ''
  const url = raw ? safeLink(/^https?:/i.test(raw) ? raw : 'https://' + raw) : ''
  const platform = platformOf(text)
  const clean = text
    .replace(raw, ' ')
    .replace(
      /(?:来自|分享自|via|来源|打开|用)?\s*[【(（[]?(?:网易云(?:音乐)?|酷狗(?:音乐)?|QQ音乐|Apple Music|汽水音乐|酷我音乐)[】)）\]]?/gi,
      ' '
    )
    .replace(/^(?:我在|推荐|分享|正在听|我正在听|单曲|收听|来自|点击链接|歌曲|正在播放)[:：\s]*/, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const quote = clean.match(/《([^》]+)》/)
  const plain = splitTitle(clean.replace(/^[\s:：,，-]+|[\s:：,，-]+$/g, ''))
  let artist = plain.artist,
    name = plain.name
  if (quote) {
    const before = clean
      .slice(0, quote.index)
      .trim()
      .replace(/^(?:我在|分享|正在听|推荐|单曲|收听|来自|听)\s*/, '')
      .replace(/(?:\s*的)?(?:单曲|歌曲|新歌|作品|演唱的|专辑|的)?[\s:：,，-]*$/, '')
      .trim()
    const after = clean
      .slice(quote.index + quote[0].length)
      .replace(/^[\s:：,，/–—-]+/, '')
      .split(/(?:来自|点击|打开|收听|下载|分享|[，。,!！｜|(（@])/)[0]
      .trim()
    artist = before || after
    name = quote[1]
  }
  if (!name && url)
    name =
      (platform === 'local' ? '外链收藏' : platforms[platform].name) +
      ' · ' +
      (songID(url) || new URL(url).hostname)
  return { artist: artist.slice(0, 100), name: name.slice(0, 140), url, platform }
}

const dbName = 'forma-analog-desk'
function openStore() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(dbName, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('tapes', { keyPath: 'id' })
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
    r.onblocked = () => reject(Error('blocked'))
  })
}
function transaction(db, mode, run) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('tapes', mode)
    const result = run(tx.objectStore('tapes'))
    tx.oncomplete = () => resolve(result?.result)
    tx.onabort = () => reject(tx.error)
  })
}
export function styleTape(t) {
  if (t.builtin) return t
  const palette = platforms[t.platform] || platforms.local
  return Object.assign(t, {
    paper: '#e9e3d1',
    ink: '#302f2b',
    color: palette.color,
    bands: [palette.stripe, '#c7b99f', palette.stripe],
    mark: palette.mark,
    local: !!t.blob,
    external: !t.blob,
  })
}
export function newTape(values) {
  const added = Date.now()
  return styleTape({
    added,
    tag: '',
    artist: '',
    name: '',
    url: '',
    platform: 'local',
    favorite: false,
    duration: 0,
    id: added.toString(36) + '-' + Math.random().toString(36).slice(2),
    ...values,
  })
}
export function tapeStore(notify) {
  let db
  tapes.forEach((t, i) =>
    Object.assign(t, {
      id: 'builtin-' + i,
      builtin: true,
      platform: 'builtin',
      added: -i,
      artist: 'Forma Studio',
      tag: '',
      favorite: false,
    })
  )
  const ready = (async () => {
    try {
      db = await openStore()
      db.onversionchange = () => {
        db.close()
        db = null
      }
      const rows = await transaction(db, 'readonly', (s) => s.getAll())
      for (const t of rows.sort((a, b) => a.added - b.added)) {
        if (t.builtin) {
          const original = tapes.find((d) => d.id === t.id)
          if (original) original.favorite = !!t.favorite
        } else if (t.blob || safeLink(t.url) || t.name) {
          t.url = safeLink(t.url)
          tapes.push(styleTape(t))
        }
      }
    } catch {
      db = null
    }
  })()
  async function write(row, remove = false) {
    await ready
    if (!db) {
      notify('此浏览器未开放本地存储，改动仅在本次会话内有效', 4200)
      return false
    }
    try {
      await transaction(db, 'readwrite', (s) =>
        remove
          ? s.delete(row.id)
          : s.put(row.builtin ? { id: row.id, builtin: true, favorite: row.favorite, added: row.added } : row)
      )
      return true
    } catch {
      notify(remove ? '删除未能保存，请重试' : '本地存储空间不足或不可用，此修改仅在本次会话内有效', 4400)
      return false
    }
  }
  return {
    ready,
    write,
    get available() {
      return !!db
    },
  }
}

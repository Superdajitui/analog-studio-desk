import { paperFace } from './art.js'
import { pad } from './config.js'

const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let k = 0; k < 8; k++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0)
  return i >>> 0
})
function crc32(bytes) {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 255] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

// Classic ZIP with STORE entries. The PNGs are already compressed. Keep the files as
// Blob parts, reading only one file at a time for its checksum.
export async function storeZip(files) {
  const chunks = [],
    directory = []
  let offset = 0,
    size = 0
  for (const file of files) {
    const name = new TextEncoder().encode(file.name)
    const local = new DataView(new ArrayBuffer(30)),
      central = new DataView(new ArrayBuffer(46))
    const when = new Date(file.lastModified),
      crc = crc32(new Uint8Array(await file.arrayBuffer()))
    const time = (when.getHours() << 11) | (when.getMinutes() << 5) | (when.getSeconds() >> 1)
    const date = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate()
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x800, true)
    local.setUint16(10, time, true)
    local.setUint16(12, date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, file.size, true)
    local.setUint32(22, file.size, true)
    local.setUint16(26, name.length, true)
    central.setUint32(0, 0x02014b50, true)
    central.setUint16(4, 20, true)
    new Uint8Array(central.buffer).set(new Uint8Array(local.buffer, 4), 6)
    central.setUint32(42, offset, true)
    chunks.push(local, name, file)
    directory.push(central, name)
    offset += 30 + name.length + file.size
    size += 46 + name.length
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  return new Blob([...chunks, ...directory, end], { type: 'application/zip' })
}
async function png(p) {
  const { ymd, time } = p.meta
  const name = 'Forma-' + ymd + '-' + time.replaceAll(':', '') + '-' + pad(p.id) + '.png'
  const { canvas } = paperFace(p.meta, false, p.image.canvas)
  try {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw Error('无法生成相纸')
    return new File([blob], name, { type: 'image/png', lastModified: p.taken })
  } finally {
    canvas.width = 0
  }
}

export function packExporter() {
  const urls = new Map(),
    ready = new Map()
  let generation = 0,
    queue = Promise.resolve()
  const canShare = (files) => {
    try {
      return !!(navigator.share && navigator.canShare?.({ files }))
    } catch {
      return false
    }
  }
  const supportsShare = canShare([new File([], 'photo.png', { type: 'image/png' })])
  function release(url) {
    clearTimeout(urls.get(url))
    URL.revokeObjectURL(url)
    urls.delete(url)
  }
  function clear() {
    generation++
    ready.clear()
    for (const url of urls.keys()) release(url)
  }
  addEventListener('pagehide', () => {
    for (const url of urls.keys()) release(url)
  })
  function prepare(photo) {
    // A prepared File lets iOS share synchronously inside the initiating gesture.
    if (ready.has(photo)) return ready.get(photo)
    const current = generation
    const job = queue.then(() => (current === generation ? png(photo) : null))
    queue = job.then(
      () => undefined,
      () => ready.delete(photo)
    )
    ready.set(photo, job)
    return job
  }
  async function save(photos) {
    const files = []
    for (const p of photos) {
      const file = await prepare(p)
      if (!file) throw Error('相纸已更换')
      files.push(file)
    }
    const single = files.length === 1
    const blob = single ? files[0] : await storeZip(files)
    const link = document.createElement('a')
    link.download = single
      ? files[0].name
      : 'polaroid-roll-' + photos[0].meta.ymd.replaceAll('.', '') + '-' + files.length + 'pics.zip'
    const url = URL.createObjectURL(blob)
    urls.set(
      url,
      setTimeout(() => release(url), 15000)
    )
    link.href = url
    link.hidden = true
    document.body.append(link)
    try {
      link.click()
    } finally {
      link.remove()
    }
  }
  return { clear, save, canShare, supportsShare, prepare }
}

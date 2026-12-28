import { build } from 'vite'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'

const license = await readFile('node_modules/three/LICENSE', 'utf8')
const result = await build({
  configFile: false,
  base: './',
  logLevel: 'error',
  build: {
    write: false,
    modulePreload: false,
    target: 'es2022',
    cssCodeSplit: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const script = result.output.find((x) => x.type === 'chunk' && x.isEntry).code
const css = result.output.find((x) => x.fileName.endsWith('.css')).source
const source = await readFile('index.html', 'utf8')
const html = source
  .replace('</head>', () => '<style>' + css + '</style>\n</head>')
  .replace(
    '<script type="module" src="./src/main.js"></script>',
    () =>
      '<script type="module">\n/*\n' +
      license +
      '\n*/\n' +
      script.replace(/<\/script/gi, '<\\/script') +
      '\n</script>'
  )
const touch = await readFile('public/apple-touch-icon.png')
const offline = html
  .replace(/<link rel="manifest"[^>]+>/, '')
  .replace('./apple-touch-icon.png', 'data:image/png;base64,' + touch.toString('base64'))
if (/<script[^>]*\bsrc=|<link[^>]*href=["'](?!data:)/i.test(offline)) throw Error('Incomplete inline build')
await writeFile('dist/Analog-Desk.html', offline)
await writeFile('dist/THREE-LICENSE.txt', license)
await mkdir('docs', { recursive: true })
const manifest = JSON.parse(await readFile('public/manifest.webmanifest', 'utf8'))
const revision = createHash('sha256').update(html)
for (const file of ['manifest.webmanifest', 'apple-touch-icon.png', ...manifest.icons.map((i) => i.src)]) {
  revision.update(await readFile('public/' + file))
  await copyFile('public/' + file, 'docs/' + file)
}
const worker = (await readFile('tools/worker.js', 'utf8')).replace(
  'BUILD_REVISION',
  revision.digest('hex').slice(0, 16)
)
await writeFile('docs/worker.js', worker)
await writeFile(
  'docs/index.html',
  html.replace('<link rel="manifest"', '<link rel="manifest" data-shell="worker.js"')
)
await writeFile('docs/.nojekyll', '')
console.log('Offline HTML ready · ' + Math.round(Buffer.byteLength(offline) / 1024) + ' KiB')

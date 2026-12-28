import { build } from 'vite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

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
if (/<script[^>]*\bsrc=|<link[^>]*href=["'](?!data:)/i.test(html)) throw Error('Incomplete inline build')
await writeFile('dist/Analog-Desk.html', html)
await writeFile('dist/THREE-LICENSE.txt', license)
await mkdir('docs', { recursive: true })
await writeFile('docs/index.html', html)
await writeFile('docs/.nojekyll', '')
console.log('Offline HTML ready · ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB')

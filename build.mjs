import { build } from 'vite'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
const bundle = await build({
  publicDir: false,
  build: {
    write: false,
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 1400000,
    chunkSizeWarningLimit: 9600
  }
})
const html = bundle.output.find((f) => f.fileName === 'index.html').source
const js = bundle.output.find((f) => f.type === 'chunk' && f.isEntry).code
const css = bundle.output.find((f) => f.fileName.endsWith('.css')).source
const licenses = await Promise.all(
  [
    'node_modules/three/LICENSE',
    'originals/OFL-Brush.txt',
    'originals/OFL-Serif.txt',
    'originals/audio.md',
    'originals/VSCO-LICENSE.txt'
  ].map((path) => readFile(path, 'utf8'))
)
const page = html
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, () => '<script type="module">' + js + '</script>')
  .replace('</head>', () => '<!--\n' + licenses.join('\n') + '\n-->\n</head>')
if (!page.includes('<style>') || !page.includes('<script type="module">') || page.includes('/assets/'))
  throw Error('离线文件缺少内嵌资源')
await mkdir('dist', { recursive: true })
await writeFile('dist/index.html', page)
console.log('离线游戏 dist/index.html  ' + (Buffer.byteLength(page) / 1024 / 1024).toFixed(2) + ' MiB')

import { build } from 'vite'
import { writeFile, readFile } from 'node:fs/promises'

const licenses = await Promise.all(
  [
    'node_modules/three/LICENSE',
    'originals/OFL-Brush.txt',
    'originals/OFL-Serif.txt',
    'originals/audio.md',
    'originals/VSCO-LICENSE.txt'
  ].map((path) => readFile(path, 'utf8'))
)
const credits = '<!--\n' + licenses.join('\n') + '\n-->'

// Keep both the custom domain and GitHub's /one-more-run/ project path portable.
await build({
  base: './',
  publicDir: false,
  build: { outDir: 'dist/web', assetsInlineLimit: 0 },
  plugins: [
    {
      name: 'first-slope',
      // A failed ES module remains in the page's module map. Give each
      // real retry a fresh identity without changing the HTTP cache key.
      renderDynamicImport({ targetModuleId }) {
        if (targetModuleId?.endsWith('/src/snowfield.ts')) {
          return { left: 'import(', right: ' + "#" + performance.now())' }
        }
      },
      transformIndexHtml: {
        order: 'pre',
        handler: (html) =>
          html.replace(
            '</head>',
            () => `<link rel="preload" as="image" href="/src/art/cover.webp" fetchpriority="high">
    <link rel="preload" as="image" href="/src/art/alps.webp" crossorigin>
    <link rel="preload" as="image" href="/src/art/spruce.webp" crossorigin>
    ${credits}
  </head>`
          )
      }
    }
  ]
})

const bundle = await build({
  publicDir: false,
  build: {
    write: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: () => true,
    chunkSizeWarningLimit: 9600
  }
})
const html = bundle.output.find((f) => f.fileName === 'index.html').source
const js = bundle.output.find((f) => f.type === 'chunk' && f.isEntry).code
const css = bundle.output.find((f) => f.fileName.endsWith('.css')).source
const page = html
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>')
  .replace(/<script type="module"[^>]*><\/script>/, () => '<script type="module">' + js + '</script>')
  .replace('</head>', () => credits + '\n</head>')
if (!page.includes('<style>') || !page.includes('<script type="module">') || page.includes('/assets/'))
  throw Error('离线文件缺少内嵌资源')
await writeFile('dist/index.html', page)
console.log('离线游戏 dist/index.html  ' + (Buffer.byteLength(page) / 1024 / 1024).toFixed(2) + ' MiB')

// Both offline entries run the same bundle. Only the trial starts at the meadow.
if (process.argv.includes('--snowfield')) {
  const trial = page
    .replace('<html ', '<html data-snow-start ')
    .replace('<title>', '<title>雪原试玩 · ')
  if (!trial.includes('<html data-snow-start ')) throw Error('未生成雪原试玩入口')
  await writeFile('dist/Play-Snowfield.html', trial)
  console.log('雪原试玩 dist/Play-Snowfield.html')
}

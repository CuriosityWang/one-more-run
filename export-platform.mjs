import { mkdir, writeFile, readFile, copyFile, readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import esbuild from 'esbuild'

const ROOT = process.cwd()
const OUT = path.join(ROOT, 'dist', 'platform')
const ART_DIR = path.join(ROOT, 'src', 'art')
const AUDIO_DIR = path.join(ROOT, 'src', 'audio')
const ROUNDED_BOX_SRC = path.join(
  ROOT,
  'node_modules',
  'three',
  'examples',
  'jsm',
  'geometries',
  'RoundedBoxGeometry.js'
)

const GAME_CONFIG = {
  gameDescription: {
    gameName: '再来一次',
    gameIntro:
      '约两分钟的横屏滑雪叙事互动体验。操控蓝衣 36 号阿川，与橙衣 35 号小满从 11 岁一路较劲到 74 岁。切弯超车、腾空卡位、雪夜吃尾流、在风雪葬礼追上脱钩雪橇，直到最后一次重返少年，亲手说出「再来一次」。',
    orientation: 'landscape',
    thirdPartyLibraries: ['three'],
    visualTheme:
      '水彩纸纹理、彩铅描边与厚涂水粉的复古阿尔卑斯手绘电影画风；暖阳、日落、蓝调雪夜与冷灰葬礼形成强烈色彩反差，搭配实景手绘风格化 3D 雪道',
    keyScene:
      '蓝衣 36 号阿川与橙衣 35 号小满在阿尔卑斯雪道并肩疾驰、切弯扬雪与逆龄重返少年，终局在大松树下由玩家主动举起食指喊出「再来一次」',
    keySubjects: [
      '蓝衣 36 号阿川（11/24/61/74 岁）',
      '橙衣 35 号小满（11/24/61/74 岁）',
      '35 号旧雪板与橙色毛球针织帽',
      '雪地履带车与木棺雪橇',
      '山脚大松树'
    ]
  },
  gamePlayConfig: {
    paceScale: {
      type: 'float',
      value: 1.0,
      range: [0.85, 1.15],
      displayName: '滑行速度倍率'
    },
    grabTreeDistance: {
      type: 'int',
      value: 135,
      range: [100, 170],
      displayName: '抓握雪橇到巨树距离（米）'
    },
    masterVolume: {
      type: 'float',
      value: 0.76,
      range: [0.2, 1.0],
      displayName: '主音量'
    }
  },
  openCamera: false,
  dependencyInput: {
    device: { capabilities: ['touch'] },
    algorithm: { capabilities: [] },
    audio: { sources: { mic: { detections: [], options: {} } } }
  }
}

const IMAGE_KEYS = [
  'cover',
  'alps',
  'spruce',
  'promise',
  'youth',
  'elder',
  'gold',
  'mourners',
  'silver',
  'breath',
  'alarm',
  'turn',
  'skis',
  'resolve',
  'witnesses',
  'grab_skis',
  'buckle',
  'push_off',
  'again',
  'rejuv_old',
  'rejuv_youth',
  'rejuv_kid',
  'finish_wait',
  'finish',
  'silence'
]

function buildAssetsManifestCode(audioNames) {
  const artEntries = IMAGE_KEYS.map((k) => `    ${k}: './assets/art/${k}.webp'`).join(',\n')
  const audioEntries = audioNames.map((k) => `    ${k}: './assets/audio/${k}.mp3'`).join(',\n')
  return `  // =========================================================================
  // 1. ASSETS MANIFEST（若平台上传素材后分配了新 URL，仅需替换此表；字体已内联在 style.css 中）
  // =========================================================================
  const ASSETS = {
    art: {
${artEntries}
    },
    audio: {
${audioEntries}
    }
  };
  root.OneMoreRunAssets = ASSETS;
  const resolveAsset = (url) => (/^(https?:|data:|blob:|\\/)/.test(url) ? url : new URL(url, base).href);`
}

async function buildVendorThree() {
  // Bundle Three.js + RoundedBoxGeometry into a single browser-global UMD/IIFE vendor file
  // so index.html can load it via standard <script defer src="./vendor/three.min.js"> (works under HTTP and file://).
  const entry = `
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const g = typeof globalThis !== 'undefined' ? globalThis : window;
g.THREE = Object.assign({}, THREE, { RoundedBoxGeometry });
`
  const result = await esbuild.build({
    stdin: {
      contents: entry,
      resolveDir: ROOT,
      loader: 'js'
    },
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false
  })
  return result.outputFiles[0].text
}

async function buildReadableGameJs(audioNames) {
  // Virtual modules replace Vite-specific asset imports & Three.js imports with clean runtime bindings.
  const imagesVirtual = `
const art = (key) => resolveAsset(ASSETS.art[key]);
export const skyURL = art('alps');
export const spruceURL = art('spruce');
export const pictures = {
  promise: art('promise'),
  youth: art('youth'),
  elder: art('elder'),
  gold: art('gold'),
  mourners: art('mourners'),
  silver: art('silver'),
  breath: art('breath'),
  alarm: art('alarm'),
  turn: art('turn'),
  skis: art('skis'),
  resolve: art('resolve'),
  witnesses: art('witnesses'),
  grab_skis: art('grab_skis'),
  buckle: art('buckle'),
  push_off: art('push_off'),
  again: art('again'),
  rejuv_old: art('rejuv_old'),
  rejuv_youth: art('rejuv_youth'),
  rejuv_kid: art('rejuv_kid'),
  finish_wait: art('finish_wait'),
  finish: art('finish'),
  silence: art('silence')
};
export async function preload(stills, inserts, answer) {
  const frames = {};
  await Promise.all(
    Object.keys(pictures).map(async (key) => {
      const img = new Image();
      img.dataset.art = key;
      img.alt = '';
      img.src = pictures[key];
      img.hidden = key !== 'finish';
      if (key === 'finish') {
        answer.style.setProperty('--frame', 'url("' + img.src + '")');
        answer.append(img);
      } else {
        const layer = key.startsWith('rejuv_') ? inserts : stills;
        layer.append(img);
      }
      await img.decode();
      frames[key] = img;
    })
  );
  return frames;
}
`

  const roundedBoxCode = (await readFile(ROUNDED_BOX_SRC, 'utf8'))
    .replace(/import\s*\{[\s\S]*?\}\s*from\s*['"]three['"];?/, 'const { BoxGeometry, Vector3 } = T;')
    .replace(/export\s*\{\s*RoundedBoxGeometry\s*\};?/, '')

  const soundSrcRaw = await readFile(path.join(ROOT, 'src', 'sound.ts'), 'utf8')
  const soundSrcPatched = soundSrcRaw.replace(
    /const files = import\.meta\.glob<string>\([\s\S]*?\)/,
    'const files: Record<string, string> = Object.fromEntries(Object.entries(ASSETS.audio).map(([k, v]) => ["./audio/" + k + ".mp3", resolveAsset(v)]))'
  )

  const threePlugin = {
    name: 'platform-adapt',
    setup(build) {
      build.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'three-global' }))
      build.onLoad({ filter: /.*/, namespace: 'three-global' }, () => ({
        contents: 'module.exports = T;',
        loader: 'js'
      }))

      build.onResolve({ filter: /^three\/examples\/jsm\/geometries\/RoundedBoxGeometry\.js$/ }, () => ({
        path: 'RoundedBoxGeometry',
        namespace: 'rounded-box-inline'
      }))
      build.onLoad({ filter: /.*/, namespace: 'rounded-box-inline' }, () => ({
        contents: `export const RoundedBoxGeometry = T.RoundedBoxGeometry || (() => {\n${roundedBoxCode}\nreturn RoundedBoxGeometry;\n})();`,
        loader: 'js'
      }))

      build.onResolve({ filter: /\.\/style\.css$/ }, () => ({ path: 'style.css', namespace: 'noop-css' }))
      build.onLoad({ filter: /.*/, namespace: 'noop-css' }, () => ({ contents: '', loader: 'js' }))

      build.onResolve({ filter: /^\.\/images(\.ts)?$/ }, () => ({ path: 'images', namespace: 'virtual-images' }))
      build.onLoad({ filter: /.*/, namespace: 'virtual-images' }, () => ({
        contents: imagesVirtual,
        loader: 'js'
      }))

      build.onLoad({ filter: /\/src\/sound\.ts$/ }, () => ({
        contents: soundSrcPatched,
        loader: 'ts'
      }))
    }
  }

  const res = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src', 'main.ts')],
    bundle: true,
    minify: false,
    keepNames: false,
    charset: 'utf8',
    format: 'esm',
    target: 'es2020',
    write: false,
    plugins: [threePlugin]
  })

  let body = res.outputFiles[0].text
  // Wire optional runtime config overrides cleanly (paceScale, grabTreeDistance, masterVolume)
  // without altering default physics when values equal defaults.
  body = body
    .replace(
      'var downhill = { period: 260, grade: -0.252, tree: 135, tear: 9 };',
      'var downhill = { period: 260, grade: -0.252, tree: cfgNum("grabTreeDistance", 135, 100, 170), tear: 9 };'
    )
    .replace(
      /var runs = \[\s*\{ name: "白桦坡", age: 11, length: 270, pace: 21\.25 \},\s*\{ name: "落日岭", age: 24, length: 310, pace: 24\.44 \},\s*\{ name: "暮松镇", age: 61, length: 300, pace: 23\.1 \},\s*\{ name: "旧雪道", age: 74, length: 260, pace: 0 \},\s*\{ name: "白桦坡", age: 74, length: 620, pace: 24\.2 \}\s*\];/,
      `var paceScale = cfgNum("paceScale", 1, 0.85, 1.15);
var runs = [
  { name: "白桦坡", age: 11, length: 270, pace: 21.25 * paceScale },
  { name: "落日岭", age: 24, length: 310, pace: 24.44 * paceScale },
  { name: "暮松镇", age: 61, length: 300, pace: 23.1 * paceScale },
  { name: "旧雪道", age: 74, length: 260, pace: 0 },
  { name: "白桦坡", age: 74, length: 620, pace: 24.2 * paceScale }
];`
    )
    .replace(/this\.out\.gain\.value = 0\.76;/g, 'this.out.gain.value = masterVol;')
    .replace(
      /this\.enabled && !this\.paused \? 0\.76 : 0/g,
      'this.enabled && !this\.paused ? masterVol : 0'
    )

  for (const needle of ['paceScale = cfgNum', 'grabTreeDistance', 'masterVol']) {
    if (!body.includes(needle)) throw new Error(`配置注入失败，未匹配到 ${needle}`)
  }

  const header = `// Generated by export-platform.mjs from src/*.ts (unminified, directly editable JS).
// Structure mirrors standard static JS platform packages (index.html + style.css + game.js + game.config.json).
(async function boot(root) {
  'use strict';
  const defaults = ${JSON.stringify(GAME_CONFIG, null, 2)};
  if (root.self !== root.top) document.documentElement.classList.add('embedded');
  root.OneMoreRunDefaults = defaults;

  const scriptSrc = document.currentScript?.src || '';
  const baseHref =
    scriptSrc && (scriptSrc.startsWith('http:') || scriptSrc.startsWith('https:') || scriptSrc.startsWith('file:'))
      ? scriptSrc
      : document.baseURI;
  const base = new URL('.', baseHref);

${buildAssetsManifestCode(audioNames)}

  // Sync cover image if ASSETS.art.cover was customized by platform Agent
  const coverArtEl = document.querySelector('.cover-art');
  if (coverArtEl) coverArtEl.style.backgroundImage = 'url("' + resolveAsset(ASSETS.art.cover) + '")';

  let config = defaults;
  if (base.protocol === 'http:' || base.protocol === 'https:') {
    try {
      const response = await fetch(new URL('game.config.json', base), { cache: 'no-store' });
      if (response.ok) config = await response.json();
    } catch (err) {
      console.warn('未读取到外部 game.config.json，使用内置默认配置', err);
    }
  }
  root.OneMoreRunConfig = config;

  const cfgNum = (key, fallback, min, max) => {
    const raw = config?.gamePlayConfig?.[key]?.value;
    const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
    return Math.min(max, Math.max(min, n));
  };
  const masterVol = cfgNum('masterVolume', 0.76, 0.2, 1.0);

  const T = root.THREE;
  if (!T) {
    const errEl = document.getElementById('error');
    if (errEl) {
      errEl.hidden = false;
      errEl.textContent = '缺少 Three.js 运行库（window.THREE）。请检查 index.html 或平台依赖配置。';
    }
    throw new Error('window.THREE is required before game.js runs');
  }

  // =========================================================================
  // 2. GAME MODULES (unminified, preserving module boundaries & comments)
  // =========================================================================
`

  const footer = `
  document.documentElement.dataset.gameReady = 'true';
})(globalThis);
`

  return header + body + footer
}

async function buildHtml() {
  let html = await readFile(path.join(ROOT, 'index.html'), 'utf8')
  html = html.replace(
    '</head>',
    `    <link rel="stylesheet" href="./style.css" />
    <script defer src="./vendor/three.min.js"></script>
    <script defer src="./game.js"></script>
  </head>`
  )
  html = html.replace(/\s*<script type="module" src="\/src\/main\.ts"><\/script>\s*/, '\n  ')
  return html
}

async function buildCss() {
  const [rawCss, brushBuf, serifBuf] = await Promise.all([
    readFile(path.join(ROOT, 'src', 'style.css'), 'utf8'),
    readFile(path.join(ART_DIR, 'brush.ttf')),
    readFile(path.join(ART_DIR, 'serif.ttf'))
  ])
  // Inline subsetted TTF fonts as base64 data URIs so target platforms never need font file uploads.
  let css = rawCss
    .replace(
      /url\(['"]?\.\/art\/brush\.ttf['"]?\)/g,
      `url('data:font/ttf;base64,${brushBuf.toString('base64')}')`
    )
    .replace(
      /url\(['"]?\.\/art\/serif\.ttf['"]?\)/g,
      `url('data:font/ttf;base64,${serifBuf.toString('base64')}')`
    )
    .replace(/url\(['"]?\.\/art\/([^'")]+)['"]?\)/g, "url('./assets/art/$1')")
  return css
}

function buildReadme(artFiles, audioFiles) {
  return `# 《再来一次 · One More Run》平台复刻与编辑包

本目录是完全去 Vite 化、可直接运行并直接编辑 JS 的标准静态游戏包（对齐 \`index.html\` + \`style.css\` + \`game.js\` + \`game.config.json\` 结构）。

---

## 1. 目录结构

\`\`\`text
.
├── index.html          # 页面入口（加载 style.css、Three.js、game.js）
├── style.css           # 全部样式（2 个子集字体已 base64 内联，无需上传字体文件）
├── game.js             # 未压缩、保留清晰分段与变量名的纯 JS 逻辑（可直接编辑）
├── game.config.json    # 平台元数据与可热读参数（HTTP 下每次刷新自动读取）
├── README.md           # 本接入说明
├── vendor/
│   └── three.min.js    # 完整 Three.js + RoundedBoxGeometry（686 KB，已挂到 window.THREE）
└── assets/
    ├── art/            # ${artFiles.length} 张 WebP 美术素材（不含字体文件）
    └── audio/          # ${audioFiles.length} 个 MP3 采样（34 个乐器单音 + 7 个事件/人声）
\`\`\`

---

## 2. 给目标平台 Agent 的精准接入步骤

### 步骤 A：Three.js 引入方式（请平台 Agent 自主判断）
- **方案 1（开箱零配置，推荐）**：保留 \`vendor/three.min.js\` 及 \`index.html\` 中的 \`<script defer src="./vendor/three.min.js"></script>\`。该文件已把 \`THREE\` 和 \`RoundedBoxGeometry\` 合并挂载到 \`window.THREE\`，离线与在线都零外链。
- **方案 2（若目标平台自带全局 Three.js）**：可移除 \`vendor/three.min.js\` 与该 \`<script>\` 标签，确保平台注入 \`window.THREE\` 即可。\`game.js\` 内部已经内置 \`RoundedBoxGeometry\` 兜底实现，即使平台版 Three.js 不含 \`examples/jsm\` 也不会报错。

### 步骤 B：素材路径替换（若平台上传素材后分配了新 URL）
- **所有 25 张 WebP 图片 + 41 个 MP3** 的路径全部集中在 \`game.js\` 顶部唯一的 \`ASSETS\` 对象里：
  - \`ASSETS.art\`：替换 25 张 WebP 的 URL（含 \`cover\`，运行时会自动同步到 \`.cover-art\` 背景）；
  - \`ASSETS.audio\`：替换 41 个 MP3 的 URL；
- **字体无需上传**：马善政毛笔体（\`Ink\`）与思源宋体（\`Pines\`）子集已直接以 \`data:font/ttf;base64,...\` 内联在 \`style.css\` 中。
- **无需改动 \`game.js\` 里的任何一行游戏逻辑代码。**

### 步骤 C：平台配置接入（\`game.config.json\`）
- HTTP/HTTPS 访问时，\`game.js\` 启动会自动 \`fetch('./game.config.json', { cache: 'no-store' })\`；\`file://\` 预览自动回退到内置默认值。
- \`gamePlayConfig\` 暴露了 3 个安全可调参数：\`paceScale\`（滑行速度倍率）、\`grabTreeDistance\`（抓握到巨树距离）、\`masterVolume\`（主音量）。

---

## 3. 资产完整清单与用途映射

### 3.1 美术图片（\`assets/art/\`）
| 文件 | \`ASSETS.art\` Key | 用途 |
|---|---|---|
| \`cover.webp\` | \`cover\` | 标题封面（左侧留白供标题排版） |
| \`alps.webp\` | \`alps\` | 3D 雪山全景天空球贴图 |
| \`spruce.webp\` | \`spruce\` | 3D 手绘雪松三联透明图集 |
| \`promise.webp\` | \`promise\` | 第 1 关（11 岁）终点：小满不服气竖食指 |
| \`youth.webp\` | \`youth\` | 第 2 关（24 岁）终点：阿川挂金牌，小满咬银牌竖食指 |
| \`elder.webp\` | \`elder\` | 第 3 关（61 岁）终点：两老头抿嘴互怼，小满习惯性竖食指 |
| \`gold.webp\` | \`gold\` | 葬礼镜 1：黑手套紧握 1 号金牌特写 |
| \`mourners.webp\` | \`mourners\` | 葬礼镜 2：雪地里黑衣悼念人群与沉默的阿川 |
| \`silver.webp\` | \`silver\` | 葬礼镜 3 & 10：灵台、遗像、银牌与旁侧雪板 |
| \`breath.webp\` | \`breath\` | 葬礼镜 4：阿川吐出一口白气 |
| \`witnesses.webp\` | \`witnesses\` | 葬礼镜 5 & 7 前景剪影（叠加在 3D 履带车脱钩实时演出上） |
| \`alarm.webp\` | \`alarm\` | 葬礼镜 8：脱钩后悼念宾客惊呼 |
| \`turn.webp\` | \`turn\` | 葬礼镜 9：阿川转头看向灵台 |
| \`skis.webp\` | \`skis\` | 葬礼镜 11：35 号旧雪板特写 |
| \`resolve.webp\` | \`resolve\` | 葬礼镜 12：阿川眼神骤燃（弹出「追上去！」按钮） |
| \`grab_skis.webp\` | \`grab_skis\` | 出发镜 1：抓起雪板 |
| \`buckle.webp\` | \`buckle\` | 出发镜 2：扣紧雪靴卡扣 |
| \`push_off.webp\` | \`push_off\` | 出发镜 3：黑大衣踩着老友雪板撑杖俯冲出发 |
| \`again.webp\` | \`again\` | 白雾散开：70 岁白发小满竖食指欠揍一笑，准备抢跑 |
| \`rejuv_old.webp\` | \`rejuv_old\` | 终局逆龄插切①（25%）：74 岁黑衣咬牙狂追 vs 小满挑衅坏笑 |
| \`rejuv_youth.webp\` | \`rejuv_youth\` | 终局逆龄插切②（55%）：24 岁黑发双人腾空对视大笑 |
| \`rejuv_kid.webp\` | \`rejuv_kid\` | 终局逆龄插切③（78%）：11 岁正面阳光冲刺大笑 |
| \`finish_wait.webp\` | \`finish_wait\` | 终局等待帧：小满赢了大笑但未举手，阿川双手扶膝等玩家主动按下空格 |
| \`finish.webp\` | \`finish\` | 终局举手爆发帧（与 \`finish_wait\`、\`silence\` 像素级同机位） |
| \`silence.webp\` | \`silence\` | 终局硬切现实帧：只剩 74 岁白发黑衣阿川举着食指落泪，远处棺材与橙帽 |

> **关于字体**：\`Ink\`（马善政毛笔体）与 \`Pines\`（思源宋体）均为仅包含游戏用字的子集字体，已直接 base64 内联在 \`style.css\` 中，无需上传 \`.ttf\` 文件。若后续修改或新增中文文案，请注意未收录的汉字会自动回退到系统宋体。

### 3.2 音频采样（\`assets/audio/\`）
- **7 个关键事件/人声采样**：\`snap_rope.mp3\`（断绳/脱手）、\`creak_grip.mp3\`（抓握木头咯吱）、\`crowd_gasp.mp3\`（葬礼人群惊呼）、\`laugh_kid.mp3\`（少年大笑）、\`laugh_tease.mp3\`（挑衅笑）、\`laugh_warm.mp3\`（老友爽朗笑）、\`sob_quiet.mp3\`（终局寂静后的轻声抽泣）。
- **34 个真实乐器单音采样（VSCO 2 CE，CC0）**：\`piano37~93\`（14）、\`soft53~77\`（5）、\`cello36~64\`（5）、\`bow55~83\`（5）、\`pluck55~83\`（5）。由 \`Score\` 引擎按 MIDI 音高实时变调编排；若任一采样加载失败会自动回退到内置 Web Audio 合成音，不会阻塞游戏。

---

## 4. 不可触碰的 6 条复刻红线（给后续改代码的 Agent）

1. **严禁破坏终局匹配剪辑与 800ms 绝对静音**：\`finish_wait\` → 玩家按空格举手（\`finish\` 持续 \`1.05s\`）→ **无淡入淡出硬切** \`silence\`；同时 \`music.hardCut()\` 必须在混响总线**之后**的 \`master\` 节点 8ms 内切死全部尾音，强制保持 \`0.8s\` 绝对真空，\`2.0s\` 出抽泣，\`2.8s\` 逐字出现「……再来一次。」。
2. **严禁恢复街机 HUD**：保持电影级无 HUD 画面，禁止加回速度表（KM/H）、旗门计分、顶部进度条、冲线秒差或逆龄年份文字弹窗。
3. **严禁破坏胜负铁律与防放水机制**：前 3 关必须由阿川获胜才进入过场（摆烂落败触发小满嘲讽并 1.2s 无缝重滑）；第 5 关必须保留小满真实抢跑 1.2s 领先，玩家拼命吃尾流/切内线可追到并肩腾空，但最终小满仍率先过线。
4. **严禁在追棺材抓握段弹出「请松开空格」或失败重来**：必须同时接住玩家“主动提前松手（\`release\`）”与“死按到底被惯性撕脱（\`torn\`）”两条路径。
5. **严禁修改 3D 机位去拍人物正面特写**：所有面部表情与逆龄演技均由 2D 原画帧承担，3D 仅负责背影/侧后追尾、过肩看巨树与葬礼履带车脱钩实时演出。
6. **保留启动图片 \`img.decode()\` 预解码与独立 \`#answer\` 图层**：确保终局 \`finish_wait → finish → silence\` 切换零白闪、零掉帧。

---

## 5. 操作与快速验收清单

- **操作**：\`← / →\` 或 \`A / D\`（触屏横向拖动）转向；按住 \`空格\`（触屏右下按钮）俯身加速 / 抓住雪橇 / 应战推进；\`P / Esc\` 暂停；\`M\` 静音；\`F\` 全屏；第 3 关可按住 \`R\` 回头看小满。
- **验收**：
  1. 封面点击「开始滑雪」有声音、无控制台报错；
  2. 前 3 关松手不操作会被小满嘲讽重滑，认真切内冰/躲卡位上跳台/绕侧枝吃尾流可漂亮反超；
  3. 葬礼 12 镜含 3D 履带车脱钩特写，按「追上去！」播放 3 镜换板出发；
  4. 第 4 关绕雪堆追近雪橇，按住空格抓握约 5.9 秒，巨树从雪橇上方清晰逼近，松手或按死均顺畅进白雾；
  5. 第 5 关小满抢跑，3 次雪雾扫屏插切（\`rejuv_old → rejuv_youth → rejuv_kid\`）流畅无闪屏，终点前并肩腾空后小满险胜；
  6. \`finish_wait\` 静等 3.4s 出现「再来一次！」，按下空格举手后瞬间硬切暴风雪 \`silence\`，声音彻底归零 0.8s 后再起冷风与抽泣。
`
}

async function main() {
  const artFiles = (await readdir(ART_DIR)).filter((f) => f.endsWith('.webp')).sort()
  const audioFiles = (await readdir(AUDIO_DIR)).filter((f) => f.endsWith('.mp3')).sort()
  const audioNames = audioFiles.map((f) => f.slice(0, -4))

  // Verify all declared art keys exist
  for (const key of IMAGE_KEYS) {
    if (!artFiles.includes(`${key}.webp`)) {
      throw new Error(`缺少美术资源：src/art/${key}.webp`)
    }
  }

  await rm(OUT, { recursive: true, force: true })
  await mkdir(path.join(OUT, 'vendor'), { recursive: true })
  await mkdir(path.join(OUT, 'assets', 'art'), { recursive: true })
  await mkdir(path.join(OUT, 'assets', 'audio'), { recursive: true })

  const [vendorThree, gameJs, html, css] = await Promise.all([
    buildVendorThree(),
    buildReadableGameJs(audioNames),
    buildHtml(),
    buildCss()
  ])

  await Promise.all([
    writeFile(path.join(OUT, 'index.html'), html),
    writeFile(path.join(OUT, 'style.css'), css),
    writeFile(path.join(OUT, 'game.js'), gameJs),
    writeFile(path.join(OUT, 'game.config.json'), JSON.stringify(GAME_CONFIG, null, 2) + '\n'),
    writeFile(path.join(OUT, 'README.md'), buildReadme(artFiles, audioFiles)),
    writeFile(path.join(OUT, 'vendor', 'three.min.js'), vendorThree),
    ...artFiles.map((f) => copyFile(path.join(ART_DIR, f), path.join(OUT, 'assets', 'art', f))),
    ...audioFiles.map((f) => copyFile(path.join(AUDIO_DIR, f), path.join(OUT, 'assets', 'audio', f)))
  ])

  // Also package a clean ZIP alongside dist/platform for one-click upload
  const zipPath = path.join(ROOT, 'dist', 'one-more-run-platform.zip')
  await rm(zipPath, { force: true })
  execFileSync('zip', ['-rq', '-X', zipPath, '.'], { cwd: OUT })

  console.log('平台导出包目录：dist/platform')
  console.log(`  game.js          ${(Buffer.byteLength(gameJs) / 1024).toFixed(1)} KB (未压缩可读)`)
  console.log(`  vendor/three     ${(Buffer.byteLength(vendorThree) / 1024).toFixed(1)} KB`)
  console.log(`  assets/art       ${artFiles.length} 个文件`)
  console.log(`  assets/audio     ${audioFiles.length} 个文件`)
  console.log(`  压缩包           dist/one-more-run-platform.zip`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

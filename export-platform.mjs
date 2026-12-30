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
      '穿上蓝衣 36 号，和橙衣 35 号小满从 11 岁一路较劲到 74 岁。三分钟主线里，冲上树梢、飞越列车、在雪夜等一等他。也可以和小满或朋友一起滑雪，在山脚看日照金山，穿过白桦林，搭缆车上山，飞跃列车与极光，在篝火旁寄出雪迹。',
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
  'sunrise',
  'promise',
  'promise_pout',
  'youth_ready',
  'youth_steal',
  'youth_reply',
  'elder_breath',
  'elder_medal',
  'empty_seat',
  'recognition',
  'finish_turn',
  'finish_realize',
  'silence_before',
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
  'stunned',
  'strain',
  'again',
  'slip_hand',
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
  // Use the game's real frame list and preload routine, including cut-ins.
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

      build.onResolve({filter:/\.webp$/},args=>({path:path.basename(args.path,'.webp'),namespace:'art'}))
      build.onLoad({filter:/.*/,namespace:'art'},({path:key})=>({
        contents:`export default resolveAsset(ASSETS.art[${JSON.stringify(key)}])`,loader:'js'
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
      'downhill = { period: 260, grade: -0.252, tree: 135, tear: 9 };',
      'downhill = { period: 260, grade: -0.252, tree: cfgNum("grabTreeDistance", 135, 100, 170), tear: 9 };'
    )
    .replace('paceScale = 1;', 'paceScale = cfgNum("paceScale", 1, 0.85, 1.15);')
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
    readFile(path.join(ART_DIR, 'brush.woff2')),
    readFile(path.join(ART_DIR, 'serif.woff2'))
  ])
  // Inline subsetted WOFF2 fonts as base64 data URIs so target platforms never need font file uploads.
  let css = rawCss
    .replace(
      /url\(['"]?\.\/art\/brush\.woff2['"]?\)/g,
      `url('data:font/woff2;base64,${brushBuf.toString('base64')}')`
    )
    .replace(
      /url\(['"]?\.\/art\/serif\.woff2['"]?\)/g,
      `url('data:font/woff2;base64,${serifBuf.toString('base64')}')`
    )
    .replace(/url\(['"]?\.\/art\/([^'")]+)['"]?\)/g, "url('./assets/art/$1')")
  return css
}

function buildReadme(artFiles, audioFiles) {
  return `# 《再来一次 · One More Run》V8.0「我们去滑雪吧」平台编辑包

主线贴近小满按 Q 或点「扬雪」。试着从白桦坡左侧冲上树梢雪桥，在落日岭借风穿过列车的金雾，在暮松镇一起踏过浅水。通关后选「回到那一年」，能在相册看到这趟滑行留下的印记，穿上橙衣挑战自己的雪迹。

从封面或相册进「一起滑雪」。独自玩选「和小满滑」，同机双人选「和朋友滑」。两人先停在山脚等日出。停留约十秒，金光会照亮主峰。想随时出发，按空格或轻点画面唤出「一起出发」。出发后可以一直滑下去。按 V 或点山峰图标停下观景，停稳后界面自动淡出，点画面唤醒，再按 V 或点继续图标出发。按 C 或点相机保存照片。每幕 600 米，压弯、滑蓝冰和过灯廊会奏响风铃与拨弦。第三幕从 24 米冰瀑飞向镜面湖。

听到小满的邀请后跟着红旗向右滑入缆车站，双人中任一人进站即可同行。直滑可越过车站，前面还会遇到。坐缆车上山后，两人在山巅短暂停留，随后一起出发。五连跃全程 2,100 米，从山顶飞过云海、冰瀑、索道、列车和烟花门。雪檐前松开俯身能弹得更高，空中按住方向键转体，落地前按住俯身加速。蓝衣用 A、D 转向，空格俯身，Q 扔球。橙衣用左右键转向，↑ 俯身，斜杠扔球。触屏各用半边。手柄用左摇杆、A 和 X。滑行时按 Tab 或暂停后打开「操作与设置」换同伴。并肩压弯，等丝带变金再一起回正。高架道前 50 米，看到丝带发光就俯身向外拉，绷紧变金后在 1.2 秒内松手。下方搭档可接住屋顶风铃铺出的金路。蓝衣左、橙衣右，各过星门再向湖心靠近。穿过断桥后的星门能给搭档开路，沿金色快线飞过列车。灯廊轮流接光三次，冰洞中靠近，出洞一起松手击掌。山脚篝火旁点「再滑一会儿」就和当前同伴进入下一段雪原。点「存图与雪迹」可保存四格明信片、分享或回寄。G 返回进入来源，R 在雪原和缆车段回到清晨，下坡则从峰顶重滑。

在封面设置里选择「打开好友雪迹」导入 .snow 文件。主线换位赛用 #ski= 链接，V5.1 起支持「给他留一招」。下坡支持 V6.0 和 V6.1 旧雪迹，新录制及回信支持 V6.2 及更新版本。合拍用 #starlight= 链接，接收者会穿上另一个号码，从峰顶沿朋友录下的雪迹滑到山脚，再回寄自己的雪迹。链接和文件都不含照片。仅使用本机存储，无需联机服务。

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
    └── audio/          # ${audioFiles.length} 个 MP3 采样（54 个乐器采样 + 18 个动作和非语言人声采样 + 5 个英文配音和欢呼文件）
\`\`\`

---

## 2. 给目标平台 Agent 的精准接入步骤

### 步骤 A：Three.js 引入方式（请平台 Agent 自主判断）
- **方案 1（开箱零配置，推荐）**：保留 \`vendor/three.min.js\` 及 \`index.html\` 中的 \`<script defer src="./vendor/three.min.js"></script>\`。该文件已把 \`THREE\` 和 \`RoundedBoxGeometry\` 合并挂载到 \`window.THREE\`，离线与在线都零外链。
- **方案 2（若目标平台自带全局 Three.js）**：可移除 \`vendor/three.min.js\` 与该 \`<script>\` 标签，确保平台注入 \`window.THREE\` 即可。\`game.js\` 内部已经内置 \`RoundedBoxGeometry\` 兜底实现，即使平台版 Three.js 不含 \`examples/jsm\` 也不会报错。

### 步骤 B：素材路径替换（若平台上传素材后分配了新 URL）
- **所有 ${artFiles.length} 张 WebP 图片 + ${audioFiles.length} 个 MP3** 的路径全部集中在 \`game.js\` 顶部唯一的 \`ASSETS\` 对象里：
  - \`ASSETS.art\`：替换 ${artFiles.length} 张 WebP 的 URL（含 \`cover\`，运行时会自动同步到 \`.cover-art\` 背景）；
  - \`ASSETS.audio\`：替换 ${audioFiles.length} 个 MP3 的 URL；
- **字体无需上传**：马善政毛笔体（\`Ink\`）与思源宋体（\`Pines\`）子集已直接以 \`data:font/woff2;base64,...\` 内联在 \`style.css\` 中。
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
| \`sunrise.webp\` | \`sunrise\` | 山脚、缆车和山巅下坡共用的手绘雪峰与湖谷，保留原构图，太阳由游戏绘制 |
| \`promise.webp\` | \`promise\` | 第 1 关（11 岁）终点：小满不服气竖食指 |
| \`promise_pout.webp\` | \`promise_pout\` | 小满压眉鼓腮，阿川忍笑 |
| \`youth_ready.webp\` | \`youth_ready\` | 小满握杖准备开口 |
| \`youth_steal.webp\` | \`youth_steal\` | 阿川抢先举指，小满愣住 |
| \`youth_reply.webp\` | \`youth_reply\` | 小满举指还嘴 |
| \`elder_breath.webp\` | \`elder_breath\` | 两人扶膝喘气，金银牌入画 |
| \`elder_medal.webp\` | \`elder_medal\` | 小满举指，阿川胸前佩着红绶带金牌 |
| \`gold.webp\` | \`gold\` | 葬礼 · 黑手套紧握 1 号金牌特写 |
| \`mourners.webp\` | \`mourners\` | 葬礼 · 雪地里黑衣悼念人群与沉默的阿川 |
| \`empty_seat.webp\` | \`empty_seat\` | 亲友席三镜共用的空位和人群底图，右侧叠加阿川表情 |
| \`silver.webp\` | \`silver\` | 葬礼 · 灵台、遗像、银牌与旁侧雪板 |
| \`breath.webp\` | \`breath\` | 葬礼 · 阿川吐出一口白气 |
| \`witnesses.webp\` | \`witnesses\` | 葬礼 · 前景剪影（叠加在 3D 履带车脱钩实时演出上） |
| \`alarm.webp\` | \`alarm\` | 葬礼 · 脱钩后悼念宾客惊呼 |
| \`turn.webp\` | \`turn\` | 葬礼 · 阿川转头看向灵台 |
| \`skis.webp\` | \`skis\` | 葬礼 · 35 号旧雪板特写 |
| \`resolve.webp\` | \`resolve\` | 葬礼 · 阿川眼神骤燃（弹出「追上去！」按钮） |
| \`grab_skis.webp\` | \`grab_skis\` | 出发镜 1：抓起雪板 |
| \`buckle.webp\` | \`buckle\` | 出发镜 2：扣紧雪靴卡扣 |
| \`push_off.webp\` | \`push_off\` | 出发镜 3：黑大衣踩着老友雪板撑杖俯冲出发 |
| \`strain.webp\` | \`strain\` | 刹雪后阿川咬紧牙关，侧身拉住铜把手 |
| \`slip_hand.webp\` | \`slip_hand\` | 黑手套脱离木棺后的 0.45 秒特写 |
| \`stunned.webp\` | \`stunned\` | 过白后阿川怔住的 1.1 秒特写 |
| \`again.webp\` | \`again\` | 35 号竖指邀约，随后切到阿川的笑意 |
| \`recognition.webp\` | \`recognition\` | 阿川眼含泪光，松开嘴角，等玩家应战 |
| \`finish_turn.webp\` | \`finish_turn\` | 两人扶膝回看 |
| \`finish_realize.webp\` | \`finish_realize\` | 小满愣住，手仍在膝上 |
| \`silence_before.webp\` | \`silence_before\` | 老人含泪，右侧留着雪橇和橙帽 |
| \`rejuv_old.webp\` | \`rejuv_old\` | 终局逆龄插切①（25%）：74 岁黑衣咬牙狂追 vs 小满挑衅坏笑 |
| \`rejuv_youth.webp\` | \`rejuv_youth\` | 终局逆龄插切②（云海飞跃最高点）：24 岁黑发双人腾空对视大笑 |
| \`rejuv_kid.webp\` | \`rejuv_kid\` | 终局逆龄插切③（73%）：11 岁正面阳光冲刺大笑 |
| \`finish_wait.webp\` | \`finish_wait\` | 终局等待帧：小满赢了大笑但未举手，阿川双手扶膝等玩家主动按下空格 |
| \`finish.webp\` | \`finish\` | 终局举手爆发帧（与 \`finish_wait\`、\`silence\` 像素级同机位） |
| \`silence.webp\` | \`silence\` | 终局叠化后的现实帧：只剩 74 岁白发黑衣阿川举着食指落泪，远处棺材与橙帽 |

> **关于字体**：\`Ink\`（马善政毛笔体）与 \`Pines\`（思源宋体）均为仅包含游戏用字的子集字体，已直接 base64 内联在 \`style.css\` 中，无需上传 \`.ttf\` 文件。若后续修改或新增中文文案，请注意未收录的汉字会自动回退到系统宋体。

### 3.2 音频采样（\`assets/audio/\`）
- 保留中文字幕，英文配音含 39 条对白和 4 声腾空欢呼。首跳落地后小满回头扬雪。青年赛躲开时只有扫空声，回敬成功才出现「想得美！」和阿川的笑声。
- **10 个 Sound 动作音效**。snow_edge、snow_fan、snow_glove 用于扬雪，ski_air、ski_landing 用于飞跃和触地，hitch_jolt、hitch_pin 用于脱钩，brass_grab、wood_flex1、wood_flex2 用于抓握。
- **8 个关键事件/人声采样**：\`breath.mp3\`（抓握时的喘息）、\`snap_rope.mp3\`（断绳/脱手）、\`creak_grip.mp3\`（抓握木头咯吱）、\`crowd_gasp.mp3\`（葬礼人群惊呼）、\`laugh_kid.mp3\`（少年大笑）、\`laugh_tease.mp3\`（挑衅笑）、\`laugh_warm.mp3\`（老友爽朗笑）、\`sob_quiet.mp3\`（留存采样，新版结尾不与老人声线重叠）。
- **6 个雪原乐器采样**。OpenAI Sound 生成了尼龙弦吉他 \`nylon50/57/64\` 和木笛 \`flute62/69/76\`。选同伴、缓坡、下坡分别从《晴雪同行》的前奏、主段和副段进入，主线最后一关单独使用 \`return\`。
- **48 个真实乐器采样（VSCO 2 CE，CC0）**：\`piano37~93\`（14）、\`soft53~77\`（5）、\`cello36~64\`（5）、\`bow55~83\`（5）、\`pluck55~83\`（5）、低音提琴（3）、大提琴短弓（4）和颤弓（3）、圆号（3）、定音鼓（1）。由 \`Score\` 引擎按 MIDI 音高实时变调编排。开启声音进入雪原时会等待所需采样解码，加载失败可原地重试。

---

## 4. 不可触碰的 6 条复刻红线（给后续改代码的 Agent）

1. **严禁破坏终局匹配剪辑与 800ms 绝对静音**：\`finish_wait\` → 玩家按空格举手（\`finish\` 持续 \`1.05s\`）→ **在静音的 0.8 秒内从右向左叠化到** \`silence\`；同时 \`music.hardCut()\` 必须在混响总线**之后**的 \`master\` 节点 8ms 内切死全部尾音，强制保持 \`0.8s\` 绝对真空，\`2.0s\` 落泪吸气，\`2.8s\` 逐字出现「……再来一次。」。
2. **严禁恢复街机 HUD**：保持电影级无 HUD 画面，禁止加回速度表（KM/H）、旗门计分、顶部进度条、冲线秒差或逆龄年份文字弹窗。
3. **严禁破坏胜负铁律与防放水机制**：前 3 关必须由阿川获胜才进入过场（落后时小满在红线前急停，1.2 秒后回到末弯，连续两次失手后按住俯身获得转向辅助）；第 5 关阿川先蹬雪，小满在 0.48 秒后追上来。跟滑时依次由橙、蓝、橙反超。两人过线先后按真实滑行时间计算。

4. **严禁在追棺材抓握段弹出「请松开空格」或失败重来**：必须同时接住玩家“主动提前松手（\`release\`）”与“死按到底被惯性撕脱（\`torn\`）”两条路径。
5. **严禁修改 3D 机位去拍人物正面特写**：所有面部表情与逆龄演技均由 2D 原画帧承担，3D 仅负责背影/侧后追尾、过肩看巨树与葬礼履带车脱钩实时演出。
6. **保留启动图片 \`img.decode()\` 预解码与独立 \`#answer\` 图层**：确保终局 \`finish_wait → finish → silence\` 切换零白闪、零掉帧。

---

## 5. 操作与快速验收清单

- 连跳时可以一直按住俯身，把落地的冲力带进下一跳。云海中的木桥和最后的小溪分别呼应青年赛和少年赛。
- 俯身上坡，在台沿松键弹射，空中转向或再按俯身做动作。落地时按住俯身可爆冲，一直按住也能自动起跳。深压弯后回正、贴近路边物体和小满均能提速。
- **操作**：\`← / →\` 或 \`A / D\`（触屏横向拖动）转向；按住 \`空格\`（触屏右下按钮）俯身加速或重逢应战，按住 E 抓住雪橇，松开 E 放手；\`P / Esc\` 暂停；\`M\` 静音；\`F\` 全屏；第 3 关可按住 \`R\` 回头看小满。
- **验收**：
  1. 封面点击「开始故事」有声音、无控制台报错；
  2. 前三关试滑蓝冰、林间两条分路与雪夜尾流。落后时只重滑末弯，连续失手两次后按住俯身可辅助过弯，松手仍需重滑。
  3. 葬礼 13 镜含履带越过积雪、车尾回弹、插销脱出、牵引环分离与插销翻落雪地的 3D 演出，按「追上去！」播放 3 镜换板出发；
  4. 第 4 关绕雪堆追近雪橇，按住 E（触屏按住「抓住」）抓握约 5.9 秒，巨树从雪橇上方清晰逼近，两条分支都要让金色丝带随雪橇走树左侧，阿川撑双杖走右侧。过白后是橙衣背影、阿川怔住、小满举指、阿川含泪笑。重新按住空格或「俯身」才出发。
  5. 第 5 关依距离选择双人插画或实景远景。三次逆龄停顿冻结双方，最后压弯和冲线一镜到底。
  6. \`finish_wait\` 静等 3.4s 出现「再来一次！」，按下空格举手 1.05 秒后用 0.8 秒叠化到暴风雪 \`silence\`，声音彻底归零 0.8s 后再起冷风、吸气、老年阿川的低语、逐字字幕与钢琴。
`
}

async function main() {
  const artFiles = IMAGE_KEYS.map(key=>key+'.webp')
  const audioFiles = (await readdir(AUDIO_DIR)).filter((f) => f.endsWith('.mp3')).sort()
  const audioNames = audioFiles.map((f) => f.slice(0, -4))

  const available=await readdir(ART_DIR)
  // Verify all declared art keys exist
  for (const key of IMAGE_KEYS) {
    if (!available.includes(`${key}.webp`)) {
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

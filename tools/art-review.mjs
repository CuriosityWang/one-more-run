import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createServer } from 'vite'

// Capture the actual game from its cover using just input, a fixed landscape
// seed and a controlled frame clock. Never place the camera or the skiers.
const [round = new Date().toISOString().replace(/[^0-9]/g, ''), previous, ...only] = process.argv.slice(2)
const root = 'preview/art-review'
const routes = {
  morning: { w: 1280, h: 720, wait: 16, seed: 1989 },
  fast: { w: 1440, h: 810, wait: 1, seed: 35, fast: true },
  phone: { w: 390, h: 844, wait: 36, seed: 1234, touch: true },
  split: { w: 844, h: 390, wait: 0.6, seed: 36, split: true, touch: true, low: true },
  land: { w: 844, h: 390, wait: 1, seed: 35, touch: true },
  small: { w: 568, h: 320, wait: 1, seed: 35, split: true, touch: true },
  duet: { w: 1152, h: 686, wait: 11.6, seed: 35, split: true },
  hop: { w: 1280, h: 720, wait: 16, seed: 1989, jump: true },
  tallHop: { w: 390, h: 844, wait: 16, seed: 1989, jump: true, touch: true },
  cross: { w: 1280, h: 720, wait: 16, seed: 1989, jump: true, turn: true },
  pass: { w: 980, h: 640, wait: 1, seed: 35, pass: true }
}
if (previous) assert.match(previous, /^[a-zA-Z0-9_-]+$/)
assert.match(round, /^[a-zA-Z0-9_-]+$/)
const names = only.length ? only : Object.keys(routes)
for (const key of names) assert(Object.hasOwn(routes, key), '未知路线 ' + key)
const dir = join(root, round)
const compare = previous && previous !== '-'
const baseline = compare ? JSON.parse(await readFile(join(root, previous, 'frames.json'), 'utf8')) : {}
const frames = {}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const revision =
  git('rev-parse', '--short', 'HEAD') +
  (git('status', '--porcelain', '--', 'src', 'index.html') ? ' + 本地改动' : '')
await mkdir(root, { recursive: true })
await mkdir(dir)

const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  plugins: [
    {
      name: 'art-review',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('/src/main.ts')) return
        const seed = 'landscapeSeed = Math.floor(Math.random() * 0x100000000)'
        assert(code.includes(seed), '请核对雪原种子的入口')
        return (
          code.replace(seed, 'landscapeSeed = window.reviewSeed') +
          '\nwindow.reviewState = () => ({field,transition,buffering,paused})\n'
        )
      }
    }
  ]
})
await server.listen()
let browser
try {
  browser = await chromium.launch({ channel: 'chromium', args: ['--mute-audio'] })
  for (const key of names) {
    await capture(key, routes[key])
    console.log(key, '已累计采集', Object.keys(frames).length, '帧')
  }
  await writeFile(join(dir, 'frames.json'), JSON.stringify(frames, null, 2) + '\n')
  const board = await readFile(new URL('./art-board.html', import.meta.url), 'utf8')
  const data = JSON.stringify({
    revision,
    round,
    previous: compare ? previous : null,
    frames,
    base: baseline
  })
  await writeFile(
    join(dir, 'index.html'),
    board.replace('/*FRAMES*/', () => data.replaceAll('<', '\\u003c'))
  )
  console.log(join(dir, 'index.html'))
} finally {
  await browser?.close()
  await server.close()
}

async function capture(key, { w, h, wait, seed, fast, split, touch, pass, low, jump, turn }) {
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    isMobile: !!touch,
    hasTouch: !!touch,
    reducedMotion: low ? 'reduce' : 'no-preference'
  })
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || (m.type() === 'warning' && m.text().includes('WebGL'))) issues.push(m.text())
  })
  await page.addInitScript(
    ({ seed, jump }) => {
      window.reviewSeed = seed
      let time = 0,
        queue = []
      const start = new WeakMap()
      window.requestAnimationFrame = (fn) => queue.push(fn)
      window.advance = (count = 1) => {
        for (let i = 0; i < count; i++) {
          const current = queue
          queue = []
          time += jump ? 1000 / 60 : 50
          for (const f of current) f(time)
          // CSS fades must follow the same clock even on slow GPUs.
          for (const a of document.getAnimations()) {
            if (!start.has(a)) {
              start.set(a, time)
              a.pause()
            }
            a.currentTime = time - start.get(a)
          }
        }
      }
    },
    { seed, jump }
  )
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#app.loaded')
  await page.evaluate(() => advance(2))
  await page.waitForTimeout(500)
  await page.click('#starlight')
  await page.click(split ? '#split-select' : '#solo-select')
  await page.waitForFunction(() => !reviewState().buffering, null, { polling: 40 })

  async function seek(phase, at, save = true) {
    const id = key + '-' + phase + '-' + at
    const state = await page.evaluate(
      ({ phase, at }) => {
        for (let j = 0; j < 2600; j++) {
          const { field, transition, paused } = reviewState()
          if (paused) throw Error('意外暂停')
          if (field && !transition) {
            const m = field.model
            const scene =
              field.kind === 'starlight' ? 'down' : m.atFoot ? 'dawn' : m.riding ? 'lift' : 'trail'
            const value = scene === 'dawn' ? m.waited : scene === 'lift' ? m.liftTime : m.progressS
            if (phase === scene && value + 0.00001 >= at)
              return {
                scene,
                value: +value.toFixed(2),
                time: +field.run.time.toFixed(2),
                text: document.getElementById('valley-banner').textContent
              }
          }
          if (phase === 'down' && field?.kind === 'starlight' && !transition && field.model.progressS >= 180)
            drive(field.model)
          advance()
        }
        throw Error('未抵达 ' + phase + ' ' + at)
      },
      { phase, at }
    )
    if (!save) return
    const configuration = routes[key]
    if (compare) {
      assert(baseline[id], '对照轮缺少 ' + id + '，请用相同的取景清单重采')
      assert.deepEqual(baseline[id].configuration, configuration, id + ' 对照机位不同')
    }
    const tolerance = phase === 'dawn' || phase === 'lift' ? 0.051 : 2.1
    assert(state.value - at < tolerance, id + ' 错过了检查点')
    if (compare) assert(Math.abs(state.value - baseline[id].value) < tolerance, id + ' 两次画面未对齐')

    await page.screenshot({ path: join(dir, id + '.jpg'), quality: 94, type: 'jpeg' })
    frames[id] = { configuration, ...state }
    assert.deepEqual(issues, [])
  }
  for (const t of [0.5, 2.5, 4, 5, 7, 8.5, 10, 12.5, 16, 22, 30, 35]) if (t < wait) await seek('dawn', t)
  await seek('dawn', wait, false)
  await page.keyboard.press('Space')
  // Play the full takeoff and landing. A single picture at the crest
  // misses both the zoom on release and the first frame of the landing.
  if (jump) {
    const press = async (leg, start, release) => {
      await seek(leg, start)
      await page.keyboard.down('Space')
      await seek(leg, release)
      await page.keyboard.up('Space')
    }
    await press('trail', 46, 58)
    for (const s of [62, 70, 75, 81, 84, 90, 95]) await seek('trail', s)
    await press('trail', 191, 206)
    for (const s of [206.5, 207, 217, 232, 239]) await seek('trail', s)
    await seek('trail', 440, false)
    await page.keyboard.down('d')
    await page.evaluate(() => advance(54))
    await page.keyboard.up('d')
    await seek('down', 9)
    if (turn) await page.keyboard.down('a')
    await page.keyboard.down('Space')
    await seek('down', turn ? 22 : 15)
    await page.keyboard.up('Space')
    if (turn) {
      await seek('down', 30)
      await page.keyboard.up('a')
      await seek('down', 35)
      await page.keyboard.down('Space')
      await seek('down', 48)
      await page.keyboard.up('Space')
      await page.keyboard.down('d')
      for (const s of [52, 53, 53.5, 54, 55, 58, 65]) await seek('down', s)
      await page.keyboard.up('d')
    } else {
      for (const s of [17, 22, 28, 35, 41, 48, 52, 57]) await seek('down', s)
      await press('down', 62, 70)
    }
    for (const s of [75, 88, 92, 100, 115, 135, 155, 165, 174]) await seek('down', s)
    await page.close()
    return
  }
  if (fast) await page.keyboard.down('w')
  for (const s of [17, 30, 47, 50, 67, 85, 144, 150, 198, 242, 275, 300, 334, 362, 388, 414, 436])
    await seek('trail', s)
  if (fast) await page.keyboard.up('w')
  if (pass) {
    for (const s of [
      465, 490, 510, 520, 527, 545, 555, 570, 590, 603, 625, 650, 668, 680, 705, 720, 740, 750, 765, 780, 800,
      820, 835, 850, 865, 895, 945, 984, 1040, 1080, 1110, 1125, 1160, 1240, 1480, 1690, 1710, 1820, 2040,
      2170, 2300, 2380, 2460
    ])
      await seek('trail', s)
  } else {
    await seek('trail', 440, false)
    const right = split ? 'ArrowRight' : 'd'
    await page.keyboard.down(right)
    await page.evaluate(() => advance(18))
    await page.keyboard.up(right)
    for (const s of [460, 468, 479, 490, 497, 505]) await seek('trail', s)
    for (const t of [0.5, 2.6, 5, 7, 8.5, 9.5, 10.6, 11.4, 11.9, 12.2, 12.6, 13.4, 14]) await seek('lift', t)
    await page.evaluate(downhillPilot)
    for (const s of [
      9, 15, 28, 43, 55, 65, 75, 84, 92, 105, 115, 135, 155, 170, 180, 205, 230, 255, 295, 335, 361, 485, 521,
      593, 610, 655, 683, 714, 852, 981, 1005, 1052, 1075, 1098, 1266, 1377, 1394, 1412, 1440, 1465, 1528,
      1599, 1640, 1835, 1852, 1870, 1918, 1946, 1987, 2085
    ])
      await seek('down', s)
    const earned = await page.evaluate(() => {
      const d = reviewState().field.model.director
      return [d.roofAt, d.herdAt, d.relayAt, d.auroraAt, d.finaleAt].map((t) => t >= 0)
    })
    assert(earned.every(Boolean), key + ' 未触发全部五幕配合 ' + earned)
  }
  await page.close()
}

// Use the same controls as a player to collect the five postcard moments.
// In solo mode the actual assistant steers the other skier.
function downhillPilot() {
  const held = new Set()
  function key(code, on) {
    if (held.has(code) === on) return
    if (on) held.add(code)
    else held.delete(code)
    window.dispatchEvent(
      new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })
    )
  }
  let ready
  window.drive = (m) => {
    const s = m.progressS
    const [a, b] = m.pair
    const target = (f, x) => {
      const delta = x - f.offset - f.vx * (f.ice > 0.37 ? 0.285 : 0.12)
      return Math.abs(delta) > 0.6 ? Math.sign(delta) : 0
    }
    let steerA = 0,
      steerB = 0,
      shoot = false
    if (s > 246 && s < 289 && !m.director.throws) {
      if (m.tension) ready ??= m.run.time
      shoot = ready === undefined || m.run.time < ready + 0.18
      if (ready === undefined) steerA = -1
    }
    if (s > 305 && s < 400) steerB = target(b, 6)
    let lane
    if (s > 490 && s < 606 && !m.soloAssist) lane = 4
    if (s >= 606 && s < 677) lane = 10
    if (s >= 677 && s < 793) lane = 2.35
    if (s > 1004 && s < 1242) lane = 9.4
    if (s >= 1338 && s < 1391) lane = 3
    if (s >= 1400 && s < 1799) lane = 7.7
    if (s >= 1808 && s < 1916) lane = 1.25
    if (lane) {
      steerA = target(a, -lane)
      steerB = target(b, lane)
    }
    const tuck = s >= 1823 && s < 1919
    key('Space', shoot || tuck)
    key('KeyA', steerA < 0)
    key('KeyD', steerA > 0)
    if (!m.soloAssist) {
      key('ArrowUp', tuck)
      key('ArrowLeft', steerB < 0)
      key('ArrowRight', steerB > 0)
    }
  }
}

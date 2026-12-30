import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import {
  cabinScale,
  circuit,
  deck,
  gondolaAt,
  liftYaw,
  shoulder,
  span,
  terminalX,
  terminalZ,
  wheelRadius,
  wireHeight
} from '../src/liftPath.ts'
import { ZenCourse, ZenPlay, sectionLength, stationMetres } from '../src/zenCourse.ts'

const rest = { steer: 0, tuck: false }
const still = { blue: rest, orange: rest }

test('缆车上山时雪板位置和雪道时钟不动，晨光按乘车时间继续转白', () => {
  const game = new ZenPlay(() => {}, 35)
  game.watchDawn()
  game.tick(1, still)
  game.depart()
  const fast = { steer: 0, tuck: true }
  for (let i = 0; i < 900 && !game.boarding; i++) {
    fast.steer = game.progressS >= 435 && game.chuan.offset < 7 ? 1 : 0
    game.tick(0.05, { blue: fast, orange: rest })
  }
  assert.ok(game.boarding)
  const before = game.morningTime,
    s = game.progressS,
    clock = game.run.time
  assert.ok(game.daylight < 0.25)
  game.liftTime = 0
  game.tick(11.4, still)
  assert.equal(game.progressS, s)
  assert.equal(game.run.time, clock)
  assert.equal(game.morningTime, before + 11.4)
  assert.ok(game.daylight > 0.9)
})

test('四处站点都提前显示进站提示，站牌到眼前时提示已收起', () => {
  const game = new ZenPlay(() => {}, 1989)
  for (let i = 0; i < 4; i++) {
    const gate = stationMetres + sectionLength * i
    for (const d of [106, 52, 30, 15, 10]) {
      for (const skier of game.pair) skier.s = gate - d
      if (d >= 52) assert.match(game.banner, /缆车站/)
      else assert.equal(game.banner, '')
    }
  }
})

test('雪岸与木屋墙脚相接，退到站房以外恢复山谷原本的落差', () => {
  for (let section = 0; section < 4; section++) {
    const gate = stationMetres + section * sectionLength
    for (const seed of [35, 36, 1234, 1989]) {
      const c = new ZenCourse(seed)
      const center = c.center(gate) + c.width(gate) + 1.45 + 5.6
      for (let dx = -4.6; dx <= 4.6; dx += 0.1)
        for (const dz of [-3.3, 3.3]) {
          const x = center + dx * Math.cos(-0.28) + dz * Math.sin(-0.28)
          const s = gate + dx * Math.sin(-0.28) - dz * Math.cos(-0.28)
          const diff = c.surface(s, x - c.center(s)) - c.height(gate)
          assert.ok(Math.abs(diff) < 0.18, '地基高差 ' + diff + ' m')
        }
      assert.equal(c.surface(gate, c.width(gate) - 1), c.height(gate))
      if (section === 1) assert.ok(c.surface(gate, 80) < c.height(gate) - 20)
    }
  }
})

test('两端回转轮接住双索，真实吊厢包围盒绕行一周不会穿入雨棚、支柱或雪坡', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }
  })
  t.after(() => vite.close())
  const { gondola } = await vite.ssrLoadModule('/src/valley.ts')
  const cabin = gondola()
  cabin.computeBoundingBox()
  const { min, max } = cabin.boundingBox
  const hubX = terminalX + wheelRadius * Math.cos(liftYaw)
  const hubZ = terminalZ - wheelRadius * Math.sin(liftYaw)
  assert.ok(Math.abs(hubX + 4.3) + 1.85 < 11.5 / 2 && Math.abs(hubZ) + 1.85 < 8.9 / 2)
  let roof = Infinity,
    terrain = Infinity,
    last = gondolaAt(0)
  for (let i = 0; i <= 8192; i++) {
    const at = gondolaAt((i * circuit) / 8192)
    const { s, x, y, yaw } = at
    assert.ok(Math.hypot(s - last.s, x - last.x, y - last.y) < 0.05)
    const contact = Math.min(span, Math.max(0, s))
    assert.ok(Math.abs(Math.hypot(x - wheelRadius, s - contact) - wheelRadius) < 1e-7)
    assert.ok(Math.abs(wireHeight(contact) - y - 2.8 * cabinScale) < 1e-7)
    const bottom = y + min.y * cabinScale
    if (s < 15) roof = Math.min(roof, bottom - 9.53)
    for (const a of [min.x, max.x])
      for (const b of [min.z, max.z]) {
        const lateral = x + cabinScale * (a * Math.cos(yaw) + b * Math.sin(yaw))
        const u = s + cabinScale * (a * Math.sin(yaw) - b * Math.cos(yaw))
        terrain = Math.min(terrain, bottom - shoulder(lateral, u))
        for (const tower of [0, span / 2, span])
          assert.ok(Math.hypot(lateral - wheelRadius, u - tower) > 1.85)
      }
    last = at
  }
  assert.ok(roof > 0.55, '站顶净空 ' + roof)
  assert.ok(terrain > 0.58, '雪坡净空 ' + terrain)
  assert.deepEqual(last, gondolaAt(0))
})

test('山肩四边都回到谷底，上站木屋底下是完整的雪台', () => {
  for (let x = -98; x <= 248; x += 2) {
    for (const s of [-64, 244]) assert.ok(shoulder(x, s) < -100)
  }
  for (let s = -64; s <= 244; s += 2) {
    for (const x of [-98, 248]) assert.ok(shoulder(x, s) < -100)
  }
  for (let x = 10; x < 23; x++) for (let s = span + 3; s < span + 14; s++) assert.equal(shoulder(x, s), deck)
})

test('第二站远景有高低错落的脊线，外侧次脊逐渐降低', () => {
  const ridge = (x) => Math.max(...Array.from({ length: 121 }, (_, j) => shoulder(x, 50 + j)))
  assert.ok(ridge(52) - ridge(75) > 5)
  assert.ok(ridge(116) - ridge(52) > 20)
  const contour = [116, 136, 162, 188, 207].map(ridge)
  for (let i = 1; i < contour.length; i++) assert.ok(contour[i] < contour[i - 1] - 10)
})

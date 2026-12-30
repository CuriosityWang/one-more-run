import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import { ZenPlay, sectionLength, stationMetres, rideDuration, summitTime } from '../src/zenCourse.ts'
import { cable, chairPose, deck, span } from '../src/liftPath.ts'

const idle = { steer: 0, tuck: false }
const right = { steer: 1, tuck: false }
const toss = { ...idle, action: true }
const tick = (m, blue = idle, orange = idle, dt = 1 / 60) => m.tick(dt, { blue, orange })
const glide = (m, until, blue, orange) => {
  const end = m.run.time + 90
  while (m.progressS < until && m.run.time < end) tick(m, blue, orange)
  assert.ok(m.progressS >= until)
}

test('清晨缓坡完整演出邀请。直滑、俯身或只由小满滑到右边都能越站继续', () => {
  for (const solo of [true, false])
    for (const tuck of [false, true]) {
      const m = new ZenPlay(() => {}, 1234)
      m.soloAssist = solo
      let lead = 0,
        point = 0,
        first = 0
      const lines = new Set()
      while (m.progressS < sectionLength * 4 && m.run.time < 150) {
        tick(m, { steer: 0, tuck }, { steer: 0, tuck })
        if (m.banner.includes('：')) lines.add(m.banner)
        if (m.progressS > 390 && m.progressS < 505) lead = Math.max(lead, m.xiao.offset)
        if (!first && m.progressS >= stationMetres) first = m.run.time
        point = Math.max(point, m.peakGesture)
        assert.equal(m.boarding, false)
      }
      assert.ok(m.progressS >= sectionLength * 4)
      assert.ok(tuck ? first < 28 : first > 35 && first < 42)
      assert.equal(point, solo ? 1 : 0)
      assert.ok(solo ? lead > 9 : lead < 2)
      assert.deepEqual(
        [...lines],
        ['小满：看见那座山了吗？', '阿川：怎么？', '小满：敢从上面滑下来吗？', '阿川：你先别摔了。']
      )
    }
})

test('先前靠边、进站前停下观景、换人都不会误乘。错过后可从下一座站上山', () => {
  for (const state of ['coast', 'view', 'partner']) {
    const m = new ZenPlay(() => {}, 35)
    glide(m, state === 'coast' ? 140 : 468, right)
    assert.ok(m.chuan.offset > 8)
    if (state === 'view') {
      m.toggleView()
      for (let i = 0; i < 300; i++) tick(m, right)
      assert.ok(m.stopped && !m.boarding && !m.banner)
      m.toggleView()
    }
    if (state === 'partner') m.toggleSoloAssist()
    while (m.progressS < 560) {
      tick(m)
      assert.ok(!m.boarding)
    }
    glide(m, 1000)
    while (m.progressS < 1130 && !m.boarding) tick(m, right)
    assert.ok(m.boarding)
    assert.equal(m.station, 1120)
  }
})

test('任一真人可沿站前旗帜入站，双人各自操控。途中暂停雪道时钟，抵达后仍保留同行方式', () => {
  for (const section of [0, 1, 2, 3, 7, 14])
    for (const guest of ['blue', 'orange', 'solo']) {
      const m = new ZenPlay(() => {}, 1234, section)
      m.soloAssist = guest === 'solo'
      const gate = sectionLength * section + stationMetres
      assert.equal(m.station, gate)
      glide(m, gate - 85)
      assert.match(m.banner, /缆车站/)
      const orange = guest === 'orange'
      while (!m.boarding && m.progressS < gate + 12)
        tick(m, orange ? idle : right, orange ? right : idle, 0.12)
      assert.ok(m.boarding, section + ' ' + guest)
      if (guest !== 'solo') {
        // A shoulder bump can move the partner, but cannot steer on their behalf.
        const other = orange ? m.chuan : m.xiao
        assert.equal(other.vx, 0)
        assert.equal(other.pose.lean, 0)
        assert.ok(other.steeredS < 0)
      }
      const s = m.progressS
      const t = m.run.time
      m.liftTime = 0
      tick(m, right, right, summitTime - 0.01)
      assert.ok(m.riding && !m.atSummit && !m.boarding && !m.banner)
      tick(m, idle, idle, 0.01)
      assert.ok(m.atSummit && !m.disembark)
      tick(m, idle, idle, rideDuration - summitTime)
      assert.ok(m.disembark && m.soloAssist === (guest === 'solo'))
      assert.equal(m.progressS, s)
      assert.equal(m.run.time, t)
    }
})

test('慢滑雪球沿真实抛物线飞行。小满中球后还击，分屏任一人可以主动投球或转向闪避', () => {
  for (const solo of [false, true]) {
    const events = []
    const m = new ZenPlay((e) => events.push(e), 22)
    m.soloAssist = solo
    glide(m, 55)
    tick(m, toss)
    assert.equal(m.pelts.length, 1)
    assert.ok(!m.pelts[0].hit && m.xiao.hitAt < 0)
    for (let j = 0; j < 60 * 2; j++) tick(m)
    assert.ok(m.xiao.hitAt > m.chuan.thrownAt)
    assert.equal(m.chuan.hitAt > 0, solo)
    if (!solo) {
      assert.ok(m.xiao.thrownAt < 0)
      tick(m, idle, toss)
      for (let i = 0; i < 60; i++) tick(m)
      assert.ok(m.chuan.hitAt > m.xiao.thrownAt)
    }
    assert.equal(events.filter((e) => e === 'snowball_hit').length, 2)
    assert.equal(events.filter((e) => e === 'snowball_throw').length, 2)
  }
  const m = new ZenPlay(() => {}, 1234)
  m.toggleSoloAssist()
  tick(m, toss)
  for (let i = 0; i < 100; i++) tick(m, idle, right)
  assert.ok(m.xiao.hitAt < 0)
})

test('吊椅全程两侧板尖和人物到镜头之间均在实际渲染三角面上方，峰顶落脚处平整', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }
  })
  t.after(() => vite.close())
  const { liftTerrain } = await vite.ssrLoadModule('/src/chairlift.ts')
  const ground = liftTerrain()
  const p = ground.getAttribute('position')
  const columns = ground.parameters.widthSegments + 1
  const surface = (x, z) => {
    const u = (x - p.getX(0)) / (p.getX(1) - p.getX(0))
    const v = (z - p.getZ(0)) / (p.getZ(columns) - p.getZ(0))
    const i = Math.floor(u) + columns * Math.floor(v)
    const a = u % 1,
      b = v % 1
    return a + b <= 1
      ? (1 - a - b) * p.getY(i) + a * p.getY(i + 1) + b * p.getY(i + columns)
      : (a + b - 1) * p.getY(i + columns + 1) + (1 - a) * p.getY(i + columns) + (1 - b) * p.getY(i + 1)
  }
  let clearance = Infinity
  for (const low of [true, false])
    for (const aspect of [0.36, 390 / 844, 1120 / 695, 2.35]) {
      let last = 0
      for (let frame = 0; frame <= summitTime * 60; frame++) {
        const { s, h, eye } = chairPose(frame / (summitTime * 60), aspect, low)
        assert.ok(s > last && s <= span)
        assert.ok(Math.abs(h + 3 - cable(s)) < 1e-7)
        last = s
        for (const side of [-1, 1])
          for (let i = 0; i <= 32; i++) {
            const u = i / 32
            const x = side * 0.95 * (1 - u) + eye.x * u
            const y = (h - 1.1) * (1 - u) + eye.y * u
            const z = (-s - 1.85) * (1 - u) + eye.z * u
            clearance = Math.min(clearance, y - surface(x, z))
          }
      }
    }
  assert.ok(clearance > 0.45, '最小净空 ' + clearance)
  for (const x of [-9.33, -6.67])
    for (const z of [-136, -134.5, -133]) assert.ok(Math.abs(surface(x, z) - deck) < 1e-3)
})

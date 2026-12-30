import assert from 'node:assert/strict'
import test from 'node:test'
import { winterForest } from '../src/zenForest.ts'
import {
  ZenPlay,
  ZenCourse,
  firstSun,
  fullSun,
  inletEnd,
  lightAt,
  lanternAt,
  stationMetres
} from '../src/zenCourse.ts'

const rest = { steer: 0, tuck: false }
const idle = { blue: rest, orange: rest }
function morning(solo = true) {
  const model = new ZenPlay(() => {}, 1989)
  model.soloAssist = solo
  model.watchDawn()
  return model
}

test('山脚等日出，时间、云色与取景名称变化，雪板、滑行时钟和教程留在起点', () => {
  const m = morning()
  const positions = () => m.pair.map((f) => [f.x, f.y, f.z, f.s, f.pose.speed])
  const before = positions()
  assert.equal(m.vistaName, '雪山之下')
  assert.equal(m.firstView, 1)
  assert.equal(m.ribbonStrength, 0)
  assert.ok(m.stopped && m.quietView)
  m.tick(firstSun, idle)
  assert.equal(m.vistaName, '日照金山')
  m.tick(fullSun - firstSun, idle)
  assert.equal(m.daylight, 0)
  assert.equal(m.quietView, false)
  assert.equal(m.banner, '')
  m.tick(1, idle)
  assert.equal(m.banner, '小满：看见那座山了吗？')
  m.tick(18, idle)
  assert.ok(m.daylight > 0 && m.daylight < 1)
  m.tick(3600, idle)
  assert.equal(m.vistaName, '清晨雪山')
  assert.equal(m.daylight, 1)
  assert.ok(m.stopped && !m.boarding && !m.riding && m.atFoot)
  assert.deepEqual(positions(), before)
  assert.equal(m.run.time, 0)
  m.depart()
  m.tick(1 / 60, idle)
  assert.ok(!m.stopped && !m.atFoot && m.progressS > 8 && m.progressS < 8.1)
  assert.equal(m.daylight, 1)
  assert.equal(m.vistaName, '晨雾白桦林')
})

test('提前出发、交谈中离开或等到天亮，都只邀请一次，随后照常选站乘缆车', () => {
  const invitation = [
    '小满：看见那座山了吗？',
    '阿川：怎么？',
    '小满：敢从上面滑下来吗？',
    '阿川：你先别摔了。'
  ]
  for (const [hz, wait] of [
    [30, 1],
    [60, 10],
    [120, 12.5],
    [60, 17],
    [30, 45]
  ]) {
    for (const solo of [true, false]) {
      const m = morning(solo)
      const lines = []
      let last = '',
        pointed = false,
        sign = false
      const right = { steer: 1, tuck: false }
      for (let i = 0; i < 110 * hz && !m.boarding; i++) {
        if (i === hz * wait) m.depart()
        const turn = m.progressS > stationMetres - 85
        m.tick(1 / hz, { blue: solo && turn ? right : rest, orange: !solo && turn ? right : rest })
        if (m.banner !== last && m.banner.includes('：')) {
          lines.push(m.banner)
          if (wait < fullSun) assert.ok(m.progressS >= 222)
          else assert.ok(m.morningTime >= fullSun)
        }
        last = m.banner
        if (Math.abs(m.peakGesture) > 0.8) {
          pointed = true
          assert.equal(Math.sign(m.peakGesture), wait >= fullSun ? -1 : 1)
        }
        sign ||= last.includes('缆车站')
      }
      assert.deepEqual(lines, invitation)
      assert.equal(pointed, solo)
      assert.ok(sign && m.boarding && m.station === stationMetres)
      assert.equal(m.firstView, 0)
      const time = m.run.time
      m.liftTime = 0
      m.tick(15, idle)
      assert.ok(m.disembark)
      assert.equal(m.run.time, time)
      assert.equal(m.vistaName, '雪山之巅')
      assert.equal(m.soloAssist, solo)
    }
  }
})

test('在小满举杖时出发，仍指向山峰，直到原本的动作收完', () => {
  const m = morning()
  m.tick(12, idle)
  assert.equal(m.peakGesture, -1)
  m.depart()
  m.tick(1 / 60, idle)
  assert.equal(m.peakGesture, -1)
  assert.ok(!m.atFoot && m.progressS > 8)
  m.tick(2.3, idle)
  assert.ok(Math.abs(m.peakGesture) === 0)
  assert.equal(m.banner, '阿川：怎么？')
})

test('起点的薄冰反射平面、雪板高度和两岸相接，进入白桦林后收起倒影', () => {
  const c = new ZenCourse(1989)
  for (let s = -24; s <= inletEnd; s += 0.25) {
    assert.equal(c.mirrorHeight(s), c.height(s))
    assert.equal(c.surface(s, -1.85), c.surface(s, 1.85))
    assert.equal(c.height(s), c.surface(s, 1.85))
  }
  assert.equal(c.polishAt(8), 1)
  for (const x of [-1.85, 1.85]) assert.equal(c.ice(8, x), 1)
  assert.ok(c.polishAt(26) < 1 && c.polishAt(26) > 0)
  assert.equal(c.polishAt(inletEnd), 0)
  for (let s = inletEnd; s < 103; s += 0.1) {
    const fall = c.height(s) - c.height(s + 0.1)
    assert.ok(fall > 0 && fall < 0.06, '冰面过渡坡度异常 ' + s)
  }
})

test('出发后停下观景不会重演开场，从篝火返回也不回到山脚', () => {
  const m = morning()
  m.tick(12, idle)
  m.depart()
  for (let i = 0; i < 70; i++) m.tick(0.05, idle)
  m.toggleView()
  for (let i = 0; i < 600; i++) m.tick(0.05, idle)
  assert.ok(m.viewing && m.stopped && !m.atFoot)
  assert.equal(m.firstView, 0)
  assert.equal(m.daylight, 1)
  m.toggleView()
  const back = new ZenPlay(() => {}, 1989, 1)
  assert.equal(back.vistaName, '落日金云岭')
  assert.equal(back.firstView, 0)
  assert.ok(!back.atFoot && !back.stopped)
})

test('山脚前后整片取景范围都不生成夜间灯笼、灯光或极光，夜幕灯廊照常出现', () => {
  const forest = winterForest(new ZenCourse(1989))
  for (const at of [8, 2100, 8]) {
    forest.update(at)
    if (at === 2100) {
      assert.ok(forest.rows.some((row) => row.arch && row.s === 2100))
      assert.ok(lanternAt(2100))
      continue
    }
    assert.ok(forest.rows.some((row) => row.s < 0))
    for (const row of forest.rows) {
      assert.equal(row.arch, false, '灯笼位置 ' + row.s)
      assert.equal(lightAt(row.s, 3), 0)
    }
  }
})

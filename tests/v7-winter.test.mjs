import test from 'node:test'
import assert from 'node:assert/strict'
import { ZenPlay, sector } from '../src/zenCourse.ts'

const idle = { steer: 0, tuck: false }
const still = { blue: idle, orange: idle }
const wave = { blue: { ...idle, action: true }, orange: idle }
const turn = { blue: { steer: 1, tuck: true }, orange: idle }
const tick = (m, input = still) => m.tick(1 / 60, input)
const skierPos = (m) => m.pair.map((f) => [f.x, f.y, f.z, f.s])
const glide = (m, n, input) => {
  for (let j = 0; j < n; j++) tick(m, input)
}

test('G　观景刹车到静止，等待期间风景时间继续，恢复无位移补偿', () => {
  for (const split of [true, false]) {
    const m = new ZenPlay(() => {})
    if (split) m.toggleSoloAssist()
    glide(m, 42, turn)
    m.toggleView()
    tick(m)
    assert.ok(m.chuan.pose.speed > 0 && !m.stopped)
    glide(m, 120)
    assert.ok(m.stopped && m.pair.every((f) => !f.airborne && f.ground === f.y))
    const pos = skierPos(m),
      t = m.run.time
    glide(m, 300, turn)
    assert.deepEqual(skierPos(m), pos)
    assert.ok(m.run.time > t + 4.99)
    m.toggleView()
    const at = m.progressS
    tick(m)
    assert.ok(!m.stopped && m.progressS > at && m.progressS < at + 0.1)
    glide(m, 120)
    assert.ok(m.progressS > at + 26)
  }
})

test('G　临崖与半空请求等双人过落差再停下，途中可取消', () => {
  for (const kind of [1, 2])
    for (const after of [-10, 16]) {
      const m = new ZenPlay(() => {})
      m.toggleSoloAssist()
      const p = m.course.shape(kind)
      const lip = kind === 1 ? p.lip : p.iceLip
      while (m.progressS < lip + after && m.run.time < 90) tick(m)
      if (after > 0) assert.ok(m.chuan.airborne)
      m.toggleView()
      glide(m, 24)
      assert.ok(!m.stopped)
      glide(m, 300)
      assert.ok(m.stopped && m.pair.every((f) => !f.airborne && f.s > lip + 30 && f.ground === f.y))
      m.toggleView()
      glide(m, 75)
      m.toggleView()
      glide(m, 12)
      m.toggleView()
      glide(m, 100)
      assert.ok(!m.viewing && m.chuan.pose.speed > 15)
    }
})

test('G　并肩滑行时风大靠近再分开，视角空闲拉远，按键回到跟拍', () => {
  const m = new ZenPlay(() => {})
  const distance = () => Math.abs(m.chuan.offset - m.xiao.offset)
  let glance = 0
  for (let i = 0; i < 490; i++) {
    tick(m)
    glance = Math.max(glance, m.glance)
    assert.ok(distance() >= 1.35)
  }
  assert.ok(m.breeze > 0.9 && distance() < 2.4 && glance > 0.9)
  glide(m, 330)
  assert.ok(m.breeze < 0.1 && distance() > 3.35 && m.panorama > 0.95)
  tick(m, wave)
  glide(m, 42)
  assert.ok(m.panorama < 0.1)
})

test('G　鹿群和流星出现时各只示意一次，玩家主动挥杖优先，分屏不替另一侧举杖', () => {
  const moments = []
  let count = 0
  const m = new ZenPlay((e) => {
    if (e === 'winter_wave') count++
  })
  for (let i = 0; i < 60 * 380 && m.progressS < 7200; i++) {
    tick(m)
    if (m.xiao.point < 0.5) continue
    const at = m.course.shape(sector(m.progressS)).wonder
    moments.push(at)
    assert.ok(at === 'herd' || m.meteorShower > 0.56)
    tick(m, wave)
    assert.equal(m.xiao.point, 0)
    m.toggleView()
    glide(m, 380)
    assert.ok(m.stopped && !m.xiao.point)
    m.toggleView()
  }
  assert.deepEqual(moments.sort(), ['herd', 'shower'])
  assert.equal(count, 2)
  const duo = new ZenPlay(() => {})
  duo.toggleSoloAssist()
  for (let i = 0; i < 60 * 340; i++) {
    tick(duo)
    assert.equal(duo.xiao.point, 0)
  }
})

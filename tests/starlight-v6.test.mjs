import assert from 'node:assert/strict'
import test from 'node:test'
import { MeadowPlay } from '../src/meadowPlay.ts'
import {
  trackCenter,
  groundY,
  skyways,
  skyHeight,
  ramps,
  finishLine,
  breakaway,
  rollingSlopes
} from '../src/starlightCourse.ts'
import { caption } from '../src/starlightPostcard.ts'

const cmd = (steer = 0, tuck = false, released = false, action = false) => ({ steer, tuck, released, action })
const still = cmd()
function sample() {
  const events = []
  const play = new MeadowPlay((e) => events.push(e))
  return { play, events, a: play.chuan, b: play.xiao }
}
function put(f, s, offset) {
  const x = trackCenter(s) + offset
  Object.assign(f, { s, x, y: groundY(s, x), z: -s, offset })
  f.pose.s = s
  f.pose.x = offset
}
function ski(m, seconds, blue = still, orange = still, hz = 120) {
  for (let j = 0; j < Math.round(seconds * hz); j++) m.tick(1 / hz, { blue, orange })
}
const count = (ev, name) => ev.filter((k) => k === name).length

test('同向压刃必须蓄足再一起回正，横扫半径内每一盏灯，急转或慢拍均不触发', () => {
  for (const hz of [24, 30, 60, 90, 120, 144]) {
    const { play: m, events, a, b } = sample()
    ski(m, 0.8, cmd(1), cmd(1), hz)
    assert.equal(m.charge, 1)
    const before = a.pose.speed
    const lamp = m.lamps[0]
    assert.ok(!lamp.lit)
    ski(m, 0.26, still, still, hz)
    assert.equal(count(events, 'aurora_burst'), 1)
    assert.ok(a.pose.speed >= before + 6.5 && b.pose.speed >= before + 6.5)
    const { burstS, burstX } = m.director
    const inside = m.lamps.filter((l) => Math.hypot(l.x - burstX, l.s - burstS) <= 18)
    assert.ok(inside.length > 0 && inside.every((l) => l.lit))
    const n = m.litCount
    ski(m, 1.5)
    assert.equal(count(events, 'aurora_burst'), 1)
    assert.ok(m.litCount >= n && m.wonder > 0)
  }
  for (const duration of [0.3, 0.8]) {
    const { play: m, events } = sample()
    ski(m, duration, cmd(-1), cmd(-1))
    if (duration > 0.5) ski(m, 0.74, still, cmd(-1))
    ski(m, 0.5)
    assert.ok(!events.includes('aurora_burst'))
  }
})

test('弹弓靠相对速度和真实伸长，不靠站位。轮流甩飞，三条天路都能落板并为下方铺路', () => {
  for (const [index, lane] of skyways.entries()) {
    for (const swap of [false, true]) {
      const { play: m, events, a, b } = sample()
      const flier = swap ? b : a,
        anchor = swap ? a : b
      const side = Math.sign(lane.offset)
      put(flier, lane.start - 52, 3.2 * side)
      put(anchor, lane.start - 52, -3.2 * side)
      // The giant drifts need not be in the way of the two chosen racing lines.
      const pull = cmd(side, true),
        brace = cmd(-side)
      ski(m, 0.35, swap ? brace : pull, swap ? pull : brace)
      assert.ok(m.ribbonSpan >= 10.5 && m.ribbonSpan <= 14.8)
      const before = flier.pose.speed,
        anchorBefore = anchor.pose.speed
      const letGo = cmd(0, false, true)
      ski(m, 1 / 120, swap ? still : letGo, swap ? letGo : still)
      assert.ok(flier.pose.speed > before + 5 && anchor.pose.speed > anchorBefore + 2.7)
      let peak = 0,
        deck = 0,
        road = 0
      for (let n = 0; n < 2200 && flier.s < lane.end + 12; n++) {
        ski(m, 1 / 120)
        if (!flier.cliff) peak = Math.max(peak, flier.pose.lift)
        if (flier.upper >= 0) {
          assert.equal(flier.upper, index)
          assert.ok(Math.abs(flier.y - skyHeight(index, flier.s)) < 0.01)
          deck++
        }
        if (m.golden.some((g) => g.side === anchor.side && g.s > 0)) road++
      }
      assert.ok(peak > 11 && peak <= 16.5 && deck > 70 && road > 5, [index, peak, deck, road])
      assert.equal(flier.upper, -1)
      assert.equal(count(events, 'slingshot_launch'), 1)
      assert.ok(m.upperLights[index].every((t) => t >= 0))
      if (index === 1) assert.ok(m.director.trainLitAt >= 0)
      if (index === 2) assert.ok(m.director.owlS > 0 && m.director.deerS > 0)
    }
  }
  const { play: m, a, b } = sample()
  put(a, 176, -6)
  put(b, 176, 6)
  ski(m, 0.21, cmd(0, true))
  ski(m, 1 / 120, cmd(0, false, true))
  assert.ok(!a.slung)
})

function roll() {
  const box = sample()
  const { play: m, a, b } = box
  put(a, rollingSlopes[0] + 1, -7)
  put(b, rollingSlopes[0], 4)
  ski(m, 0.22)
  assert.equal(a.state, 'snowball')
  return box
}

test('雪球仍向前滚。摇三下、自然脱困、侧撞救人和背后推球是四种独立路径', () => {
  const { play: m, a } = roll()
  const initial = a.s
  ski(m, 0.5)
  assert.ok(Math.abs(a.s - initial - 8) < 0.02)
  for (const dir of [-1, 1, -1]) ski(m, 1 / 60, cmd(dir))
  assert.equal(a.state, 'ski')
  assert.ok(a.pose.speed >= 24)
  const auto = roll()
  ski(auto.play, 3.24)
  assert.equal(auto.a.state, 'ski')
  const saved = roll()
  put(saved.b, saved.a.s, saved.a.offset + 2.1)
  ski(saved.play, 0.03)
  assert.equal(saved.a.state, 'ski')
  assert.ok(saved.events.includes('snowball_save') && saved.a.impulse === 5 && saved.b.impulse === 5)
  const push = roll()
  put(push.b, push.a.s - 2.4, push.a.offset)
  ski(push.play, 0.8)
  assert.equal(push.play.pushedPartnerBall, 1)
  assert.equal(push.a.state, 'snowball')
  assert.ok(push.a.pose.speed > 25)
})

test('冰湖相向碰撞交换侧向动量，进星环高跳，进雪堆可提前冲出或自动回到雪板', () => {
  for (const outcome of ['rise', 'free', 'wait']) {
    const { play: m, a, b, events } = sample()
    const at = outcome === 'rise' ? ramps[1].s - 3 : 558
    const off = outcome === 'rise' ? -1.5 : 19.4
    put(a, at, off - 1.43)
    put(b, at, off)
    a.vx = 12
    b.vx = -3
    ski(m, 1 / 120)
    assert.equal(count(events, 'ice_bump'), 1)
    assert.ok(a.vx < 0 && b.vx > 10)
    ski(m, 0.46)
    if (outcome === 'rise') {
      assert.ok(b.airborne && m.director.starAt >= 0 && m.director.deerS > 0)
    } else {
      assert.equal(b.state, 'snowman')
      ski(m, outcome === 'free' ? 0.03 : 1.3, still, cmd(0, outcome === 'free'))
      assert.equal(b.state, 'ski')
      assert.ok(b.pose.speed >= 22)
    }
  }
})

test('薄冰在领滑者通过 1.4 秒后才落，尾绳在 0.7 秒内将掉落者拽回同一段', () => {
  const { play: m, a, b, events } = sample()
  put(a, breakaway.start, -3)
  put(b, breakaway.start - 49, 3)
  ski(m, 1.39)
  assert.equal(m.director.rescues, 0)
  assert.ok(!events.includes('tile_crack'))
  ski(m, 0.06)
  assert.ok(events.includes('tile_crack'))
  for (let j = 0; j < 180 && !m.director.rescues; j++) ski(m, 1 / 120)
  assert.equal(b.state, 'rescue')
  const at = m.run.time
  let fall = 0,
    lift = 0
  while (m.run.time - at < 0.71 && b.state === 'rescue') {
    ski(m, 1 / 120)
    fall = Math.min(fall, b.y - b.ground)
    lift = Math.max(lift, b.y - b.ground)
  }
  assert.equal(b.state, 'ski')
  assert.ok(m.run.time - at <= 0.7 && fall < -3 && lift > 4)
  assert.ok(Math.abs(a.s - b.s) < 2.5)
  assert.equal(count(events, 'rope_rescue'), 1)
})

test('同滑、掉队和单人跟滑都能到篝火。重开不带走雪团、光带储能、灯光或破冰时间', () => {
  for (const [blue, orange, solo] of [
    [still, still, false],
    [cmd(0, true), still, false],
    [still, still, true]
  ]) {
    const { play: m, a, b } = sample()
    if (solo) m.toggleSoloAssist()
    let gap = 0,
      joined = false
    for (let i = 0; i < 120 * 60 && !m.finished; i++) {
      ski(m, 1 / 60, blue, orange)
      gap = Math.max(gap, Math.abs(a.s - b.s))
      if (gap > 24 && m.ribbonActive) joined = true
    }
    assert.ok(m.finished && a.s >= finishLine && b.s >= finishLine)
    if (blue.tuck) assert.ok(gap < 42 && joined)
    ski(m, 2.8)
    assert.ok(a.rest && b.rest && a.pose.speed + b.pose.speed === 0)
    assert.equal(a.s, b.s)
    m.restart()
    assert.equal(m.wonder + m.charge + m.director.tumbles + m.litCount, 0)
    assert.ok(m.crackedAt.every((t) => t === Infinity) && m.ribbonActive)
  }
})

test('明信片只按确实发生的互动落款，优先互坑、甩飞、兜底相救和扫灯', () => {
  const d = { playCount: 0, throws: 0, rescues: 0 }
  assert.match(caption(d, 0.79), /换我领滑/)
  assert.match(caption(d, 0.8), /点亮/)
  d.rescues = 1
  assert.match(caption(d, 1), /拉得住/)
  d.throws = 2
  assert.match(caption(d, 1), /甩上天/)
  d.playCount = 3
  assert.match(caption(d, 1), /一路都在坑/)
})

test('并肩不掉桥，错过窄侧缺口只救一次，拉回后继续滑；强弱两手仍能重新牵上', () => {
  for (const offset of [-11, 11]) {
    const { play: m, a, b, events } = sample()
    put(a, breakaway.start + 33, 2)
    put(b, breakaway.start + 21, offset)
    ski(m, 1.3)
    assert.ok(m.director.rescues === 1 && b.state === 'ski' && m.ribbonActive)
    ski(m, 7, cmd(0, true), cmd(Math.sign(offset)))
    assert.equal(count(events, 'rope_rescue'), 1)
    assert.ok(a.s > breakaway.end && b.s > breakaway.end)
  }
  const { play: m, a, b, events } = sample()
  put(a, breakaway.start + 28, -3)
  put(b, breakaway.start + 28, 3)
  ski(m, 5)
  assert.ok(!events.includes('rope_rescue'))
})

test('单人伴滑会稳住内侧，连续滑到屋顶。搭子扔出的球也能救人', () => {
  const { play: m, a, b } = sample()
  m.toggleSoloAssist()
  put(a, skyways[0].start - 43, -3.2)
  put(b, skyways[0].start - 43, 3.2)
  ski(m, 0.35, cmd(-1, true), still, 60)
  ski(m, 1 / 60, cmd(0, false, true), still, 60)
  ski(m, 2.72)
  assert.ok(m.director.throws === 1 && a.upper === 0)
  const ball = roll()
  put(ball.b, ball.a.s - 1, ball.a.offset + 5)
  ski(ball.play, 1 / 120, still, cmd(0, false, false, true))
  ski(ball.play, 0.34)
  assert.equal(ball.play.director.saves, 1)
  assert.equal(ball.a.state, 'ski')
})

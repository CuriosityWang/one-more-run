import test from 'node:test'
import assert from 'node:assert/strict'
import { MeadowPlay, floorY, width, wrap } from '../src/meadowPlay.ts'

function session(hz = 60) {
  const events = []
  const field = new MeadowPlay((cue, run) => events.push({ cue, t: run.time, snow: run.prank.result }))
  const tick = (seconds, input = {}) => {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      field.tick(1 / hz, {
        steer: 0,
        tuck: false,
        grab: false,
        ...input,
        released: !i && input.released,
        prank: !i && input.prank
      })
    }
  }
  return { field, tick, events }
}

test('雪原无终点，经过重复地形时同行、雪痕坐标和树的位置连续', () => {
  for (const hz of [24, 60, 90, 144]) {
    const { field, tick } = session(hz)
    tick(90, { tuck: true })
    const r = field.run
    assert.equal(r.winter, 24)
    assert.ok(r.blue.s > r.stage.length && !r.done && !r.retry)
    assert.ok(field.chuan.z < -width * 5)
    assert.ok(r.orange.speed > 0 && Math.abs(r.gap) < 4)
    assert.ok(Math.abs(field.chuan.x - field.xiao.x) > 2)
    const touched = field.marks.filter((m) => m.hit > 0)
    assert.ok(touched.some((m) => m.snowman) && touched.some((m) => !m.snowman))
    for (const { x, z } of touched) {
      assert.ok(Math.abs(floorY(x, z) - floorY(x + width, z - width * 4)) < 1e-10)
      assert.ok(Math.abs(wrap(z + width * 2) - wrap(z)) < 1e-10)
    }
  }
})

test('按住方向或横拖都能画一圈，松手后回落到跟拍', () => {
  for (const steering of [{ steer: 1 }, { target: 6 }, { target: -7 }]) {
    const { field, tick, events } = session()
    tick(4, steering)
    assert.ok(Math.abs(field.chuan.heading) > Math.PI * 2)
    assert.ok(Math.sign(field.chuan.heading) === Math.sign(steering.steer || steering.target))
    assert.ok(field.circle > 0.97)
    assert.equal(events.filter((e) => e.cue === 'salute_orange').length, 1)
    tick(1.6)
    assert.ok(field.circle < 0.03 && Math.abs(field.run.blue.lean) < 0.05)
  }
})

test('雪原蓄力松手双跳，小满晚半拍模仿，空中按住俯身双双落地加速', () => {
  const { field, tick, events } = session()
  const r = field.run
  tick(0.1, { tuck: true })
  tick(0.1, { released: true })
  assert.equal(r.blue.lift, 0)
  tick(0.5, { tuck: true })
  tick(0.1, { released: true })
  assert.ok(r.blue.lift > 0 && !r.orange.lift)
  tick(0.6, { tuck: true })
  assert.ok(r.blue.lift > 2 && r.orange.lift > 1.9)
  assert.ok(r.blue.trick > 0 && r.orange.trick > 0)
  tick(0.9, { tuck: true })
  assert.ok(!r.blue.lift && !r.orange.lift && r.blue.stomp && r.orange.stomp)
  assert.deepEqual(
    events.filter((e) => e.cue !== 'chuckle').map((e) => e.cue),
    ['launch', 'land', 'stomp']
  )
})

test('雪人礼帽能被主动扬雪夺走，小满看准机会反击拿回，玩家也能跳开', () => {
  for (const dodge of [false, true]) {
    const { field, tick, events } = session()
    tick(3)
    assert.equal(field.hat, -1)
    assert.ok(field.canSpray)
    tick(0.8, { prank: true })
    assert.equal(field.hat, 1)
    assert.ok(!field.canSpray)
    tick(0.45)
    assert.match(field.hint, /按住/)
    tick(0.75, { tuck: true, prank: true })
    assert.match(field.hint, /松开/)
    tick(1.4, { released: dodge })
    assert.equal(field.hat, dodge ? 1 : -1)
    const sprays = events.filter((e) => e.cue === 'spray').map((e) => e.snow)
    assert.deepEqual(sprays, dodge ? ['counter'] : ['counter', 'hit'])
    assert.ok(field.run.prank.since > 0.8)
  }
})

test('贴近松树才落雪，绕回来之前不重复触发', () => {
  const { field, tick } = session()
  const tree = field.marks.find((m) => !m.snowman && m.z === -59)
  tick(5.8)
  assert.ok(tree.hit < 0)
  tick(1)
  assert.ok(tree.hit > 0)
  assert.match(field.hint, /树/)
  const when = tree.hit
  tick(0.5)
  assert.equal(tree.hit, when)
})

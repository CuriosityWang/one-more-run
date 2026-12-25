import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from '../src/race.ts'

// Start at cruising speed with enough space to steer freely.
function skiing(index, s = 0) {
  const r = new Run(index)
  r.time = r.startAt
  r.blue.s = s
  r.orange.s = s + 20
  r.blue.speed = r.orange.speed = r.stage.pace
  r.blue.tuck = 1
  return r
}

function steerFor(r, steer, frames) {
  for (let i = 0; i < frames; i++) r.tick(1 / 120, { steer, tuck: true }, () => {})
}

test('短按能微调路线，反打时雪板先换刃，重心随后跟过来', () => {
  const distances = []
  for (const index of [0, 1, 2]) {
    const r = skiing(index)
    const start = r.blue.x
    steerFor(r, 1, 12)
    const dx = r.blue.x - start
    assert.ok(dx > 0.35 && dx < 0.55, r.stage.name)
    distances.push(dx)
    steerFor(r, 1, 48)
    steerFor(r, -1, 9)
    assert.ok(r.blue.lateral < 0 && r.blue.lean > 0, r.stage.name)
    steerFor(r, -1, 15)
    assert.ok(r.blue.lean < 0, r.stage.name)
  }
  assert.ok(distances[2] < Math.min(distances[0], distances[1]))
})

test('白桦坡横拖 2.7 米后停住，常见帧率下过冲均小于 12 厘米', () => {
  for (const hz of [30, 60, 90, 120, 144]) {
    const r = skiing(0)
    const target = r.blue.x - 2.7
    for (let frame = 0; frame < 0.75 * hz; frame++) {
      r.tick(1 / hz, { steer: 0, target, tuck: true }, () => {})
      assert.ok(target - r.blue.x < 0.12, hz + ' Hz')
    }
    assert.ok(Math.abs(target - r.blue.x) < 0.06, hz + ' Hz')
  }
})

test('宽雪道和林间窄道贴边后，反打的第一帧就能离开雪堤', () => {
  for (const index of [0, 2]) {
    const r = skiing(index)
    r.blue.x = r.steeringLimit - 0.1
    steerFor(r, 1, 30)
    const edge = r.blue.x
    assert.equal(edge, r.steeringLimit)
    steerFor(r, -1, 1)
    assert.ok(r.blue.x < edge, r.stage.name)
  }
})

test('落日岭在蓝冰边缘来回蹭只提示一次，完全离开后可再次触发', () => {
  const r = skiing(1, 555)
  let contacts = 0
  function cross(x) {
    r.blue.x = x
    r.tick(1 / 90, { steer: 0, tuck: true }, (e) => {
      if (e === 'ice') contacts++
    })
  }
  cross(-3.35)
  cross(0)
  assert.ok(r.ice > 0.2 && r.ice < 0.5)
  cross(-3.35)
  assert.equal(contacts, 1)
  cross(4)
  cross(-3.35)
  assert.equal(contacts, 2)
})

test('飞过木屋间的蓝冰，等雪板落地才提示触冰', () => {
  const r = skiing(1, 615.8)
  r.blue.x = 0
  const events = []
  for (let i = 0; i < 120; i++) {
    r.tick(1 / 90, { steer: 0, tuck: true }, (e) => {
      if (['launch', 'land', 'ice'].includes(e)) events.push(e)
    })
  }
  assert.deepEqual(events, ['launch', 'land', 'ice'])
})

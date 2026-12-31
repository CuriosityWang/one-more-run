import assert from 'node:assert/strict'
import test from 'node:test'
import { Run } from '../src/race.ts'
import { cliffs } from '../src/course.ts'

const lip = cliffs[1][1].s

// Two real keyboard runs differ only by the turn on leaving the wooden
// bridge. Hold the line for a quarter of a second so 35 can enter the wake.
function cross(rate, wait, pop = false) {
  const turns = [
    [2, 2.55, 1],
    [6.2, 7.05, -1],
    [10.55, 10.95, -1],
    [15.85, 16.55, 1],
    wait ? [19.2, 19.45, -1] : [18.95, 19.3, -1],
    [23.35, 24.05, 1],
    [26, 26.6, -1],
    [26.9, 27.4, 1],
    [31.15, 31.75, -1],
    [32.9, 34.3, 1]
  ]
  const r = new Run(1)
  const events = []
  let speed, landing
  for (let frame = 0; frame < rate * 50 && !r.done; frame++) {
    const t = frame / rate
    const steer = turns.find(([from, to]) => t >= from && t < to)?.[2] ?? 0
    const tuck = !pop || r.blue.s < lip - 3 || r.blue.s >= lip + 6
    let left = (1 - 0.4 * r.flightHold) / rate
    while (left > 1e-7 && !r.done) {
      const dt = Math.min(left, 1 / 90)
      r.tick(dt, { steer, tuck }, (e) => {
        if (e.startsWith('relay_')) {
          if (e === 'relay_blue') assert.ok(r.gap >= 1)
          if (e === 'relay_orange') assert.ok(r.gap <= -1)
          events.push(e)
        }
        if (r.blue.launchS !== lip) return
        if (e === 'launch') speed = r.blue.speed
        if (e === 'land') landing = r.blue.s
      })
      if (r.blue.s > 540 && r.blue.s < 714) assert.equal(r.relay.hint, '', '换领后留出滑行画面')
      if (r.blue.s >= lip) assert.equal(r.relay.hint, '')
      left -= dt
    }
  }
  assert.ok(r.done && r.delta > 0)
  return { events, speed, landing }
}

test('落日岭换领后双人加速飞过列车，台沿松键还能延长航程', () => {
  for (const rate of [20, 30, 60, 90, 120, 144]) {
    const solo = cross(rate, false),
      relay = cross(rate, true),
      spring = cross(rate, true, true)
    assert.deepEqual(solo.events, ['relay_blue'])
    assert.deepEqual(relay.events, ['relay_orange', 'relay_blue', 'relay_flight'])
    assert.deepEqual(spring.events, relay.events)
    assert.ok(relay.speed > solo.speed + 3)
    assert.ok(relay.landing > solo.landing + 8)
    assert.ok(spring.landing > relay.landing + 5)
  }
})

test('只吃一侧尾流、错开雪痕、重滑末弯都不会白送双人飞跃', () => {
  for (const retries of [0, 1]) {
    const r = new Run(1, retries)
    const events = []
    while (!r.done && r.time < 50) r.tick(1 / 90, { steer: 0, tuck: true }, (e) => events.push(e))
    assert.ok(!r.relay.flight && !r.relay.linked && !r.relay.hint)
    assert.equal(events.filter((e) => e.startsWith('relay_')).length, retries ? 0 : 1)
  }
  const r = new Run(1)
  r.blue.s = 530
  r.orange.s = 534
  r.orange.x = 4
  r.wake.record(500, 4, 534, 4)
  r.blue.tuck = 1
  const events = []
  for (let i = 0; i < 30; i++) r.relay.tick(r, 1 / 60, (e) => events.push(e))
  assert.match(r.relay.hint, /雪痕/)
  assert.deepEqual(events, [])
  r.blue.x = 4
  for (let i = 0; i < 30; i++) r.relay.tick(r, 1 / 60, (e) => events.push(e))
  assert.deepEqual(events, ['relay_blue'])
  // 36 leaves a track, then cuts across the slope. 35 can still ride that
  // track even after 36 has switched sides.
  r.blue.s = 556
  r.relay.tick(r, 1 / 60, (e) => events.push(e))
  r.blue.s = 557
  r.blue.x = -3
  r.orange.s = 553
  for (let i = 0; i < 30; i++) r.relay.tick(r, 1 / 60, (e) => events.push(e))
  assert.deepEqual(events, ['relay_blue', 'relay_orange'])
  r.blue.s = lip - 18
  r.orange.s = lip - 8
  r.relay.tick(r, 1 / 60, (e) => events.push(e))
  assert.equal(r.relay.flight, false)
  r.blue.s = lip - 1
  r.orange.s = lip + 1
  r.relay.tick(r, 1 / 60, (e) => events.push(e))
  assert.equal(r.relay.flight, false)
})

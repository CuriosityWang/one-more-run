import assert from 'node:assert/strict'
import test from 'node:test'
import { FlowState } from '../src/flow.ts'
import { Run } from '../src/race.ts'
import { canopyBridge, surface, nightWater } from '../src/course.ts'
import { newMemories, Recorder, followTape } from '../src/memories.ts'
import { RaceDialogue } from '../src/dialogue.ts'

const close = (x, y, tolerance = 1e-7) => assert.ok(Math.abs(x - y) < tolerance, x + ' ≠ ' + y)

test('心流逐次充能，越界和厚雪持续减速，同一段阻挡只扣一次，降阶留有回差', () => {
  const f = new FlowState()
  f.hit('pop')
  f.hit('trick')
  assert.equal(f.tier, 1)
  f.tick(2.8, 0, 0, 0, 0)
  close(f.level, 1)
  f.tick(0.6, 0, 0, 0, 0)
  close(f.level, 0.868)
  assert.equal(f.tier, 1)
  f.tick(0.1, 0, 0, 0, 0)
  assert.equal(f.tier, 0)
  f.hit('relay_flight')
  f.tick(1, 0, 0, 0, 0.8)
  f.tick(0.2, 0, 0, 0, 0.7)
  close(f.level, 2.1)
  assert.equal(f.tier, 2)
  f.tick(1, 0.7, 0.6, 0, 0)
  close(f.level, 1.45)
  f.tick(1, 0, 0, 1.21, 0)
  close(f.level, 0.8)
  f.hit('brush')
  close(f.level, 0)
  f.hit('near')
  f.hit('carve')
  f.hit('relay_blue')
  f.tick(1, 0.56, 0, 0, 0)
  close(f.level, 2.42)
  f.hit('linked')
  f.hit('stomp')
  assert.equal(f.tier, 3)
  close(f.level, 3)
})

function ride(index, input, visit, memories = newMemories(), hz = 90, retry = 0) {
  const r = new Run(index, retry, memories)
  const events = []
  for (let tick = 0; tick < hz * 54 && !r.done; tick++) {
    r.tick(1 / hz, { steer: 0, tuck: true, grab: false, ...input(r.blue.s, r) }, (e) => events.push(e))
    visit?.(r)
  }
  assert.ok(r.done)
  return { r, events }
}

const left = (s) => ({
  target:
    s < 21
      ? -1.9
      : s < 78
        ? -4.06
        : s < 134
          ? 4.12
          : s < 192
            ? -4.12
            : s < 245
              ? 4.26
              : s < 400
                ? -5.6
                : s < 440
                  ? 3.6
                  : s < 501
                    ? 1.7
                    : s < 558
                      ? -4.15
                      : 4.12,
  tuck: !((s > 282 && s < 289) || (s > 104 && s < 109))
})
const fork = (s) => ({
  target:
    s < 275
      ? -2
      : s < 447
        ? 6.3
        : s < 510
          ? 1.8
          : s < 628
            ? -3.3
            : s < 696
              ? 3.2
              : s < 750
                ? -2.8
                : s < 856
                  ? 1.7
                  : s < 977
                    ? -4
                    : 3.56
})
const forest = (s) => ({
  target:
    s < 50
      ? 2
      : s < 90
        ? 1.1
        : s < 160
          ? 3.1
          : s < 219
            ? -1.3
            : s < 274
              ? -3.25
              : s < 335
                ? 1.3
                : s < 427
                  ? -1.85
                  : s < 479
                    ? 2.25
                    : s < 513
                      ? -1.65
                      : 0
})

test('第三跳接住树冠，在桥上滑过弯再飞回主道。留给下一位的雪迹保留真实高度', () => {
  close(canopyBridge(294, -5.8), surface(294, -5.8, 0) + 4.3)
  close(canopyBridge(382, -5.4), surface(382, -5.4, 0) + 2.5)
  for (const [s, x] of [
    [292, -6],
    [383, -6],
    [325, -3.5],
    [335, -8.9]
  ])
    assert.equal(canopyBridge(s, x), undefined)
  for (const hz of [30, 60, 90, 144]) {
    const flight = [],
      rec = new Recorder()
    const { r } = ride(
      0,
      left,
      (r) => {
        const f = r.blue
        rec.record(r)
        if (f.elevated) {
          assert.equal(f.elevated, 'canopy')
          assert.equal(f.airDuration, 0)
          close(surface(f.s, f.x, 0) + f.lift, canopyBridge(f.s, f.x))
          flight.push([f.s, f.lift, r.elapsed])
        }
        if (f.s > 382) assert.equal(f.elevated, '')
      },
      undefined,
      hz
    )
    assert.ok(r.memories.canopy11 && r.memories.airTrick11 && r.copiedLip)
    assert.ok(r.blue.finishTime > 0 && !r.retry)
    assert.ok(flight.length > hz * 1.5)
    const pose = new Run(0).orange
    const tape = rec.finish(r)
    for (const [s, lift, t] of flight.slice(4, -4)) {
      followTape(tape, pose, t)
      close(pose.s, s, 0.15)
      close(pose.lift, lift, 0.21)
    }
  }
  ride(
    0,
    () => ({ target: 0 }),
    (r) => {
      assert.equal(r.memories.canopy11, undefined)
      assert.equal(r.blue.elevated, '')
    }
  )
})

test('横移出桥边直接腾空，雪道接回，不把桥下小满当成身旁的扬雪目标', () => {
  let leaving = false,
    landed = false
  ride(
    0,
    (s) => (s < 321 ? left(s) : { target: 3 }),
    (r) => {
      if (r.blue.elevated) assert.ok(!r.prank.available(r))
      if (r.blue.s < 382 && r.blue.s > 321 && r.blue.airDuration) leaving = true
      if (leaving && r.blue.s < 440 && r.blue.landing === 1) landed = true
    }
  )
  assert.ok(leaving && landed)
})

test('分岔同路才让道，穿过蒸汽只鸣一次，压稳落地延长爆冲', () => {
  let stomp = 0
  const { r, events } = ride(1, fork, (r) => {
    if (r.mistAt > 0 && r.blue.landing === 1 && r.blue.launchS === 790) stomp = r.blue.stomp
    if (r.blue.s < 295) assert.ok(!r.memories.sameFork24)
  })
  assert.ok(r.memories.sameFork24 && r.memories.trainMist24)
  assert.equal(events.filter((e) => e === 'train_mist').length, 1)
  close(stomp, 2.15)
  const missed = ride(1, (s) => (s > 732 ? { target: -7.35 } : fork(s)))
  assert.ok(!missed.r.memories.trainMist24)
})

test('林间干净擦过两次后在灯坡前充满，两人确实踩进水中才同拍溅水', () => {
  let full = false,
    splash = false
  const { r, events } = ride(2, forest, (r) => {
    if (r.blue.s > 355 && r.blue.s < 384) full ||= r.flow.tier === 3
    if (r.waterAt === r.time) {
      assert.ok(Math.abs(r.gap) < 3.8 && nightWater(r.blue.s, r.blue.x) && nightWater(r.orange.s, r.orange.x))
      splash = true
    }
  })
  assert.ok(full && r.branchHit < 0 && r.memories.waterSync61 && splash)
  assert.equal(events.filter((e) => e === 'water_sync').length, 1)
  assert.ok(!ride(2, (s) => (s > 505 ? { target: 4 } : forest(s))).r.memories.waterSync61)
})

test('葬礼和末弯重滑全程隔离。关闭记忆后五种印记、模仿与呼应不触发', () => {
  const clear = (r) => assert.equal(r.flow.level, 0)
  for (const i of [0, 1, 2]) ride(i, () => ({}), clear, undefined, 60, 1)
  ride(3, (_, r) => ({ grab: r.chasePhase !== 'approach' }), clear)
  const memories = { ...newMemories(), skipHabits: true }
  for (const [i, drive] of [left, fork, forest].entries()) {
    const talk = new RaceDialogue()
    ride(
      i,
      drive,
      (r) => {
        assert.ok(!r.canopyLook && !r.copiedLip && !r.oldWave)
        assert.ok(!talk.current(r)?.text.includes('哪上去'))
      },
      memories
    )
  }
  for (const key of ['canopy11', 'airTrick11', 'sameFork24', 'trainMist24', 'waterSync61'])
    assert.equal(memories[key], undefined)
  Object.assign(memories, { canopy11: true, airTrick11: true })
  let seen = false,
    waved = false
  ride(
    4,
    () => ({}),
    (r) => assert.equal(r.canopyLook + r.oldWave, 0),
    memories
  )
  memories.skipHabits = false
  ride(
    4,
    () => ({}),
    (r) => {
      seen ||= r.canopyLook > 0.9
      waved ||= r.oldWave > 0.9
    },
    memories
  )
  assert.ok(seen && waved)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { Run, runs } from '../src/race.ts'
import { RaceDialogue } from '../src/dialogue.ts'
import { newMemories } from '../src/memories.ts'

function race(r, input, observe = () => {}, hz = 60) {
  const events = []
  for (let t = 0; !r.done && t < 55; t += 1 / hz) {
    const keys = input(r, t)
    let dt = (1 - 0.4 * r.flightHold) / hz
    while (dt > 1e-7 && !r.done) {
      const step = Math.min(1 / 90, dt)
      r.tick(step, { steer: 0, tuck: true, ...keys }, (e) => events.push(e))
      dt -= step
    }
    observe(r)
  }
  assert.ok(r.done)
  return events
}

for (const i of [0, 1, 2]) {
  test('B　' + runs[i].name + ' 定时换刃不是稳定胜法，末弯辅助仍能追过小满', () => {
    let wins = 0
    for (const interval of [0.8, 0.9, 1])
      for (const rate of [30, 60, 120])
        for (const side of [-1, 1])
          for (const delay of [0, 0.1, 0.2, 0.3, 0.4, 0.5]) {
            const run = new Run(i)
            race(
              run,
              (_, t) => ({
                steer: t < delay ? 0 : side * (Math.floor((t - delay) / interval) % 2 ? -1 : 1)
              }),
              undefined,
              rate
            )
            if (!run.retry) wins++
          }
    assert.ok(wins <= 54, wins + '/108')
    for (let retry = 0; retry <= 2; retry++) {
      const run = new Run(i, retry)
      race(run, () => ({}))
      assert.equal(run.retry, retry < 2)
    }
  })
}

test('青年赛护帽动作不打断正在播放的配音字幕', () => {
  const memories = newMemories()
  memories.prankSide = 1
  const run = new Run(1, 0, memories)
  const dialogue = new RaceDialogue('hit')
  let overlap = 0
  race(
    run,
    ({ time }) => ({ steer: time >= 2 && time < 2.55 ? 1 : time >= 6.2 && time < 7.05 ? -1 : 0 }),
    (r) => {
      const line = dialogue.current(r)
      if (Math.abs(r.recognition) <= 0.05) return
      if (line) assert.ok(line.voice, '护帽时不插入无声动作解说')
      if (line?.voice === 'xm24_move') {
        assert.equal(line.text, '嘿！偷学我的！')
        overlap++
      }
    }
  )
  assert.ok(overlap > 0)
})

test('B　同一弯内侧蓄力后回正能爆冲，外侧厚雪和直接反打没有金色加速', () => {
  for (const [side, reverse, powered] of [
    [-1, false, true],
    [1, false, false],
    [-1, true, false]
  ]) {
    const r = new Run(0)
    r.blue.x = -2.32 * side
    const events = race(r, (_, t) => ({
      steer: t < 2.325 ? 0 : t < 3.01 ? side : t < 3.4 && reverse ? -side : 0
    }))
    assert.equal(events.includes('carve'), powered)
  }
})

function night(s) {
  if (s < 350) return s < 19 ? 0.76 : s < 116 ? 2.2 : s < 237 ? -2.33 : 2.4
  return s < 427 ? -1.85 : s < 479 ? 2.25 : s < 513 ? -1.65 : 0
}

test('F　灯坡提示跟随领先窗口，刚看见或晚半拍松手都有回应，落后时小满招呼我', () => {
  for (const delay of [0, 0.6, 1.42, Infinity]) {
    let first, last
    const r = new Run(2)
    const dialogue = new RaceDialogue()
    const lines = new Set()
    race(
      r,
      () => {
        if (r.canWait) {
          assert.ok(r.gap < 0 && !r.blue.airDuration)
          first ??= r.time
          last = r.time
        }
        const t = r.time - first - delay
        return { target: night(r.blue.s), tuck: !(t >= 0 && t < 0.37) }
      },
      () => lines.add(dialogue.current(r)?.text)
    )
    assert.equal(lines.has('我看路灯呢。'), isFinite(delay))
    assert.equal(r.memories.waited, isFinite(delay))
    assert.ok(!r.retry)
    if (!isFinite(delay)) assert.ok(last - first > 1.45)
  }
  let beckon = 0
  race(
    new Run(2),
    () => ({ tuck: false }),
    (r) => {
      assert.ok(!r.canWait)
      beckon = Math.max(beckon, r.beckon)
    }
  )
  assert.ok(beckon > 0.6)
})

test('F　关闭记忆仍能当场等他，但不跨幕回应', () => {
  const m = newMemories()
  m.skipHabits = true
  const run = new Run(2, 0, m)
  race(run, (r) => ({ target: night(r.blue.s), tuck: r.blue.s < 420 || r.blue.s >= 432 }))
  assert.ok(run.waited && !m.waited && !m.signature)
  const last = new Run(4, 0, { ...m, prankSide: 1, waited: true, signature: 'jump' })
  race(
    last,
    () => ({}),
    (r) => {
      assert.equal(r.recognition + r.lanterns, 0)
      assert.equal(r.rememberedMove, undefined)
    }
  )
})

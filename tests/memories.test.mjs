import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, runs } from '../src/race.ts'
import { decodeTape, encodeTape, followTape, newMemories, Recorder } from '../src/memories.ts'
import { lowRoad, memoryJumps } from '../src/course.ts'

const lengths = runs.map((r) => r.length)
function ski(r, t, input = {}, emit = () => {}) {
  r.tick(1 / t, { tuck: true, steer: 0, ...input }, emit)
}

function line(r) {
  const s = r.blue.s
  if (!r.index) {
    if (s < 247) return s < 21 ? -1.9 : s < 78 ? -4.06 : s < 134 ? 4.12 : s < 192 ? -4.12 : 4.26
    return s < 305 ? 1.82 : s < 362 ? -3.4 : s < 440 ? 3.6 : s < 501 ? 1.7 : s < 558 ? -4.15 : 4.12
  }
  if (r.index === 1) {
    if (s < 225) return s < 29 ? -1.34 : s < 108 ? 3.79 : s < 149 ? 1.26 : -3.59
    if (s < 450) return s < 272 ? -1.93 : s < 315 ? -6 : lowRoad(s)
    if (s < 696) return s < 510 ? 1.8 : s < 628 ? -3.3 : 3.2
    return s < 750 ? -2.8 : s < 856 ? 1.7 : s < 977 ? -4 : 3.56
  }
  if (r.index === 2) {
    if (s < 350) return s < 19 ? 0.76 : s < 116 ? 2.2 : s < 237 ? -2.33 : 2.4
    return s < 427 ? -1.85 : s < 479 ? 2.25 : s < 513 ? -1.65 : 0
  }
  if (r.gap >= 1) return r.wake.at(s)
  if (s < 331) return s < 170 ? 1.5 : s < 267 ? -2.6 : 3.5
  if (s < 570) return s < 420 ? -1.1 : 3.1
  return s < 648 ? -1.2 : s < 695 ? 3.8 : 1.8
}

function record(index, hz, retry = false) {
  const recorder = new Recorder()
  const samples = []
  for (let lap = 0; lap < 3; lap++) {
    const r = new Run(index, lap)
    if (lap) recorder.rewind(r.finalBend)
    let threw = false
    for (let j = 0; !r.done && j < hz * 56; j++) {
      const prank = !threw && r.prank.available(r)
      threw ||= prank
      ski(r, hz, { target: retry ? undefined : line(r), prank })
      recorder.record(r)
      if (r.elapsed > 0 && !r.blue.finishTime) samples.push([r.elapsed, r.blue.s, r.blue.x, r.blue.lift])
    }
    assert.ok(r.done)
    if (r.retry) continue
    const raw = recorder.finish(r)
    const code = encodeTape(raw)
    const tape = decodeTape(code, lengths)
    assert.ok(tape, 'unreadable ' + index + ' ' + hz + ' ' + lap)
    assert.equal(tape.stage, index)
    assert.equal(encodeTape(tape), code)
    assert.ok(Math.abs(tape.finish - raw.finish) < 0.001)
    return { tape, samples, lap, code }
  }
  assert.fail('never reached the finish')
}

test('三条雪迹跨帧率重放真实雪线、跳跃和扬雪，35 号可独立操作', () => {
  for (const hz of [30, 60, 90, 144])
    for (const index of [0, 1, 2]) {
      const { tape, samples } = record(index, hz)
      const r = new Run(index, 0, newMemories(), tape)
      for (const [t, s, x, lift] of samples) {
        followTape(tape, r.orange, t)
        assert.ok(Math.abs(r.orange.s - s) < 0.75, 's ' + s)
        assert.ok(Math.abs(r.orange.x - x) < 0.15)
        assert.ok(Math.abs(r.orange.lift - lift) < 0.35)
      }
      const race = new Run(index, 0, newMemories(), tape)
      let spray = 0
      while (!race.done && race.time < 58)
        ski(race, 120, { tuck: false }, (e) => {
          if (e === 'spray') spray++
        })
      assert.ok(race.done && !race.retry && race.delta < 0)
      assert.equal(race.orange.finishTime, tape.finish)
      assert.ok(spray > 0)
    }
})

test('两次末弯重滑只重录末段，35 号比过往的自己快可以获胜', () => {
  for (const i of [0, 1, 2]) {
    const { tape, lap } = record(i, 90, true)
    assert.equal(lap, 2)
    const challenge = new Run(i, 0, newMemories(), tape)
    while (!challenge.done && challenge.time < 53) ski(challenge, 90, { target: line(challenge) })
    assert.ok(challenge.done && challenge.delta > 0)
    assert.ok(tape.finish > 20)
  }
})

test('拒绝残缺、越界和倒退的外来雪迹', () => {
  const { code, tape } = record(2, 90)
  for (const invalid of [
    '',
    '%2',
    '&'.repeat(200),
    'a'.repeat(121),
    code.slice(8),
    code.slice(0, -2),
    code.repeat(4),
    encodeTape({ ...tape, stage: 4 })
  ])
    assert.equal(decodeTape(invalid, lengths), undefined)
  tape.frames[0] = 255
  assert.equal(decodeTape(encodeTape(tape), lengths), undefined)
})

test('第三关选择等待才有灯下回忆，三种绝招都由实际操作记住', () => {
  for (const [index, move] of [
    [0, 'jump'],
    [0, 'carve'],
    [2, 'draft']
  ]) {
    const m = newMemories()
    const r = new Run(index, 0, m)
    let glow = 0
    while (!r.done && r.time < 50) {
      const s = r.blue.s
      const tuck = !((index === 2 && s > 419 && s < 430) || (move === 'jump' && s > 102 && s < 106))
      ski(r, 90, { target: line(r), tuck })
      glow = Math.max(glow, r.lanterns)
    }
    assert.equal(m.signature, move)
    assert.equal(m.waited, index === 2)
    assert.equal(glow, index === 2 ? 1 : 0)
    const last = new Run(4, 0, m)
    let lit = 0,
      exit = 0,
      pop = false
    while (!last.done && last.time < 50) {
      ski(last, 90, { target: line(last) })
      lit = Math.max(lit, last.lanterns)
      if (last.snowfieldExit) exit++
      if (last.orange.launchS === memoryJumps[2].s && last.orange.pop) pop = true
    }
    assert.equal(pop, move === 'jump')
    assert.equal(lit, glow)
    assert.ok(exit > 180 && last.done && last.delta < 0)
  }
})

test('握紧横刹能影响轨迹、减速和坚持时长，仍可随时放手', () => {
  const chase = (steer) => {
    const r = new Run(3)
    let longest = 0,
      slow = 30,
      side = 0
    while (!r.done && r.time < 32) {
      ski(r, 90, { steer: r.chasePhase === 'grabbing' ? steer : 0, grab: true })
      if (r.grabTime > 1 && r.grabTime < 3) {
        slow = Math.min(slow, r.blue.speed)
        side = r.orange.x
      }
      longest = Math.max(longest, r.grabTime)
    }
    assert.ok(r.done && r.torn)
    return { longest, slow, side }
  }
  const still = chase(0),
    left = chase(-1),
    right = chase(1)
  assert.ok(left.slow < still.slow - 2 && left.longest > still.longest + 0.3)
  assert.ok(right.side - left.side > 2)
})

test('贴着朋友的蓝色雪迹才能触发借风，换线离开后结束，不改写对手用时', () => {
  const { tape } = record(2, 90, true)
  const c = new Run(2, 0, newMemories(), tape)
  let boost = 0,
    beats = 0
  while (!c.done && c.time < 47) {
    ski(c, 90, { target: line(c) }, (e) => {
      if (e === 'relay_blue') {
        assert.ok(c.gap >= 0.32 && c.gap <= 10)
        assert.ok(Math.abs(c.blue.x - c.wake.at(c.blue.s)) < 1.7)
        beats++
      }
    })
    boost = Math.max(boost, c.slingshot)
  }
  assert.ok(beats > 0)
  assert.equal(boost, 1)
  assert.equal(c.orange.finishTime, tape.finish)
  assert.ok(c.delta > 0)
})

test('用力横刹延长拉扯时，手指脱离镜头不能抢在松手前或播放两遍', () => {
  for (const hz of [30, 60, 90, 144])
    for (const hold of [5.98, Infinity]) {
      const r = new Run(3)
      const sequence = []
      while (!r.done && r.time < 26) {
        ski(r, hz, { grab: r.grabTime < hold, steer: r.chasePhase === 'grabbing' ? 1 : 0 })
        if (sequence.at(-1) !== r.shot) sequence.push(r.shot)
        if (r.chasePhase === 'grabbing') assert.ok(r.gripFrame < 218, '抓握中提前脱手 ' + r.grabTime)
      }
      assert.deepEqual(sequence.slice(-3), ['slip_hand', 'fork', 'white'])
      assert.equal(sequence.filter((s) => s === 'slip_hand').length, 1)
      assert.equal(r.torn, hold === Infinity)
    }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from '../src/race.ts'
import { RaceDialogue } from '../src/dialogue.ts'
import { newMemories, Recorder } from '../src/memories.ts'
import { lowRoad } from '../src/course.ts'

// Use actual steering, jumps and snow contact. Each action pulse lasts one tick.
function slide(index, drive, rate = 90, memories = newMemories()) {
  const run = new Run(index, 0, memories)
  const dialogue = new RaceDialogue('hit')
  const lines = new Set(),
    sprays = [],
    warnings = []
  let warning = false
  for (let i = 0; !run.done && i < rate * 54; i++) {
    const p = run.prank
    if (run.blue.airDuration || run.orange.airDuration || run.cutin) assert.ok(!p.available(run))
    run.tick(1 / rate, { steer: 0, tuck: true, ...drive(run) }, (e) => {
      if (e === 'spray') {
        assert.equal(run.blue.airDuration + run.orange.airDuration, 0)
        sprays.push({ manual: p.manual, result: p.result, surface: p.surface, s: run.blue.s })
      }
    })
    const line = dialogue.current(run)
    if (line) lines.add(line.text)
    const ready = p.manual && !p.throwing && p.since < 0
    if (!warning && ready) {
      warnings.push(-p.since)
      assert.match(p.hint(run), /横移/)
    }
    warning = ready
  }
  assert.ok(run.done)
  return { run, sprays, warnings, lines: [...lines] }
}

test('四段雪道都能主动扫雪，原先的恶作剧只演一次，多次交手不改变竞速', () => {
  for (const hz of [30, 60, 90, 144]) {
    for (const i of [0, 1, 2, 4]) {
      // Follow the inside of the youth fork to stay in range after the reunion.
      const route = ({ blue: { s } }) => {
        if (i !== 1) return {}
        if (s < 272) return { target: s < 29 ? -1.34 : s < 108 ? 3.79 : s < 149 ? 1.26 : -3.59 }
        return { target: s < 450 ? lowRoad(s) : s < 628 ? -3.3 : s < 856 ? 3.2 : s < 977 ? -4 : 3.56 }
      }
      const plain = slide(i, route, hz)
      const played = slide(i, (r) => ({ ...route(r), prank: r.prank.available(r) }), hz)
      const throws = played.sprays.filter((p) => p.manual && p.result === 'counter')
      assert.ok(throws.length >= 2, 'stage ' + i + ' ' + hz + ' Hz')
      assert.equal(plain.run.memories.prankCount, 0)
      assert.equal(played.run.memories.prankCount, throws.length)
      assert.deepEqual(
        played.sprays.filter((p) => !p.manual),
        plain.sprays
      )
      assert.equal(played.run.prank.storyResult, plain.run.prank.result)
      assert.equal(played.run.blue.s, plain.run.blue.s)
      assert.equal(played.run.orange.s, plain.run.orange.s)
      if (i === 1) {
        assert.ok(played.lines.includes('又灌我一脖子雪！'))
        assert.ok(played.lines.includes('嘿！偷学我的！'))
      }
    }
  }
})

test('小满学会回敬，记住了就少犹豫一拍，预告后横移能让他扑空', () => {
  const memories = newMemories()
  function attempt(move) {
    let evade = false
    return slide(
      2,
      (r) => {
        if (move && r.prank.manual && !r.prank.throwing) evade = true
        return {
          target: evade ? 3.1 : undefined,
          prank: r.blue.s >= 130 && r.blue.s < 131 && !r.prank.manual
        }
      },
      90,
      memories
    )
  }
  const hit = attempt(false),
    dodge = attempt(true)
  assert.equal(memories.prankCount, 2)
  assert.deepEqual(
    hit.sprays.slice(0, 2).map((e) => e.result),
    ['counter', 'hit']
  )
  assert.deepEqual(
    dodge.sprays.slice(0, 2).map((e) => e.result),
    ['counter', 'dodge']
  )
  assert.ok(hit.warnings[0] > dodge.warnings[0] && dodge.warnings[0] > 0.8)
})

test('连续反向换刃可以主动扬雪，两次普通转向不会误触', () => {
  for (const hz of [30, 60, 120, 144])
    for (const sign of [-1, 1]) {
      for (const flicks of [2, 3]) {
        let started
        const { run } = slide(
          2,
          (r) => {
            if (r.blue.s < 150) return {}
            started ??= r.time
            const n = Math.floor((r.time - started) / 0.25)
            return { steer: n >= flicks ? 0 : n % 2 ? -sign : sign }
          },
          hz
        )
        assert.equal(run.memories.prankCount, flicks === 3 ? 1 : 0)
      }
    }
})

test('浅水会溅水花，追逐和重滑不能发起恶作剧', () => {
  const { sprays } = slide(2, (r) => ({
    target: r.blue.s > 487 ? 0 : undefined,
    prank: r.blue.s >= 533 && r.blue.s < 534 && !r.prank.manual
  }))
  assert.ok(sprays.some((x) => x.manual && x.surface === 'water'))
  for (const r of [new Run(3), new Run(2, 1)]) {
    r.blue.s = r.orange.s = 136
    assert.equal(r.prank.available(r), false)
    r.prank.tick(r, () => assert.fail('unexpected spray'), true)
    assert.ok(!r.prank.active)
  }
})

test('回放的蓝衣角色根据录制回头、举杖，不能替橙衣玩家做动作', () => {
  const original = new Run(2)
  const recorder = new Recorder()
  for (let i = 0; !original.done && i < 3000; i++) {
    const s = original.blue.s
    original.tick(1 / 90, { steer: 0, tuck: true, target: s > 480 ? 0 : original.wake.at(s) }, () => {})
    recorder.record(original)
  }
  assert.ok(original.done && !original.retry)
  const r = new Run(2, 0, newMemories(), recorder.finish(original))
  const heard = []
  let watched = 0,
    raised = 0
  for (let i = 0; !r.done && i < 3000; i++) {
    r.tick(1 / 90, { steer: 0, tuck: true, prank: true }, (e) => {
      if (e.startsWith('salute_') || e === 'spray') heard.push(e)
    })
    assert.equal(r.prank.available(r), false)
    watched = Math.max(watched, r.salute.watch)
    raised = Math.max(raised, r.salute.orange.lift)
    assert.equal(r.salute.blue.lift, 0)
  }
  assert.ok(r.done)
  assert.deepEqual(heard, ['salute_orange'])
  assert.equal(watched, 1)
  assert.equal(raised, 1)
  assert.equal(r.salute.watch + r.salute.orange.lift, 0)
})

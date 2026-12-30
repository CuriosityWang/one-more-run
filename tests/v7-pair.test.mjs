import test from 'node:test'
import assert from 'node:assert/strict'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { StarlightPostcard } from '../src/starlightPostcard.ts'
import { decodeTape, encodeTape } from '../src/memories.ts'

const idle = { steer: 0, tuck: false }
const hold = { steer: 0, tuck: true }
const milestones = ['roofAt', 'herdAt', 'relayAt', 'auroraAt', 'finaleAt']

// Full downhill. Use only key-equivalent steering, tuck and release.
// Neither position nor a gate/award flag is injected into the simulation.
function ride({ solo = false, reverse = false, straight, skip, tape, rate = 60 } = {}) {
  const m = new MeadowPlay(() => {}, tape)
  if (solo) m.toggleSoloAssist()
  const photos = Object.create(StarlightPostcard.prototype)
  photos.taken = Array(4)
  photos.reset()
  const shots = []
  function pilot(f) {
    let down = false
    return () => {
      const s = f.s
      let lane = 3.25
      if (s > 258 && s < 424) {
        if ((f === m.chuan) !== reverse) {
          if (m.director.throws) return idle
          lane = 14
          down = !m.tension
          return { steer: -f.side, tuck: down, released: !down }
        }
        if (skip !== 1) lane = 7.5
      }
      if (s > 510 && s < 796) {
        if (s < 681) lane = skip === 2 && f === m.xiao ? 3.25 : 10
        else lane = 1.8
      }
      if (s > 995 && s < 1190 && !(skip === 3 && f === m.xiao)) lane = 9.5
      if (s > 1390 && s < 1820 && !(skip === 4 && f === m.xiao)) lane = 7.6
      if (s >= 1820 && s < 2000) lane = 1.8
      const target = -f.side * lane
      const dx = target - f.offset - f.vx * (f.ice > 0.5 ? 0.28 : 0.1)
      const steer = Math.abs(dx) > 0.5 ? Math.sign(dx) : 0
      const tuck = s >= 1865 && s < (skip === 5 && f === m.xiao ? 1970 : 1918)
      const released = down && !tuck
      down = tuck
      return { steer, tuck, released }
    }
  }
  const p1 = pilot(m.player),
    p2 = pilot(m.companion)
  while (!photos.taken[3] && m.run.time < 135) {
    m.tick(1 / rate, { blue: straight ?? p1(), orange: solo || tape ? idle : (straight ?? p2()) })
    const slot = photos.next(m)
    if (slot >= 0) {
      photos.taken[slot] = true
      shots[slot] = m.progressS
    }
  }
  assert.ok(m.finished && photos.taken.every(Boolean) && m.postcardTape)
  return { m, d: m.director, shots }
}

test('C / E　双人、伴滑、互换屋顶分工，五幕都能从峰顶操作达成并留下四幅照片', () => {
  for (const options of [{ rate: 30 }, { reverse: true }, { rate: 120 }, { solo: true }]) {
    const { m, d, shots } = ride(options)
    const marks = milestones.map((name) => d[name])
    assert.ok(
      marks.every((t, i) => t > (marks[i - 1] ?? 0)),
      JSON.stringify({ options, marks })
    )
    assert.ok(m.gatesLit.every(Boolean))
    assert.equal(d.lights, 3)
    assert.ok(shots[0] > 1922 && shots[1] > 675 && shots[1] < 800 && shots[2] > 1400 && shots[3] > 2100)
    m.restart()
    assert.ok(milestones.every((key) => d[key] < 0))
    assert.equal(d.lights + m.snowballHits, 0)
    assert.ok(!m.gatesLit.some(Boolean))
  }
})

test('C　不操作、只俯身均能安全到篝火，不会解锁星门与五幕专属奖励', () => {
  for (const solo of [true, false])
    for (const straight of [idle, hold]) {
      const { m, d } = ride({ solo, straight })
      assert.ok(!m.gatesLit.some(Boolean))
      assert.ok(milestones.every((key) => d[key] < 0))
      assert.ok(d.highestPair > 20)
      assert.equal(d.playCount, 0)
    }
})

test('C　单人敲铃、单侧过门、单人穿灯环、单侧松手不能完成双方连携', () => {
  for (let skip = 1; skip <= 5; skip++) {
    const { m, d } = ride({ skip })
    assert.ok(d[milestones[skip - 1]] < 0)
    if (skip === 1) assert.ok(m.upperLights[0].every((t) => t >= 0))
    if (skip === 2 || skip === 3)
      assert.deepEqual(m.gatesLit.slice((skip - 2) * 2, (skip - 1) * 2), [true, false])
    if (skip === 4) assert.equal(d.lights, 1)
    if (skip === 5) assert.ok(m.chuan.releaseAt > 0 && m.xiao.releaseAt < 0)
  }
})

test('E　按雪迹位置接力，录制未表达松键的来信只保留普通击掌', () => {
  const source = ride()
  const code = encodeTape(source.m.postcardTape)
  const tape = decodeTape(code, [])
  const reply = ride({ tape })
  assert.ok(reply.m.postcardTape.orange)
  assert.equal(reply.m.companion.ended, tape.finish)
  assert.equal(encodeTape(tape), code)
  assert.ok(reply.d.finaleAt < 0)
})

test('D　雪球命中时才有回敬提示和命中记录，提前切向可以避开', () => {
  for (const dodge of [true, false]) {
    const m = new MeadowPlay(() => {})
    for (let i = 0; i < 65; i++)
      m.tick(1 / 60, { blue: { ...idle, action: i === 0 }, orange: { ...idle, steer: dodge ? 1 : 0 } })
    assert.equal(m.director.snowHits, +!dodge)
    assert.equal(m.xiao.hitAt > 0, !dodge)
    assert.equal(m.chuan.hitAt, -100)
  }
})

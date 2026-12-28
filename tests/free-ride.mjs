// Reproduce free steering with the same timed inputs before and after a change.
// node --experimental-strip-types tests/free-ride.mjs
import assert from 'node:assert/strict'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { distance, floorY } from '../src/snowPark.ts'
import { random } from '../src/course.ts'
const origins = [
  [1.5, 0],
  [7, 585],
  [-52, 66],
  [-57, 90],
  [-56, 147],
  [-27, 92],
  [22, 587],
  [32, 1],
  [0, 433],
  [38, -11],
  [-12, 247],
  [22, 239]
]
const results = []
for (let run = 0; run < 36; run++) {
  const [x, s] = origins[run % origins.length]
  const hz = [20, 30, 60, 90, 120, 144][Math.floor(run / 6)]
  const seed = 1011 + 7 * run,
    rand = random(seed)
  const field = new MeadowPlay(() => {})
  const a = field.chuan,
    b = field.xiao
  for (const skier of [a, b]) {
    skier.x = x + (skier === a ? 0 : 2.7)
    skier.z = -s
    skier.y = skier.ground = floorY(skier.x, skier.z)
    skier.pose.speed = 10
  }
  let steer = 0,
    tuck = false,
    held = false,
    nextTurn = 3.2,
    nextHold = 0
  let alone = 0,
    longest = 0,
    stuck = 0,
    peak = 0,
    collisions = 0,
    high = 0
  for (let frame = 0; frame < 120 * hz; frame++) {
    const t = field.run.time
    if (t >= nextTurn) {
      steer = rand() < 0.4 ? Math.sign(rand() - 0.5) : rand() < 0.43 ? 0 : rand() * 2 - 1
      nextTurn = t + 0.14 + rand() ** 1.5 * 2.26
    }
    if (t >= nextHold) {
      tuck = rand() < 0.6
      nextHold = t + 0.11 + 2 * rand()
    }
    const p = { x: a.x, z: a.z },
      q = { x: b.x, z: b.z }
    const boarding = field.lift.riding || field.sled.riding
    field.tick(1 / hz, { steer, tuck, pressed: !held && tuck, released: held && !tuck, prank: rand() < 0.02 })
    held = tuck
    if (boarding || field.lift.riding || field.sled.riding) {
      alone = 0
      continue
    }
    const dt = Math.ceil(120 / hz) / 120
    const travel = Math.max(distance(a, p), distance(b, q)) / dt
    assert.ok(Number.isFinite(travel + a.y + b.y + a.heading + b.heading), [seed, t])
    peak = Math.max(peak, travel)
    const d = distance(a, b)
    alone = d > 24 ? alone + 1 / hz : 0
    longest = Math.max(longest, alone)
    if (d < 0.7 && Math.abs(a.y - b.y) < 0.48) collisions++
    for (const skier of [a, b]) assert.ok(skier.y >= floorY(skier.x, skier.z) - 1.02, [seed, t, skier.side])
    stuck = a.pose.speed < 0.032 && !a.rest && Math.abs(steer) > 0.1 ? stuck + 1 / hz : 0
    high = Math.max(high, stuck)
  }
  results.push({ seed, hz, samples: 120 * hz, peak, longest, collisions, stuck: high })
}
console.log(JSON.stringify(results))
for (const row of results) {
  assert.ok(row.peak < 41 && row.stuck < 1.5 && row.longest < 6 && !row.collisions, JSON.stringify(row))
}

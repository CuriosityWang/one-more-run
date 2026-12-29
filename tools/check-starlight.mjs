// Optional long run. Reproduce with Node 22 and --experimental-strip-types.
// Each first run is recorded, answered in orange, then played back in blue.
import assert from 'node:assert/strict'
import { random } from '../src/course.ts'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { decodeTape, encodeTape } from '../src/memories.ts'

const seeds = [27, 1962, 1975, 2012, 2025]
const rates = [20, 30, 60, 90, 120, 144]
const results = { runs: 0, longestFile: 0, cues: {} }
const count = (event) => {
  results.cues[event] = (results.cues[event] ?? 0) + 1
}

function play(rng, hz, solo, tape, label) {
  const game = new MeadowPlay(count, tape)
  if (solo) game.toggleSoloAssist()
  const skier = () => ({ steer: 0, tuck: false, pressed: false, released: false, action: false })
  const input = { blue: skier(), orange: skier() }
  let cliffs = 0
  const riders = solo ? [input.blue] : [input.blue, input.orange]
  let change = 0
  for (let tick = 0; tick < hz * 125 && !game.finished; tick++) {
    const move = game.run.time > change
    if (move) change = game.run.time + 0.25 + rng() * 1.3
    for (const control of riders) {
      const held = control.tuck
      if (move) {
        control.steer = rng() < 0.12 ? 0 : rng() > 0.5 ? 1 : -1
        control.tuck = rng() > 0.48
      }
      control.pressed = control.tuck && !held
      control.released = !control.tuck && held
    }
    input.blue.action = rng() < 0.22 / hz
    input.orange.action = !solo && rng() < 0.18 / hz
    const s = game.player.s
    game.tick(1 / hz, input)
    if (game.player.cliff) cliffs |= 1 << (game.player.cliff.id - 1)
    assert.ok(game.player.s >= s - 0.005, label)
    for (const f of game.pair) assert.ok(Number.isFinite(f.s + f.x + f.y + f.pose.lift), label)
  }
  assert.ok(game.finished && game.postcardTape, label)
  assert.equal(cliffs, 0b11111, label)
  if (tape) assert.equal(game.recordingSkier.ended, tape.finish, label)
  const code = encodeTape(game.postcardTape)
  const letter = decodeTape(code, [])
  assert.equal(letter?.stage, 6, label)
  assert.equal(!!letter.orange, game.player === game.xiao, label)
  assert.equal(encodeTape(letter), code, label)
  results.runs++
  results.longestFile = Math.max(results.longestFile, code.length)
  return letter
}

for (const seed of seeds) {
  const rng = random(seed)
  for (const hz of rates) {
    for (let i = 0; i < 120; i++) {
      let letter
      for (let leg = 0; leg < 3; leg++) {
        const label = ['seed', seed, 'Hz', hz, 'pair', i, 'leg', leg].join(' ')
        letter = play(rng, hz, !leg && i % 2 === 0, letter, label)
      }
    }
  }
}
console.log(JSON.stringify({ seeds, rates, ...results }, null, 2))

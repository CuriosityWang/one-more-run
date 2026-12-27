import { test } from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { Run } from '../src/race.ts'
import { RaceDialogue, flightCall } from '../src/dialogue.ts'
import { cliffs, jumps } from '../src/course.ts'
import { vocals } from '../src/voices.ts'

test('四声腾空欢呼跟随出声者的雪板，每跳一次，首跳对白和列车后对话不被盖住', () => {
  const expected = [['xm11_hop', 'ac11_creek'], ['ac24_bridge', 'xm24_train']]
  assert.ok(statSync(new URL('../src/audio/en_air.mp3', import.meta.url)).size > 0)
  for (const hz of [24, 30, 60, 90, 120, 144]) for (const stage of [0, 1]) {
    const run = new Run(stage)
    const dialogue = new RaceDialogue('hit')
    const spoken = new Set()
    let available = 0
    const heard = []
    for (let t = 0; !run.done && t < 55; t += 1 / hz) {
      let dt = (1 - 0.4 * run.flightHold) / hz
      while (dt > 1e-7) {
        const slice = Math.min(dt, 1/90)
        run.tick(slice, { steer: 0, tuck: true }, () => {})
        dt -= slice
      }
      const line = dialogue.current(run)
      const cheer = flightCall(run)
      const id = line?.voice ?? cheer?.voice
      if (!id || spoken.has(id)) continue
      assert.ok(t >= available - .01, id + ' cuts off an earlier line')
      spoken.add(id)
      const [bank, , duration] = vocals[id]
      available = t + duration
      if (line) continue
      const actor = id.startsWith('xm') ? run.orange : run.blue
      assert.equal(bank, 'en_air')
      assert.ok(actor.lift > 0 && actor.airTime + duration <= actor.airDuration)
      assert.ok(Math.abs(cheer.pan) <= 0.52)
      heard.push(id)
    }
    assert.deepEqual(heard, expected[stage])
  }
})

test('不在小跳、落地后、重滑或其他关卡补喊，远处小满的声音不贴到身边', () => {
  const r = new Run(0)
  Object.assign(r.orange, {airTime: .16, airDuration: 1.25, lift: 1, launchS: jumps(0)[2].s})
  r.orange.s = r.blue.s
  r.orange.x = r.blue.x - 2
  assert.ok(flightCall(r).pan < 0)
  r.orange.x = r.blue.x + 2
  assert.ok(flightCall(r).pan > 0)
  r.orange.s += 12
  assert.equal(flightCall(r), undefined)
  r.orange.s = r.blue.s
  for (const change of [{airDuration: 0}, {airDuration: 1.25, lift: 0}, {lift: 1, airTime: .65}, {airTime:.16, launchS: jumps(0)[0].s}]) {
    Object.assign(r.orange, change)
    assert.equal(flightCall(r), undefined)
  }
  for (const other of [new Run(0,1),new Run(1,1),new Run(2),new Run(3),new Run(4)]) {
    Object.assign(other.blue,{airTime:.3,airDuration:2,lift:3,launchS:cliffs[0][0].s})
    assert.equal(flightCall(other),undefined)
  }
})

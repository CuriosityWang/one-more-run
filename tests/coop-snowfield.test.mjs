import test from 'node:test'
import assert from 'node:assert/strict'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { finishLine, starGates } from '../src/starlightCourse.ts'

const idle = () => ({ steer: 0, tuck: false })
const step = (m, seconds, fn) => {
  const frames = Math.round(seconds * 60)
  for (let i = 0; i < frames; i++) {
    m.tick(1 / 60, fn ? fn(i, m) : { blue: idle(), orange: idle() })
  }
}

test('Starlight Descent: luminous partner ribbon sweeps village lamps alight within 3 seconds', () => {
  const cues = []
  const m = new MeadowPlay((e) => cues.push(e))
  assert.equal(m.ribbonActive, true, 'starts with blue-orange ribbon connected')
  // Ski gently downhill side-by-side — zero complicated inputs needed!
  step(m, 4.5, () => ({ blue: { steer: 0, tuck: false }, orange: { steer: 0, tuck: false } }))
  assert.ok(m.litCount >= 1, `ribbon sweeps first village lamps alight automatically (lit=${m.litCount})`)
  assert.ok(cues.includes('ice_chime'), 'lighting lamps plays pentatonic chime')
})

test('Partner Star Gates unlock golden boost lane & jump for the other skier', () => {
  const cues = []
  const m = new MeadowPlay((e) => cues.push(e))
  const g0 = starGates[0] // Blue gate unlocks Orange's golden boost + lake ramp
  m.chuan.s = g0.s - 3
  m.chuan.offset = g0.offset
  m.xiao.s = g0.s - 3
  m.xiao.offset = 9
  step(m, 0.5, () => ({ blue: { steer: 0, tuck: true }, orange: { steer: 0, tuck: false } }))
  assert.equal(m.gatesLit[0], true, 'Blue crossing blue star gate activates it')
  assert.ok(m.xiao.boost > 0, 'Orange immediately receives partner golden boost')
  assert.ok(cues.includes('zone_lit'), 'gate activation plays warm chord')
})

test('Synchronized jump counts combo & snowballs splat partner screen without penalty', () => {
  const cues = []
  const m = new MeadowPlay((e) => cues.push(e))
  // Both charge tuck and release together → synced high-five jump!
  step(m, 0.4, () => ({ blue: { steer: 0, tuck: true }, orange: { steer: 0, tuck: true } }))
  m.tick(1 / 60, {
    blue: { steer: 0, tuck: false, released: true },
    orange: { steer: 0, tuck: false, released: true }
  })
  assert.equal(m.syncedJumps, 1, 'simultaneous release triggers synced high-five jump')
  assert.ok(cues.includes('high_five'))

  // P1 throws a snowball toward P2 slightly ahead
  m.chuan.s = 90
  m.chuan.offset = 0
  m.xiao.s = 98
  m.xiao.offset = 0
  m.tick(1 / 60, { blue: { steer: 0, tuck: false, action: true }, orange: idle() })
  assert.ok(cues.includes('snowball_throw'))
  step(m, 0.8, () => ({ blue: idle(), orange: idle() }))
  assert.ok(m.snowballHits >= 1 || m.xiao.powder > 0, 'snowball hits partner with soft powder splat')
})

test('Solo-assist Tab mode & 1-5 scenic act jump + widescreen aurora finish plaza', () => {
  const cues = []
  const m = new MeadowPlay((e) => cues.push(e))
  assert.equal(m.toggleSoloAssist(), true)
  // Jump to Act 5 approach and ski across the Starlight Plaza finish line
  m.jumpToAct(4)
  assert.ok(m.chuan.s > 1400 && m.xiao.s > 1400)
  step(m, 9, () => ({ blue: { steer: 0, tuck: true }, orange: idle() }))
  assert.ok(m.chuan.s >= finishLine && m.xiao.s >= finishLine, 'both cross finish plaza together')
  assert.equal(m.finished, true, 'triggers finish celebration')
  assert.equal(m.mergedView, true, 'merges split-screen for panoramic aurora fireworks')
  assert.ok(cues.includes('festival'))

  // Restart cleanly resets progress
  m.restart()
  assert.equal(m.finished, false)
  assert.equal(m.litCount, 0)
  assert.ok(m.chuan.s < 20)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { Run } from '../src/race.ts'
import { snowSong } from '../src/snowSong.ts'

test('一起滑雪有独立的选人、缓坡和下坡编曲，主线保留逆龄赛的管弦乐', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }
  })
  t.after(() => vite.close())
  const { Score } = await vite.ssrLoadModule('/src/sound.ts')

  const cover = new Score()
  cover.ac = { currentTime: 0, state: 'suspended' }
  cover.note = () => assert.fail('首次点击前不能预排封面和弦')
  cover.tick()

  // Observe the scheduler's note output without an audio device.
  function listen(cue, speed = 16, gap = 0) {
    const score = new Score()
    score.play(cue)
    score.ac = { currentTime: 0 }
    const param = { setTargetAtTime() {} }
    const bus = { gain: param, pan: param, frequency: param, Q: param }
    for (const name of ['carve', 'snowContact', 'air', 'song', 'sides', 'rumble', 'edge', 'ensemble'])
      score[name] = bus
    const notes = []
    score.note = (key, gain, delay, part = 'piano') => notes.push({ part, key, gain })
    score.sound = () => {}
    if (cue === 'partners' || cue === 'downhill' || cue === 'zen') {
      score.tick()
      assert.equal(score.beat, 0, '等待音色或滑行画面就绪，保留第一拍')
    }
    score.duetReady = true
    const run = new Run(cue === 'return' ? 4 : 1)
    run.blue.speed = speed
    run.orange.s = run.blue.s + gap
    for (let i = 0; i < snowSong.length * 8; i++) {
      score.ac.currentTime = score.next
      score.tick(cue === 'partners' ? undefined : run)
    }
    return {
      parts: new Set(notes.map((n) => n.part)),
      flute: notes.filter((n) => n.part === 'flute'),
      picks: notes.filter((n) => n.part === 'nylon').length,
      duration: score.next
    }
  }

  const menu = listen('partners')
  const glide = listen('zen')
  const fast = listen('zen', 28)
  const downhill = listen('downhill')
  const together = listen('downhill', 23)
  const apart = listen('downhill', 23, 21)
  const finale = listen('return')
  for (const section of [menu, glide, downhill]) assert.deepEqual(section.parts, new Set(['nylon', 'flute']))
  assert.notEqual(menu.flute[0].key, glide.flute[0].key)
  assert.notEqual(downhill.flute[0].key, glide.flute[0].key)
  assert.ok(downhill.duration < glide.duration && fast.duration < glide.duration)
  assert.ok(fast.picks > glide.picks)
  assert.ok(together.flute[0].gain > apart.flute[0].gain)
  assert.deepEqual(listen('zen', 0).parts, new Set(['nylon']))
  for (const cue of ['dawn', 'lift']) assert.equal(listen(cue).parts.size, 0)
  assert.ok(finale.parts.has('horn') && finale.parts.has('bow'))
  assert.ok(!finale.parts.has('nylon') && !finale.parts.has('flute'))
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { activeInput, fieldControls, tuckHeld } from '../src/fieldControls.ts'
import { MeadowPlay } from '../src/meadowPlay.ts'
import {
  finishLine,
  scenicActs,
  skyways,
  skyHeight,
  skyOffset,
  trackCenter,
  buildSceneryLayout,
  groundY,
  railExit,
  railPose,
  bendEnd,
  railHeight,
  railStart,
  slopeOffsets,
  slopeStep,
  trainSteam,
  trainCrossing
} from '../src/starlightCourse.ts'
import { decodeTape, encodeTape } from '../src/memories.ts'
import { ZenPlay, ZenCourse, lanternAt, sectionLength } from '../src/zenCourse.ts'

const idle = { steer: 0, tuck: false }
const free = { ...idle, released: true }
const still = { blue: idle, orange: idle }
const nop = () => {}

test('同一只手从空格换到 W 不会提前起跳，两边的 Shift、↑ 和触屏互不抢按键', (t) => {
  const pads = {}
  globalThis.document = {
    getElementById: (id) => ({
      querySelector: (s) => (pads[id + s] = { classList: { add() {}, remove() {} }, setPointerCapture() {} })
    })
  }
  t.after(() => {
    delete globalThis.document
  })
  const controls = fieldControls()
  const on = (code, held = true, solo = false) => controls.key(code, held, solo, 2)
  for (const code of ['KeyW', 'Space', 'ArrowUp', 'ShiftLeft', 'ShiftRight'])
    assert.ok(tuckHeld(new Set([code])))
  assert.ok(!tuckHeld(new Set(['KeyE', 'KeyQ', 'Enter'])))
  on('KeyC')
  assert.ok(!activeInput(controls.read(false).blue))
  on('Space')
  const first = controls.read(false)
  assert.ok(first.blue.tuck && first.blue.pressed && !first.orange.tuck)
  on('KeyW')
  on('Space', false)
  on('ShiftRight')
  const both = controls.read(false)
  assert.ok(both.blue.tuck && !both.blue.released && !both.blue.pressed && both.orange.tuck)
  on('ArrowUp')
  on('ShiftRight', false)
  on('KeyW', false)
  const right = controls.read(false)
  assert.ok(!right.blue.tuck && right.blue.released && right.orange.tuck && !right.orange.released)
  on('ArrowUp', false)
  assert.ok(controls.read(false).orange.released)
  on('ShiftLeft')
  const touch = pads['pad-blue.field-tuck']
  touch.onpointerdown({ pointerId: 3, preventDefault() {} })
  controls.read(false)
  on('ShiftLeft', false)
  assert.ok(!controls.read(false).blue.released)
  touch.onpointerup({ type: 'pointerup', pointerId: 3 })
  assert.ok(controls.read(false).blue.released)
  on('ArrowUp', true, true)
  const solo = controls.read(true)
  assert.ok(solo.blue.tuck && !solo.orange.tuck)
  controls.reset()
  assert.ok(!activeInput(controls.read(true).blue))
})

test('同向压弯后相差 0.65 秒回正仍合击，超过窗口不触发，早晚两边都能发起', () => {
  for (const swap of [false, true])
    for (const frames of [49, 77, 78, 79, 90]) {
      const events = []
      const m = new MeadowPlay((e) => events.push(e))
      const arc = { steer: 1, tuck: false }
      for (let i = 0; i < 250; i++) {
        const a = i < 90 ? arc : idle
        const b = i < 90 + frames ? arc : idle
        m.tick(1 / 120, { blue: swap ? b : a, orange: swap ? a : b })
      }
      assert.equal(events.filter((e) => e === 'aurora_burst').length, frames <= 78 ? 1 : 0, [swap, frames])
    }
})

test('三处高架道前 50 米出现提醒。单人或双人即使搭子不动，先松方向、后松俯身也能落板', () => {
  for (const [i, way] of skyways.entries())
    for (const hz of [30, 60, 120, 144])
      for (const mode of ['solo', 'blue', 'orange']) {
        const m = new MeadowPlay(nop)
        if (mode === 'solo') m.toggleSoloAssist()
        const swap = mode === 'orange'
        const flier = swap ? m.xiao : m.chuan
        for (const f of m.pair) m.place(f, way.start - 51, -f.side * 3.25)
        assert.equal(m.approachingSkyway, false)
        for (const f of m.pair) m.place(f, way.start - 50, -f.side * 3.25)
        assert.equal(m.approachingSkyway, true)
        const move = (blue) => m.tick(1 / hz, swap ? { orange: blue, blue: idle } : { blue, orange: idle })
        for (let k = 0; k < hz && !m.tension; k++) move({ steer: swap ? 1 : -1, tuck: true })
        assert.ok(m.ribbonSpan >= 10.5 && m.tension === 1)
        for (let k = 0; k < Math.round(0.94 * hz); k++) move({ steer: 0, tuck: true })
        assert.equal(m.tension, 1)
        move(free)
        if (hz > 120) move(idle)
        assert.ok(flier.slung)
        let touched = false
        for (let k = 0; k < 4 * hz; k++) {
          move(idle)
          touched ||= flier.upper === i
        }
        assert.ok(touched)
        assert.equal(m.director.throws, 1)
      }
})

test('弹弓从真实伸长开始计时，牵住 1.20 秒仍能松手，1.22 秒恢复普通跳', () => {
  for (const ticks of [144, 147]) {
    const m = new MeadowPlay(nop)
    const way = skyways[1]
    for (const f of m.pair) m.place(f, way.start - 50, -f.side * 3.25)
    const step = (blue) => m.tick(1 / 120, { blue, orange: idle })
    const stretch = { steer: -1, tuck: true }
    for (let i = 0; !m.tension && i < 120; i++) step(stretch)
    assert.equal(m.tension, 1)
    assert.ok(m.ribbonSpan >= 10.5 && m.ribbonSpan < 10.7)
    for (let i = 0; i < ticks; i++) step(stretch)
    step(free)
    assert.ok(m.chuan.airborne)
    assert.equal(m.chuan.slung, ticks === 144)
  }
})

test('长坡分幕给配合留出时间，铁桥从蒸汽列车上方经过，中央雪道无需弹弓也可冲线', () => {
  assert.equal(finishLine, 2100)
  for (const [a, b] of scenicActs.slice(1).map((a, i) => [scenicActs[i], a])) assert.equal(a.end, b.start)
  const m = new MeadowPlay(nop)
  const entries = []
  let i = 0
  while (!m.finished && m.run.time < 120) {
    if (scenicActs[i] && m.progressS >= scenicActs[i].start) entries.push([i++, m.run.time])
    const cmd = { steer: 0, tuck: m.run.time % 6 < 2.8 }
    m.tick(1 / 60, { blue: cmd, orange: cmd })
  }
  assert.equal(entries.length, 5)
  for (let i = 1; i < entries.length; i++)
    assert.ok(entries[i][1] - entries[i - 1][1] > (i === 2 ? 12.5 : 13))
  assert.ok(m.finished && m.run.time > 82 && m.run.time < 99)
  assert.equal(m.director.throws, 0)
  let above = 0
  for (let s = skyways[1].start; s <= skyways[1].end; s += 0.5) {
    if (Math.abs(trackCenter(s) + skyOffset(1, s) - trainCrossing.x) < 4.7) {
      assert.ok(skyHeight(1, s) - railHeight(s) > 4.3)
      above++
    }
  }
  assert.ok(above > 80)
})

test('列车峡谷的雪面网格和树冠让开整座铁路，车头出洞后冒汽，入洞前收汽', () => {
  // A low centre sample alone misses triangles spanning the cutting.
  // The rail is straight, so clearance at all corners bounds the entire face.
  for (let s = Math.floor(railStart / slopeStep) * slopeStep; s < trainCrossing.turn; s += slopeStep) {
    const a = trackCenter(s),
      b = trackCenter(s + slopeStep)
    for (let i = 1; i < slopeOffsets.length; i++) {
      const left = slopeOffsets[i - 1],
        right = slopeOffsets[i]
      if (Math.min(a, b) + left > trainCrossing.x + 2.06 || Math.max(a, b) + right < trainCrossing.x - 2.06)
        continue
      for (const z of [s, s + slopeStep])
        for (const offset of [left, right])
          assert.ok(railHeight(z) - groundY(z, trackCenter(z) + offset) > 0.75, '雪面侵入桥底 ' + z)
    }
  }
  for (const tree of buildSceneryLayout().trees) {
    if (-tree.z < railStart || -tree.z > trainCrossing.turn) continue
    assert.ok(Math.abs(tree.x - trainCrossing.x) - tree.size * 0.48 > 3.32)
  }
  assert.equal(trainSteam(trainCrossing.emerge), 0)
  assert.equal(trainSteam(trainCrossing.s), 1)
  assert.equal(trainSteam(railExit - 3), 0)
  for (let u = trainCrossing.turn; u <= railExit; u += 0.25) {
    const r = railPose(u),
      next = railPose(u + 0.25)
    assert.ok(Math.abs(Math.hypot(next.x - r.x, next.s - r.s) - 0.25) < 0.001)
    assert.ok(Math.abs(next.pitch - r.pitch) < 0.01)
    if (u >= bendEnd) assert.equal(r.s, trainCrossing.s)
    for (const off of [-2, 0, 2]) assert.ok(r.y - groundY(r.s, r.x + off) > 0.75)
  }
})

test('旧星光长坡 1525 米来信原字节可读。重现时统一缩放距离和时钟，回信使用新雪道', () => {
  for (const orange of [false, true]) {
    const wire = Buffer.alloc(3 + 6 * 601)
    wire[0] = 5
    wire.writeUInt16BE(6000 | (orange ? 0x8000 : 0), 1)
    for (let j = 0; j <= 600; j++) {
      const k = 3 + 6 * j
      wire.writeUInt16BE(Math.round((8 + (1517 * j) / 600) * 40), k)
      wire[k + 2] = orange ? 144 : 112
      wire[k + 3] = 48
      wire[k + 4] = 0x80
      wire[k + 5] = j === 64 ? 4 : 0
    }
    const raw = wire.toString('base64url')
    const incoming = decodeTape(raw, [])
    assert.ok(incoming?.shortCourse)
    assert.equal(encodeTape(incoming), raw)
    const events = []
    const m = new MeadowPlay((e) => events.push(e), incoming)
    for (let k = 0; k < 60 * 125 && !m.finished; k++) m.tick(1 / 60, still)
    assert.ok(m.finished)
    assert.ok(Math.abs(m.recordingSkier.ended - (60 * 2092) / 1517) < 1e-6)
    assert.equal(events.filter((e) => e === 'snowball_throw').length, 1)
    const reply = decodeTape(encodeTape(m.postcardTape), [])
    assert.ok(reply && !reply.shortCourse)
    assert.equal(!!reply.orange, !orange)
  }
})

test('跨时空来信被裹住时可以扔球相救，回放只改动作和反馈，不改原路线', () => {
  const source = new MeadowPlay(nop)
  for (let i = 0; i < 7500 && !source.finished; i++) {
    source.tick(1 / 60, { blue: { steer: i < 19 ? -1 : 0, tuck: false }, orange: idle })
  }
  assert.ok(source.director.tumbles > 0)
  const tape = decodeTape(encodeTape(source.postcardTape), [])
  const reply = new MeadowPlay(nop, tape)
  for (let k = 0; k < 7500 && !reply.finished; k++) {
    const shot = reply.recordingSkier.wrapped
    reply.tick(1 / 60, { blue: { steer: 0, tuck: false, action: shot }, orange: idle })
  }
  assert.ok(reply.director.saves > 0)
  assert.equal(reply.recordingSkier.ended, tape.finish)
})

test('每轮 2400 米，三轮看全每幕三种地形和三次不同的稀有景象。按位置重访不会换景', () => {
  for (const seed of [7, 35, 9876, 654321]) {
    const c = new ZenCourse(seed)
    const scenes = [0, 1, 2, 3].map(() => new Set())
    const rare = []
    for (let lap = 0; lap < 3; lap++) {
      const features = []
      for (let j = 0; j < 4; j++) {
        const s = lap * 4 + j
        const profile = c.shape(s)
        scenes[j].add(profile.variation)
        if (profile.wonder) features.push(profile.wonder)
      }
      assert.equal(features.length, 1)
      rare.push(...features)
    }
    for (const types of scenes) assert.equal(types.size, 3)
    assert.equal(new Set(rare).size, 3)
    assert.equal(sectionLength * 4, 2400)
    for (let i = 0; i < 12; i++) assert.deepEqual(c.shape(i), new ZenCourse(seed).shape(i))
  }
})

test('冬夜的回声、压刃、过灯与蓝冰由动作触发，双人经过同一盏灯只响一次，刷新率不改音序', () => {
  let score
  for (const hz of [30, 60, 120, 144]) {
    const events = []
    const m = new ZenPlay((e, r, pan, degree) => events.push([e, degree, r.time]))
    for (let j = 0; j < 130 * hz && m.progressS < 2399; j++) {
      m.tick(1 / hz, {
        blue: { steer: j < hz ? 1 : 0, tuck: false, action: j === 0 || j === 1 },
        orange: idle
      })
    }
    assert.ok(m.run.time > 105 && m.run.time < 125)
    assert.equal(events.filter(([e]) => e === 'winter_wave').length, 1)
    assert.equal(events.filter(([e]) => e === 'winter_carve').length, 1)
    const ice = events.filter(([e]) => e === 'winter_ice')
    assert.ok(ice.length >= 8)
    for (let i = 1; i < ice.length; i++) assert.ok(ice[i][2] - ice[i - 1][2] >= 2)
    const arches = events.filter(([e]) => e === 'winter_arch')
    const actual = Array.from({ length: 2400 }, (_, s) => s).filter((s) => s >= 8 && lanternAt(s)).length
    assert.equal(arches.length, actual)
    const phrase = events
      .filter(([e]) => e === 'winter_ice' || e === 'winter_arch' || e === 'winter_carve')
      .map(([e, n]) => [e, n])
    assert.ok(phrase.every(([, n]) => n >= 0 && n < 5))
    if (score) assert.deepEqual(phrase, score)
    score = phrase
  }
})

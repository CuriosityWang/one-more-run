import test from 'node:test'
import assert from 'node:assert/strict'
import { runs } from '../src/race.ts'
import { decodeTape, encodeTape } from '../src/memories.ts'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { finishLine, groundY, trackCenter, trackHalf, breakaway, canyonRoof } from '../src/starlightCourse.ts'
import { gesture, sampleRate, TrailPartner } from '../src/starlightTape.ts'
import {
  ZenCourse,
  ZenPlay,
  lightAt,
  originAt,
  range,
  season,
  sector,
  sectionLength,
  winterRail
} from '../src/zenCourse.ts'
import { winterForest } from '../src/zenForest.ts'

const lengths = runs.map((r) => r.length)
const idle = { steer: 0, tuck: false }
const still = { blue: idle, orange: idle }
const nop = () => {}

test('冬夜的 25 段地形连续。一阶、二阶接缝和四时天光与取样顺序无关', () => {
  assert.deepEqual([sectionLength, range.behind, range.ahead], [600, 80, 360])
  const c = new ZenCourse(35),
    other = new ZenCourse(35)
  const curves = [(s) => c.height(s), (s) => c.center(s), (s) => c.width(s), (s) => c.surface(s, 7)]
  for (let s = 0; s <= sectionLength * 25; s += 0.5) {
    assert.equal(c.height(s), other.height(s))
    const waterfall = season(sector(s)) === 2 && Math.abs(s - c.shape(sector(s)).iceLip - 6) <= 6
    assert.ok(Math.abs(c.height(s) - c.height(s + 0.5)) < (waterfall ? 1.9 : 1.5))
    assert.ok(Math.abs(c.center(s) - c.center(s + 0.5)) < 0.26)
    let daylight = 0
    for (let i = 0; i < 4; i++) daylight += lightAt(s, i)
    assert.ok(Math.abs(daylight - 1) < 1e-9)
    if (s % sectionLength !== 0) continue
    assert.equal(season(sector(s)), (s / sectionLength) % 4)
    for (const f of curves) {
      const h = 0.02,
        x = f(s)
      const before = (x - f(s - h)) / h,
        after = (f(s + h) - x) / h
      const left = (x - 2 * f(s - h) + f(s - 2 * h)) / (h * h)
      const right = (x - 2 * f(s + h) + f(s + 2 * h)) / (h * h)
      assert.ok(Math.abs(before - after) < 0.0005, '斜率跳变 ' + s)
      assert.ok(Math.abs(left - right) < 0.0001, '曲率跳变 ' + s)
    }
    // Evict all slots before the second sampler visits the next point.
    for (let j = 1; j <= 4; j++) other.center(s - j * sectionLength)
  }
  assert.equal(c.cacheSize, 4)
  assert.notEqual(c.center(155), new ZenCourse(36).center(155))
  assert.ok(c.height(c.shape(1).lip) - c.height(c.shape(1).lip + 13) > 14)
  assert.ok(c.ice(sectionLength * 2.5, 2) > 0.98)
})

test('冬夜每过 5 米只补最远一排，已有的树不重新采样或换位置', () => {
  const course = new ZenCourse(35)
  const forest = winterForest(course)
  forest.update(100)
  const oldTrees = structuredClone(forest.trees)
  const oldBirches = forest.rows.slice(0, -1).flatMap((row) => row.birches)
  assert.ok(oldBirches.length > 0)
  assert.equal(forest.update(104.99), false)
  assert.ok(forest.update(105))
  const changed = forest.trees.filter((tree, i) => tree.z !== oldTrees[i].z)
  assert.equal(changed.length, 4)
  assert.ok(changed.every((tree) => -tree.z >= 100 + range.ahead))
  const kept = forest.rows.slice(1).flatMap((row) => row.birches)
  assert.equal(kept.length, oldBirches.length)
  kept.forEach((b, i) => assert.equal(b, oldBirches[i]))
})

test('冬夜林线跨断崖、冰瀑和坐标回折后，与直接到达同一位置完全一致', () => {
  const course = new ZenCourse(36)
  const forest = winterForest(course)
  const visible = (f) => f.trees.map((tree) => (tree.size ? tree : null))
  for (const s of [0, 440, course.shape(1).lip, course.shape(2).iceLip, 2200, 3999.9, 4000, 4850]) {
    forest.update(s)
    const fresh = winterForest(course)
    fresh.update(s)
    assert.deepEqual(visible(forest), visible(fresh))
    assert.deepEqual(forest.rows, fresh.rows)
    assert.ok(forest.rows.every((r, i, rows) => !i || rows[i - 1].s === r.s + 5))
  }
})

test('冬夜 1 小时物理推演，回折只换坐标原点，绝对位置、速度、计时和同行都不跳', () => {
  const m = new ZenPlay(nop)
  const input = { blue: { steer: 0, tuck: true }, orange: idle }
  let count = 0,
    height = 0,
    speed = m.chuan.pose.speed,
    d = m.chuan.s,
    y = m.chuan.y + m.originY
  for (let i = 0; i < 3600 * 30; i++) {
    input.blue.steer = Math.sin(i / 38) * 0.51
    const prev = m.origin
    m.tick(1 / 30, input)
    const f = m.chuan
    assert.ok(f.s > d && f.s - d < 1.3)
    assert.ok(m.course.cacheSize <= 4)
    assert.ok(Math.abs(f.s - m.xiao.s) < 2)
    if (m.origin !== prev) {
      count++
      assert.equal(m.origin, prev + 4000)
      assert.equal(m.origin, originAt(m.progressS))
      assert.ok(Math.abs(f.s - (m.origin - f.z)) < 1e-8)
      assert.ok(Math.abs(f.y + m.originY - y) < 0.42)
      assert.ok(Math.abs(f.pose.speed - speed) < 0.5)
      assert.ok(Math.abs(f.ground + m.originY - m.course.surface(f.s, f.offset)) < 0.001)
    }
    height = Math.max(height, f.pose.lift)
    speed = f.pose.speed
    d = f.s
    y = f.y + m.originY
  }
  assert.ok(height > 14 && count >= 22)
  assert.ok(Math.abs(m.run.time - 3600) < 1e-6)
  assert.match(m.nearby, /陪你滑了 60 分钟/)
})

test('冬夜松开俯身会一起起跳，分屏时另一人可独立转向、起跳，热切换保留雪道和时间', () => {
  for (const hz of [30, 60, 120, 144]) {
    const m = new ZenPlay(nop)
    assert.ok(m.soloAssist)
    for (let i = 0; i < hz; i++) m.tick(1 / hz, { blue: { steer: 0.73, tuck: true }, orange: idle })
    assert.ok(m.charge > 0.85 && m.ribbonStrength > 0.75)
    m.tick(1 / hz, { blue: { ...idle, released: true }, orange: idle })
    m.tick(0.09, still)
    assert.ok(m.pair.every((f) => f.airborne && f.pose.pop))
    const s = m.progressS
    assert.equal(m.toggleSoloAssist(), false)
    for (let i = 0; i < 2 * hz; i++) m.tick(1 / hz, { blue: idle, orange: { steer: -0.6, tuck: true } })
    m.tick(1 / hz, { blue: idle, orange: { ...idle, released: true } })
    m.tick(0.08, still)
    assert.ok(!m.chuan.airborne && m.xiao.airborne)
    assert.ok(m.xiao.offset < m.chuan.offset && m.progressS > s + 32)
    assert.ok(m.toggleSoloAssist())
    assert.match(m.nearby, /不到一分钟/)
  }
})

test('金云岭提前松手或恰在台沿松手，慢速搭子也不会钻进助滑坡或碰到车顶', () => {
  for (const speed of [15.8, 19, 20, 24, 27, 31.8]) {
    for (const frames of [1, 32, 74, 102, 145, 165, 166, 167, 168, 169, 188, 217]) {
      const m = new ZenPlay(nop, 35 + (frames % 6))
      const lip = m.course.shape(1).lip
      const rail = lip + winterRail.beyondLip
      const start = lip - speed * (frames / 120 + 0.0002)
      for (const f of m.pair) {
        f.s = f.pose.s = start
        f.pose.speed = speed
        f.ground = f.y = m.course.height(start) - m.originY
        f.x = m.course.center(start) + f.offset
        f.charge = 1
      }
      const roof = m.course.height(rail) + winterRail.deck + 3.86
      const clear = new Set()
      for (let j = 0; j < 600 && m.progressS < rail + 8; j++) {
        const last = m.chuan.y
        m.tick(1 / 120, j ? still : { blue: { ...idle, released: true }, orange: idle })
        assert.ok(Math.abs(last - m.chuan.y) < 0.32)
        for (const f of m.pair) {
          assert.ok(f.y >= f.ground)
          if (Math.abs(f.s - rail) < 2.5) {
            assert.ok(f.airborne && f.y + m.originY > roof + 2)
            clear.add(f)
          }
        }
      }
      assert.equal(clear.size, 2)
    }
  }
})

// This fixture constructs the historical wire layout independently of
// both codecs, so a matching regression in encode and decode cannot pass.
test('V4 原始三关与 V5.1 留招仍是毫秒、15 Hz、每米 50 格。重编码逐字节相同', () => {
  for (let stage = 0; stage < 3; stage++) {
    const wire = Buffer.alloc(3 + 451 * 6)
    wire[0] = stage
    wire.writeUInt16BE(30000, 1)
    for (let k = 0; k <= 450; k++) {
      const pos = 3 + 6 * k
      wire.writeUInt16BE(Math.round((lengths[stage] * 50 * k) / 450), pos)
      wire[pos + 2] = 128
      wire[pos + 4] = 0x8f
    }
    wire[3 + 42 * 6 + 5] = 32
    for (const suffix of ['', '.5s16']) {
      const code = wire.toString('base64url') + suffix
      const tape = decodeTape(code, lengths)
      assert.equal(tape.stage, stage)
      assert.equal(tape.finish, 30)
      assert.equal(tape.move?.frame, suffix ? 42 : undefined)
      assert.equal(encodeTape(tape), code)
    }
  }
})

// Two matching turns, one snowball, then separate to tension the ribbon.
// The first player also slings across the timing line on the last bend.
function send(tape, late = false) {
  const cues = []
  const m = new MeadowPlay((e) => cues.push(e), tape)
  if (!tape) m.toggleSoloAssist()
  const samples = []
  let pullAt = Infinity
  let was = false,
    top = 0,
    deck = 0
  for (let k = 0; k < 60 * 125 && !m.finished; k++) {
    const t = k / 60
    if (m.player.s >= 260 && pullAt === Infinity) pullAt = t
    const pull = t - pullAt
    let steer =
      t >= 0.4 && t < 1.25
        ? -1
        : t >= 1.65 && t < 2.5
          ? 1
          : pull >= 0 && pull < (tape ? 0.4 : 0.5)
            ? tape
              ? 1
              : -1
            : 0
    let tuck = !!tape && pull >= 0 && pull < 0.4
    // A long letter should exercise the recorder past 90 seconds:
    // coast on the outside through the next two cooperative boosts.
    if (late && m.player.s > 438 && m.player.s < 1210) steer = -1
    // The companion may come out of the ice tunnel on either side.
    // Pull outwards from the actual skier to get a sling across the line.
    if (late && m.player.s > finishLine - 61 && m.player.s < finishLine - 44) {
      steer = Math.sign(m.player.offset - m.companion.offset)
      tuck = true
    }
    m.tick(1 / 60, {
      blue: { steer, tuck, action: k === 360, pressed: tuck && !was, released: !tuck && was },
      orange: idle
    })
    was = tuck
    const f = m.player
    if (f.slung) top = Math.max(top, f.pose.lift)
    if (f.upper === 0) deck++
    if ((k + 1) % 6 === 0 && !f.ended)
      samples.push({ s: f.s, x: f.offset, y: f.y, tuck: f.pose.tuck, lean: f.pose.lean })
  }
  assert.ok(m.finished && m.postcardTape)
  const code = encodeTape(m.postcardTape)
  const sent = decodeTape(code, lengths)
  assert.ok(sent)
  assert.equal(encodeTape(sent), code)
  return { m, code, sent, cues, samples, top, deck }
}

test('星光长坡超过 90 秒仍保留 10 Hz 六字节采样、姿态、扔球、锚定、弹弓与击掌', () => {
  const { sent, code, samples } = send(undefined, true)
  assert.equal(sent.stage, 6)
  assert.equal(sampleRate, 10)
  assert.ok(sent.finish > 90 && code.length < 8100)
  assert.equal(sent.frames.length, (Math.ceil(sent.finish * 10) + 1) * 6)
  assert.equal(Buffer.from(code, 'base64url').length, sent.frames.length + 3)
  const ghost = new TrailPartner(sent),
    f = new MeadowPlay(nop).chuan
  let flags = 0
  for (let i = 0; i < samples.length; i++) {
    const t = (i + 1) / 10,
      raw = samples[i]
    flags |= ghost.place(t, f)
    assert.equal(ghost.place(t, f), 0)
    assert.ok(Math.abs(f.s - raw.s) < 0.017)
    assert.ok(Math.abs(f.offset - raw.x) <= 0.10001)
    assert.ok(Math.abs(f.y - raw.y) < 0.29)
    assert.ok(Math.abs(f.pose.tuck - raw.tuck) < 0.034 && Math.abs(f.pose.lean - raw.lean) < 0.067)
  }
  assert.equal(flags, gesture.anchor | gesture.throw | gesture.sling | gesture.five)
  ghost.place(sent.finish - 1 / 120, f)
  const y = f.y
  assert.ok(f.pose.lift > 10)
  ghost.place(sent.finish + 1 / 120, f)
  assert.ok(f.airborne && Math.abs(f.y - y) < 0.4)
  ghost.place(sent.finish + 2.6, f)
  assert.equal(f.s, finishLine + 25)
  assert.ok(f.rest && !f.airborne && f.pose.lift === 0)
})

test('收到 36 号整趟雪迹，35 号借弯、回正、弹上屋脊、扔球和破球，回寄后互换角色', () => {
  const first = send()
  const reply = send(first.sent)
  assert.equal(reply.m.player, reply.m.xiao)
  assert.equal(reply.m.recordingSkier, reply.m.chuan)
  assert.ok(reply.m.fullView && reply.sent.orange)
  assert.equal(reply.m.chuan.ended, first.sent.finish)
  assert.ok(reply.cues.includes('aurora_burst') && reply.cues.includes('slingshot_launch'))
  assert.ok(reply.top >= 12 && reply.deck > 75 && reply.cues.includes('bell_ring'))
  assert.ok(reply.cues.includes('snowball_hit') && reply.cues.includes('chuckle'))
  assert.ok(reply.m.golden.some((strip) => strip.side === 1 && strip.s > 0))
  assert.equal(encodeTape(first.sent), first.code)
  const back = send(reply.sent)
  assert.equal(back.m.player, back.m.chuan)
  assert.equal(back.m.recordingSkier, back.m.xiao)
  assert.ok(!back.sent.orange)
  assert.equal(back.m.xiao.ended, reply.sent.finish)
  assert.ok(back.cues.includes('slingshot_launch'))
  back.m.restart()
  assert.equal(back.m.postcardTape, undefined)
  assert.equal(back.m.recordingSkier, back.m.xiao)
  assert.equal(back.m.director.throws, 0)
})

test('雪迹拒绝越界、回退、异常姿态、坏时长、超长数据和混入主线留招后缀', () => {
  const { code } = send()
  function change(index, byte) {
    const raw = Buffer.from(code, 'base64url')
    raw[index < 0 ? raw.length + index : index] = byte
    return raw.toString('base64url')
  }
  for (const broken of [
    code + '.5s16',
    code.slice(0, -8),
    code.repeat(2),
    change(0, 3),
    change(0, 0),
    change(1, 128),
    change(1, Buffer.from(code, 'base64url')[1] | 0x80),
    change(2, 255),
    change(3, 1),
    change(4, 1),
    change(5, 128),
    change(6, 64),
    change(-6, 200),
    change(303, 0),
    change(303, 250),
    change(305, 255),
    change(306, 255),
    change(306, 0),
    change(308, 255),
    change(308, 0x50),
    change(308, 0x20)
  ])
    assert.equal(decodeTape(broken, lengths), undefined)
})

test('一个全程俯身、另一个放松慢滑，收信人仍能拉住丝带，不改写来信的到达时间', () => {
  for (const tuck of [false, true]) {
    const source = new MeadowPlay(nop)
    source.toggleSoloAssist()
    const slide = (m, fast) => {
      let longest = 0
      const input = { blue: { steer: 0, tuck: fast }, orange: idle }
      for (let i = 0; i < 125 * 60 && !m.finished; i++) {
        m.tick(1 / 60, input)
        if (m.progressS < finishLine - 30) {
          longest = Math.max(longest, Math.abs(m.chuan.s - m.xiao.s))
          if (m.replay) assert.ok(m.ribbonActive)
        }
      }
      assert.ok(m.finished)
      return longest
    }
    slide(source, tuck)
    const sent = decodeTape(encodeTape(source.postcardTape), lengths)
    const next = new MeadowPlay(nop, sent)
    const gap = slide(next, !tuck)
    assert.ok(gap > 4 && gap < 8)
    assert.equal(next.recordingSkier.ended, sent.finish)
  }
})

test('碰撞后贴住真实冰面，高架滑出时逐步回到下层，跳幕不能导出半截雪迹', () => {
  const m = new MeadowPlay(nop)
  for (const f of m.pair) {
    f.s = f.pose.s = 565
    f.offset = 23.9
    f.x = trackCenter(f.s) + f.offset
    f.y = groundY(f.s, f.x)
  }
  m.tick(0.1, still)
  for (const f of m.pair) {
    assert.ok(Math.abs(f.offset) <= trackHalf(f.s))
    assert.equal(f.y, groundY(f.s, f.x))
  }
  const exit = canyonRoof.start + 96
  m.chuan.s = m.chuan.pose.s = exit
  m.chuan.offset = 20.6
  m.chuan.pose.airDuration = 1
  m.chuan.y = groundY(exit, trackCenter(exit) + 20.6) + 9
  m.tick(0.1, still)
  assert.ok(m.chuan.offset >= 19.09 && m.chuan.offset < 20.6)
  m.jumpToAct(4)
  for (let i = 0; i < 1200 && !m.finished; i++) m.tick(1 / 60, still)
  assert.ok(m.finished)
  assert.equal(m.postcardTape, undefined)
})

test('冰湖相撞后持续朝外压，雪人滑到雪堤边停住横移，左右两岸均可录制', () => {
  for (const side of [-1, 1]) {
    const m = new MeadowPlay(nop)
    for (const [f, off, speed] of [
      [m.chuan, 19.4, -3],
      [m.xiao, 17.97, 12]
    ]) {
      const s = 560,
        offset = off * side,
        x = trackCenter(s) + offset
      Object.assign(f, { s, offset, x, z: -s, y: groundY(s, x), vx: side * speed })
      f.pose.s = s
      f.pose.x = offset
    }
    let peak = 0
    for (let j = 0; j < 210; j++) {
      m.tick(1 / 120, { blue: { steer: side, tuck: false }, orange: idle })
      peak = Math.max(peak, Math.abs(m.chuan.offset))
    }
    assert.equal(m.director.tumbles, 1)
    assert.equal(peak, trackHalf(560))
  }
})

test('来信已经跌下薄冰时，收信人沿完整桥面借力救人，不会两人同时悬空或把绳速带过终点', () => {
  const source = new MeadowPlay(nop)
  for (let j = 0; j < 60 * 125 && !source.finished; j++) {
    const s = source.chuan.s
    source.tick(1 / 60, {
      blue: { tuck: s < breakaway.start - 55, steer: s > breakaway.start + 45 ? 1 : 0 },
      orange: { tuck: true, steer: 0 }
    })
  }
  assert.equal(source.director.caught, 1)
  const sent = decodeTape(encodeTape(source.postcardTape), lengths)
  const actions = []
  const m = new MeadowPlay((e) => actions.push(e), sent)
  let reaching = 0
  for (let j = 0; j < 60 * 125 && !m.finished; j++) {
    m.tick(1 / 60, { blue: { tuck: false, steer: m.player.s > breakaway.start - 65 ? -1 : 0 }, orange: idle })
    if (m.recordingSkier.state === 'rescue') {
      assert.equal(m.player.state, 'ski')
      assert.ok(m.player.lending && m.player.reaching * m.recordingSkier.reaching < 0)
      reaching++
    }
    assert.ok(m.player.pose.speed < 50)
  }
  assert.equal(m.director.rescues, 1)
  assert.equal(actions.filter((e) => e === 'rope_rescue').length, 1)
  assert.ok(reaching > 25 && m.finished)
  assert.equal(m.recordingSkier.ended, sent.finish)
  const reply = decodeTape(encodeTape(m.postcardTape), lengths)
  assert.ok(reply?.orange)
  assert.ok(!new TrailPartner(reply).takesRope)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { StarlightPostcard } from '../src/starlightPostcard.ts'
import { decodeTape, encodeTape } from '../src/memories.ts'
import { TrailPartner } from '../src/starlightTape.ts'
import { ZenCourse, ZenPlay, sector, season, sectionLength, lakeGrade } from '../src/zenCourse.ts'
import {
  baseHeight,
  bendEnd,
  buildSceneryLayout,
  buildScenicLamps,
  cableHeight,
  cableStations,
  groundY,
  inFlightLane,
  railPose,
  skyHeight,
  skyOffset,
  skyways,
  starlightCliffs,
  trackCenter
} from '../src/starlightCourse.ts'

const idle = { steer: 0, tuck: false }
const release = { ...idle, released: true }
const still = { blue: idle, orange: idle }
const rates = [20, 30, 60, 90, 120, 144]

function place(m, s, speed, offset = 2) {
  for (const f of m.pair) {
    m.place(f, s, -f.side * offset)
    f.pose.speed = speed
    f.charge = 1
  }
}

test('起点、落差、助滑坡和五处着陆通道由同一套地形决定', () => {
  assert.equal(baseHeight(0), 600)
  assert.ok(Math.abs(baseHeight(0) - baseHeight(2100) - 565) < 0.01)
  assert.ok(baseHeight(35) - baseHeight(36) > 0.81)
  assert.deepEqual(
    starlightCliffs.map((c) => [c.s, c.drop, c.span]),
    [
      [92, 24, 62],
      [432, 28, 72],
      [845, 22, 60],
      [1252, 35, 88],
      [1922, 24, 68]
    ]
  )
  for (const c of starlightCliffs) assert.ok(Math.abs(baseHeight(c.s) - baseHeight(c.s + 5) - c.drop) < 1e-7)
  const lamps = buildScenicLamps()
  assert.equal(lamps.length, 52)
  assert.ok(lamps.every((lamp) => !inFlightLane(lamp.s)))
  assert.ok(buildSceneryLayout().trees.every((tree) => !inFlightLane(-tree.z)))
})

test('雪巅和极光灯廊都有陡降，俯身穿过灯廊后在山脚逐步减速', () => {
  assert.ok(baseHeight(8) - baseHeight(84) > 50)
  assert.ok(baseHeight(1374) - baseHeight(1748) > 110)
  const tuck = { steer: 0, tuck: true }
  for (const hz of rates) {
    const m = new MeadowPlay(() => {})
    const at = (s) => {
      while (m.progressS < s && m.run.time < 100) m.tick(1 / hz, { blue: tuck, orange: tuck })
      assert.ok(m.progressS >= s)
      return m.chuan.pose.speed
    }
    const first = at(90)
    const lake = at(620)
    const lights = at(1600)
    const cave = at(1900)
    const carpet = at(2040)
    const fire = at(2095)
    assert.ok(first > 35 && lights > 31 && lights > lake + 6)
    assert.ok(lights > cave && cave > carpet && carpet > fire && fire < 23)
  }
})

test('五连崖六档帧率，慢滑、俯身、提前松手都只有一段世界坐标抛物线，安全飞过索道和烟囱', () => {
  let minStack = Infinity,
    minCar = Infinity
  for (const c of starlightCliffs)
    for (const hz of rates)
      for (const speed of [19, 24, 31, 38])
        for (const early of [0, 0.05, 0.2, 0.22, 0.23, 0.35, 0.65, 0.94, 1.2]) {
          const cues = []
          const m = new MeadowPlay((cue) => cues.push(cue))
          const f = m.chuan
          const start = c.s - speed * (early || 0.001)
          place(m, start, speed)
          const y = f.y
          const label = [c.kind, hz, speed, early].join(' / ')
          let airborne = 0,
            duration = 0,
            last = 0,
            vy = 0,
            top = 0,
            acceleration = 0
          for (let k = 0; k < hz * 6; k++) {
            const tick = m.run.time
            m.tick(1 / hz, k === 0 && early ? { blue: release, orange: release } : still)
            if (m.run.time === tick) continue
            if (!f.airborne) break
            assert.equal(f.cliff, c, label)
            if (!airborne++) {
              duration = f.pose.airDuration
              acceleration = f.flightGravity
              if (!f.pose.pop) assert.equal(acceleration, 9.81)
              vy = f.vy + acceleration * f.pose.airTime
              assert.equal(f.pose.pop, early > 0 && early <= 0.22, label)
              const target = early > 0 && early <= 0.22 ? c.maxFlight : c.flight
              assert.ok(Math.abs(duration - early - target) < 0.04, label)
            }
            assert.ok(f.pose.airTime > last && f.y >= f.ground, label)
            last = f.pose.airTime
            const error = Math.abs(f.y - (y + vy * last - 0.5 * acceleration * last * last))
            assert.ok(error < 0.035, label + ' 弹道误差 ' + error + ' m，位置 ' + f.s)
            top = Math.max(top, f.pose.lift)
            if (c.kind === 'cable' && cableStations.some((s) => Math.abs(s - f.s) < 2))
              minCar = Math.min(minCar, f.y - cableHeight(f.x))
            if (c.kind === 'rail' && Math.abs(f.s - 1288) < 2.5) {
              const bridge = railPose(bendEnd)
              minStack = Math.min(minStack, f.y - bridge.y - 3.86)
            }
          }
          assert.ok(airborne > 0 && !f.airborne && last >= duration - 1 / hz - 0.009, label)
          assert.equal(cues.filter((k) => k === 'launch').length, 2, label)
          assert.equal(cues.filter((k) => k === 'land').length, 2, label)
          assert.ok(f.s >= c.s + c.span + 3.5 && f.s <= c.s + 39 * c.maxFlight + 2, label + ' 落点 ' + f.s)
          assert.ok(top > c.drop - 1.8 && top <= 56, label + ' 净高 ' + top)
          assert.equal(f.y, groundY(f.s, f.x))
        }
  console.log('最小飞越净空，烟囱', minStack.toFixed(2), 'm，索道', minCar.toFixed(2), 'm')
  assert.ok(minStack >= 4.5, '烟囱 ' + minStack)
  assert.ok(minCar >= 3, '索道 ' + minCar)
})

test('提前 0.22 秒仍可弹射，飞行时长与顶点增益分别满足上限', () => {
  for (const cliff of starlightCliffs)
    for (const speed of [19, 27, 38]) {
      function peak(pop) {
        const m = new MeadowPlay(() => {})
        place(m, cliff.s - 0.001, speed)
        const f = m.chuan
        let h = f.y
        for (let k = 0; k < 480; k++) {
          m.tick(1 / 120, { blue: pop && !k ? release : idle, orange: idle })
          if (!f.airborne) break
          h = Math.max(h, f.y)
        }
        return h
      }
      const gain = peak(true) - peak(false)
      assert.ok(gain >= 2.5 && gain <= 3.8, [cliff.kind, speed, gain])
    }
})

test('雪村屋顶与水晶天桥滑出时承接真实高度，越崖不重新起跳', () => {
  for (const [lane, index] of [
    [0, 1],
    [1, 3]
  ]) {
    const c = starlightCliffs[index],
      way = skyways[lane],
      cues = []
    const m = new MeadowPlay((k) => cues.push(k))
    const f = m.chuan
    const start = way.end - 4
    place(m, start, 30)
    m.place(f, start, skyOffset(lane, start))
    f.upper = lane
    f.pose.speed = 30
    f.y = f.ground = skyHeight(lane, start)
    let peak = 0,
      last = f.y,
      speed = 30,
      seen = false
    while (f.s < c.s + c.span + 35) {
      m.tick(1 / 120, still)
      assert.ok(Math.abs(f.y - last) < 0.38)
      if (!seen && f.cliff) {
        assert.ok(Math.abs(f.pose.speed - speed) < 0.1)
        assert.ok(f.y > baseHeight(c.s) + 8)
        seen = true
      }
      peak = Math.max(peak, f.pose.lift)
      speed = f.pose.speed
      last = f.y
      if (seen && !f.airborne) break
    }
    assert.equal(cues.filter((x) => x === 'launch').length, 2)
    assert.ok(seen && !f.airborne && f.s > c.s + c.span)
    assert.ok(peak > c.drop + 8 && peak < 56)
    if (lane === 0) assert.ok(f.ice > 0.9)
  }
})

test('提前从水晶桥侧面滑出后，掠过崖沿时松手不能再弹射一次', () => {
  const events = []
  const m = new MeadowPlay((cue) => events.push(cue))
  const f = m.chuan
  const c = starlightCliffs[3]
  const start = 1223.65
  m.place(f, start, skyOffset(1, start) + 3.42)
  m.place(m.xiao, start - 5, -2)
  f.pose.speed = 22.9
  f.upper = 1
  f.vx = 7
  f.y = f.ground = skyHeight(1, start)
  let first = 0,
    peak = 0,
    second = false
  for (let k = 0; k < 680; k++) {
    const lift = !second && f.s >= 1249
    const before = f.vy
    m.tick(1 / 120, { blue: lift ? release : { steer: 0, tuck: !second }, orange: idle })
    if (lift) {
      second = true
      assert.ok(f.vy < before)
      assert.equal(f.pose.pop, false)
    }
    if (!k) {
      assert.equal(f.cliff, c)
      first = f.pose.launchS
    }
    peak = Math.max(peak, f.pose.lift)
    if (!f.airborne) break
    assert.equal(f.pose.launchS, first)
  }
  assert.ok(second && peak > 45 && peak <= 56 && f.s > c.s + c.span)
  assert.equal(events.filter((e) => e === 'launch').length, 2)
})

test('临崖雪球自动脱困，同崖才触发一次高空击掌，明信片的首格优先给击掌', () => {
  const cues = []
  const m = new MeadowPlay((k) => cues.push(k))
  place(m, 91.94, 27, 1.6)
  const f = m.chuan
  f.state = 'snowball'
  f.stateAt = 0
  m.tick(1 / 120, still)
  assert.equal(f.state, 'ski')
  assert.equal(f.cliff?.id, 1)
  assert.equal(cues.filter((c) => c === 'break_free').length, 1)
  const photos = Object.create(StarlightPostcard.prototype)
  photos.taken = [true, true, true, false]
  let shots = 0
  for (let i = 0; i < 330; i++) {
    m.tick(1 / 120, still)
    if (photos.next(m) === 0) shots++
  }
  assert.equal(cues.filter((c) => c === 'high_five').length, 1)
  assert.equal(m.director.cliffFiveId, 1)
  assert.ok(m.director.highestPair > 21 && m.wonder > 0.13)
  assert.equal(shots, 1)
  const far = new MeadowPlay(() => {})
  place(far, 91.94, 27, 4)
  for (let i = 0; i < 320; i++) far.tick(1 / 120, still)
  assert.equal(far.director.cliffFiveId, 0)
})

test('腾空转体整圈结算，最后 0.25 秒板头回正。压稳有 2 秒重踏，转体另加 1.5 米每秒', () => {
  for (const style of [0, 1, 2])
    for (const tuck of [true, false])
      for (const speed of [25, 38]) {
        const cues = []
        const m = new MeadowPlay((k) => cues.push(k))
        place(m, 1251.95, speed)
        const f = m.chuan
        let before = 0,
          end = false
        for (let i = 0; i < 520; i++) {
          const steer = style === 2 ? -1 : style === 1 && i < 61 ? 1 : 0
          before = f.pose.speed
          m.tick(1 / 120, { blue: { steer, tuck }, orange: idle })
          if (f.airborne && f.pose.airDuration - f.pose.airTime < 0.25) assert.equal(f.pose.spin, 0)
          if (!f.airborne) {
            end = true
            break
          }
        }
        assert.ok(end)
        assert.equal(f.spins, style)
        assert.equal(cues.filter((c) => c === 'air_spin').length, style)
        assert.equal(cues.filter((c) => c === 'big_stomp').length, +tuck)
        assert.ok(Math.abs(f.pose.speed - Math.min(39, before + (tuck ? (style ? 8 : 6.5) : 0))) < 0.001)
        assert.equal(f.pose.stomp, tuck ? 2 : 0)
        for (let i = 0; i < 245; i++) m.tick(1 / 120, still)
        assert.equal(f.pose.stomp, 0)
      }
})

test('第六版雪迹保留 45 米以上净高，四分之一米精度，回信换位', () => {
  const m = new MeadowPlay(() => {})
  m.toggleSoloAssist()
  const h = []
  let mark = -10,
    side = 0,
    pressed = false
  for (let j = 0; j < 2400 && !m.finished; j++) {
    const f = m.chuan
    if (mark < 0 && f.s >= skyways[1].start - 49) {
      mark = j
      side = f.offset < m.xiao.offset ? -1 : 1
    }
    const pull = mark >= 0 && j - mark < 18
    const steer = pull && j - mark < 11 ? side : 0
    m.tick(1 / 20, { blue: { steer, tuck: pull, released: pressed && !pull }, orange: idle })
    pressed = pull
    if (j % 2 === 1 && !f.ended) h.push(f.pose.lift)
  }
  const tape = m.postcardTape
  assert.equal(tape.stage, 6)
  assert.ok(Math.max(...h) > 45)
  const code = encodeTape(tape),
    decoded = decodeTape(code, [])
  assert.equal(encodeTape(decoded), code)
  const guest = new MeadowPlay(() => {}, decoded)
  const replay = new TrailPartner(decoded)
  const f = new MeadowPlay(() => {}).chuan
  for (const [i, height] of h.entries()) {
    const sample = decoded.frames[(i + 1) * 6 + 3]
    assert.ok(Math.abs((sample - 20) / 4 - height) <= 0.12501)
    replay.place((i + 1) / 10, f)
    assert.ok(Math.abs(f.pose.lift - height) <= 0.25)
  }
  for (let j = 0; j < 2400 && !guest.finished; j++) guest.tick(0.05, still)
  assert.ok(guest.postcardTape.orange && guest.postcardTape.stage === 6)
  const bad = Buffer.from(code, 'base64url')
  bad[9 + 3] = 245
  assert.equal(decodeTape(bad.toString('base64url'), []), undefined)
})

test('V6.0 与 V6.1 的五号雪迹保持原字节，旧高架和断桥线路可跨新崖并回寄新版', () => {
  for (const short of [true, false])
    for (const orange of [true, false]) {
      const wire = Buffer.alloc(3 + 901 * 6)
      wire[0] = 5
      wire.writeUInt16BE(9000 | (orange ? 0x8000 : 0) | (short ? 0 : 0x4000), 1)
      for (let k = 0; k <= 900; k++) {
        const pos = 3 + k * 6,
          s = 8 + ((short ? 1517 : 2092) * k) / 900
        wire.writeUInt16BE(Math.round(s * (short ? 40 : 30)), pos)
        wire[pos + 2] = orange ? 144 : 112
        wire[pos + 3] = 48
        if (s > (short ? 796 : 1093) && s < (short ? 924 : 1277)) {
          wire[pos + 3] = 148
          wire[pos + 5] = 32
        }
      }
      const code = wire.toString('base64url')
      const old = decodeTape(code, [])
      assert.equal(old.stage, 5)
      assert.equal(encodeTape(old), code)
      const m = new MeadowPlay(() => {}, old)
      const seen = new Set()
      for (let k = 0; k < 2800 && !m.finished; k++) {
        m.tick(0.05, still)
        if (m.companion.cliff) seen.add(m.companion.cliff.id)
      }
      assert.ok(m.finished && m.postcardTape.stage === 6)
      assert.equal(!!m.postcardTape.orange, !orange)
      assert.equal(seen.size, 5)
    }
})

test('星夜冰瀑 10,000 米采样，三种台沿各落差 24 米，入口出口一阶连续且从不上坡', () => {
  const course = new ZenCourse(7539),
    lips = new Set()
  for (let s = 0; s <= 10000; s += 0.25) {
    const i = sector(s)
    if (season(i) !== 2) continue
    const profile = course.shape(i),
      lip = profile.iceLip
    const start = i * sectionLength
    lips.add(lip - start)
    assert.ok(course.height(s + 0.25) < course.height(s), '上坡 ' + s)
    if (s === start) {
      for (const p of [start, lip, lip + 12, start + 430, start + 600]) {
        const e = 0.0001
        assert.ok(Math.abs((course.height(p + e) - 2 * course.height(p) + course.height(p - e)) / e) < 1e-5)
      }
      assert.ok(Math.abs(course.height(lip) - course.height(lip + 12) - 24) < 1e-7)
      assert.ok(
        Math.abs(
          course.height(lip + 12) - course.height(start + 430) - (start + 430 - lip - 12) * lakeGrade
        ) < 1e-7
      )
    }
  }
  assert.deepEqual(
    [...lips].sort((a, b) => a - b),
    [78, 92, 106]
  )
})

test('十二组种子的冬夜提前起跳，离崖前开启镜面，双板落入同一反射平面', () => {
  for (let seed = 0; seed < 12; seed++)
    for (const lead of [0, 0.05, 0.4, 0.8, 1.2, 1.38]) {
      const cues = []
      const m = new ZenPlay((k) => cues.push(k), seed * 12345 + 35)
      const c = m.course,
        lip = c.shape(2).iceLip
      const s = lip - (lead || 0.002) * 22
      assert.equal(c.polishAt(lip - 11), 0)
      assert.ok(c.polishAt(lip - 9) > 0)
      for (const f of m.pair) {
        f.s = f.pose.s = s
        f.x = c.center(s) + f.offset
        f.y = f.ground = c.height(s) - m.originY
        f.pose.speed = 22
        f.charge = 1
      }
      let last = 0
      for (let i = 0; i < 670; i++) {
        m.tick(1 / 120, { blue: i === 0 && lead ? release : { steer: 0, tuck: true }, orange: idle })
        if (!m.chuan.airborne) break
        last = m.chuan.pose.airTime
        if (m.chuan.s > lip + 10) assert.ok(c.polishAt(m.progressS) > 0.95)
        assert.ok(m.chuan.y >= m.chuan.ground)
      }
      assert.ok(Math.abs(last - (2.55 + lead)) < 0.05, [seed, lead, last])
      assert.ok(Math.abs(m.chuan.y + m.originY - c.mirrorHeight(m.chuan.s)) < 1e-6)
      assert.equal(cues.filter((k) => k === 'ice_fall').length, 1)
      assert.equal(cues.filter((k) => k === 'ice_touch').length, 1)
    }
})

test('跳幕冲线时明信片兜底抓拍至少隔开 1.4 秒，不会连续两帧拍出重复画面', () => {
  const m = new MeadowPlay(() => {})
  m.soloAssist = true
  m.jumpToAct(4)
  const photos = Object.create(StarlightPostcard.prototype)
  photos.taken = [false, false, false, false]
  photos.reset()
  const times = []
  for (let i = 0; i < 1600 && !m.finished; i++) {
    m.tick(1 / 120, { blue: { steer: 0, tuck: true }, orange: idle })
    const slot = photos.next(m)
    if (slot >= 0) {
      photos.taken[slot] = true
      times.push([slot, m.run.time])
    }
  }
  const fallbacks = times.filter(([slot]) => slot === 1 || slot === 2)
  assert.equal(fallbacks.length, 2)
  assert.ok(Math.abs(fallbacks[1][1] - fallbacks[0][1]) >= 1.39, String(fallbacks))
})

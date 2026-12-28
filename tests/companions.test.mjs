import test from 'node:test'
import assert from 'node:assert/strict'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { distance, floorY, angleDelta, lanternPoles, lanternWire } from '../src/snowPark.ts'

const rates = [20, 30, 60, 90, 120, 144]
const clamp = (n) => Math.min(1, Math.max(-1, n))
function play(hz, x = 1.54, s = 0, dx = -3.04, ds = 0, speed = 15) {
  const calls = []
  const f = new MeadowPlay((e, r) => calls.push({ e, t: r.time }))
  const a = f.chuan,
    b = f.xiao
  for (const r of [a, b]) {
    r.x = x + (r === b ? dx : 0)
    r.z = -s - (r === b ? ds : 0)
    r.y = r.ground = floorY(r.x, r.z)
    r.pose.speed = speed
    r.pose.tuck = +(speed >= 18)
  }
  let held = false
  const go = (steer = 0, tuck = false, touch = false) => {
    f.tick(1 / hz, {
      steer: touch ? 0 : steer,
      target: touch ? steer * 5.6 : undefined,
      tuck,
      pressed: tuck && !held,
      released: !tuck && held,
      grab: false
    })
    held = tuck
  }
  const aim = (x, d = 14) => clamp(angleDelta(Math.atan2(x - a.x, d), a.heading) * 1.93)
  return { f, a, b, go, aim, calls }
}

test('B01　两边都能借到。压实、外侧腾空和落点，按杆侧和先后手决定', () => {
  for (const hz of rates)
    for (const side of [-1, 1])
      for (const lead of [-1, 1]) {
        const { f, a, b, go, calls } = play(hz, -22, 112, side * 1.7, -lead * 1.3, 21)
        const outer = lead === 1 ? b : a,
          inner = outer === a ? b : a
        let start,
          end,
          max = 0
        for (let i = 0; i < 4 * hz; i++) {
          const before = distance(a, b)
          const turn = -lead * side
          if (i / hz >= 0.5 && i / hz < 0.9) {
            assert.equal(f.tow.joined, true, [hz, side, lead, i])
            assert.ok(before > 1.3 && before <= 2.85 && f.tow.inReach(f.park))
            assert.equal(f.tow.turn, turn)
            assert.ok(outer.reaching * inner.reaching < -0.8)
            assert.equal(f.canSpray, false)
          }
          const tuck = i / hz < 1.04
          go(tuck && i / hz >= 0.45 ? turn * 0.7 : 0, tuck, hz === 30)
          max = Math.max(max, outer.pose.lift)
          if (!start && outer.airborne) start = outer.pose.s
          if (start && !outer.airborne && !end) end = outer.pose.s
          assert.equal(inner.airborne, false)
        }
        assert.equal(f.tow.lastFlight, outer.side)
        assert.ok(max > 3 && end - start > 46, [hz, lead, max, end - start])
        assert.equal(f.tow.active, false)
        assert.deepEqual(
          calls.filter((c) => ['grip_pole', 'sling'].includes(c.e)).map((c) => c.e),
          ['grip_pole', 'sling']
        )
      }
})

test('B01　没有接住、松早、压反方向、取消输入和不玩时不能获得弹射', () => {
  for (const hz of rates)
    for (const move of ['miss', 'early', 'opposite', 'straight', 'cancel', 'decline', 'off']) {
      const { f, a, b, go, calls } = play(hz, -22, 112, move === 'miss' ? 8 : 1.7, 1.3, 21)
      f.options.pole = move !== 'off'
      let high = 0
      for (let i = 0; i < 3 * hz; i++) {
        if (move === 'cancel' && i === hz) f.resetControls()
        const steer = i / hz < 0.37 || move === 'straight' ? 0 : move === 'opposite' ? -0.88 : 0.75
        if (move === 'cancel' && i >= hz) f.tick(1 / hz, { steer: 0, tuck: false })
        else go(steer, move !== 'decline' && i / hz < (move === 'early' ? 0.18 : 1.07))
        high = Math.max(high, a.pose.lift, b.pose.lift)
      }
      assert.ok(high < 2.8 && !calls.some((c) => c.e === 'sling'), [move, hz, high])
      assert.equal(f.tow.lastFlight, 0)
    }
})

test('B01　从雪人村正常出发，早切外弧或稍晚追上都能完成，互换被弹出的人', () => {
  for (const hz of rates)
    for (const [cut, side] of [
      [29, 1],
      [33, 1],
      [48, -1],
      [54, -1],
      [59, -1]
    ]) {
      const { f, a, go, aim } = play(hz)
      let ready = 0
      for (let i = 0; i < hz * 14 && !f.tow.lastFlight; i++) {
        const x = a.s < cut ? 1.54 : a.s < 87 ? -19 : -24
        const steer = f.tow.active ? (f.tow.joined ? f.tow.turn * 0.59 : 0) : aim(x, 13)
        if (f.tow.charged) ready++
        go(steer, ready <= 1 + 0.115 * hz)
      }
      assert.equal(f.tow.lastFlight, side)
    }
})

function ride(hz, route, turn = 0) {
  const { f, a, b, go, calls } = play(hz, 8, 583, -3, 1, 8.2)
  const sled = f.sled
  let seen = 0,
    first = 0,
    maxY = 0,
    maxYaw = 0,
    side = 0,
    contact = false
  for (let k = 0; k < hz * 24; k++) {
    if (sled.ready) seen++
    if (!first) {
      assert.ok(!sled.riding)
      if (seen > hz * 1.8) {
        if (route === 'back') {
          for (let i = 0; i < hz; i++) go(1)
          assert.ok(!sled.waiting && !a.rest)
          break
        }
        assert.ok(Math.abs(f.xiao.pat) > 0.34)
        go(0, true)
        first = k
        assert.ok(sled.riding)
        continue
      }
      go()
    } else {
      const cue = route === 'in' && sled.raised > 0.24
      if (route === 'leave' && sled.progress >= 35) f.tick(1 / hz, { prank: true, tuck: false, steer: 0 })
      else go(turn, cue, hz === 30)
      maxYaw = Math.max(maxYaw, Math.abs(sled.yaw))
      maxY = Math.max(maxY, sled.bounce)
      if (sled.progress > 20 && !side) side = sled.z
      if (a.seated === 1) {
        assert.ok(Math.abs(a.sleigh - 1) < 1e-6 && distance(a, b) > 1.25)
        contact ||= b.polePush > 0.96
        assert.ok(!f.canSpray && !f.lift.riding)
      }
      if (!sled.riding) {
        assert.ok(!a.seated && !b.seated && a.pose.speed >= 7)
        return { f, sled, side, maxYaw, maxY, calls, contact, duration: (k - first) / hz }
      }
    }
  }
  assert.equal(route, 'back')
  assert.ok(!sled.riding && !calls.some((v) => v.e === 'board') && seen > 0)
}
test('B02　木雪橇自愿上车、转向、看举杖压过两道浪。错拍不坠车，按扬雪提前下车', () => {
  for (const hz of rates) {
    const right = ride(hz, 'in', 1)
    const left = ride(hz, 'in', -1)
    const miss = ride(hz, 'miss')
    const leave = ride(hz, 'leave')
    ride(hz, 'back')
    assert.ok(left.side - right.side > 3 && right.maxYaw <= 0.68)
    assert.ok(miss.sled.progress >= 80 && miss.sled.together === 0 && miss.maxY === 0)
    for (const trip of [left, right]) {
      assert.ok(trip.contact && trip.sled.together === 2 && trip.maxY > 1.5)
      assert.ok(trip.duration < miss.duration - 0.95, [hz, miss.duration, trip.duration])
      assert.deepEqual(
        trip.calls.filter((q) => q.e === 'sling' || q.e === 'runner_land').map((q) => q.e),
        ['sling', 'runner_land', 'sling', 'runner_land']
      )
    }
    assert.ok(leave.sled.progress < 40 && leave.duration < 5)
    const { f } = leave
    for (let i = 0; i < hz; i++) f.tick(1 / hz, { steer: 1, tuck: true })
    assert.ok(f.chuan.pose.speed > 14 && !f.chuan.rest && f.sled.progress < 40)
  }
})
test('B02　下站的木橇和候车线不重叠，俯身经过时不停，不自动接管', () => {
  for (const x of [6, 9, 11, 17, 22]) {
    const { f, go, a } = play(60, x, 583, -3, 0, 20)
    for (let i = 0; i < 160; i++) {
      go(0, true)
      assert.ok(!f.sled.waiting && !f.sled.riding && !f.lift.riding && !a.rest)
    }
  }
})

function slide(hz, mode) {
  const { f, a, b, go, calls } = play(hz)
  const slide = f.slide
  f.options.rescue = mode !== 'off'
  let reached = false,
    fore = 0,
    pressure = 0,
    front = 0
  for (let i = 0; i < hz * 20 && !slide.result && a.s < 151; i++) {
    const age = f.run.time - slide.started
    const heading = a.x < 43 ? 1.55 : Math.atan2(58 - a.x, Math.max(10, 32 - a.s))
    const turn =
      mode === 'edge' && age > 0.55 && age < 6
        ? clamp(angleDelta(1.25, a.heading) * 2.14)
        : clamp(angleDelta(heading, a.heading) * 1.96)
    const tuck =
      slide.running &&
      (mode === 'help' ? age > 1.18 : mode === 'fast' ? age < 1.05 || age > 1.45 : mode === 'dash')
    go(slide.running && mode !== 'edge' ? 0 : turn, tuck, hz === 30 || hz === 90)
    if (!slide.running) continue
    if (!reached) {
      assert.ok(a.s <= b.s && b.s >= 43)
      reached = true
    }
    assert.ok(slide.front >= front)
    front = slide.front
    if (age < 0.5 && age > 0) assert.ok(slide.warning)
    if (slide.pole.joined) {
      pressure += 1 / hz
      fore = slide.pole.leader.side
      assert.ok(slide.pole.clasp >= 0.18, '接杖判定与握处绘制共用实际接触时间')
      assert.ok(distance(a, b) < 3 && a.reaching * b.reaching < 0)
    }
    assert.ok(!f.canSpray && !f.lift.riding)
  }
  return { f, a, b, go, calls, fore, pressure, reached }
}

test('B03　同一个裂雪口，等小满来拉、抢到前面拉他、从侧边滑走和一起被埋', () => {
  for (const hz of rates) {
    for (const [mode, result, role] of [
      ['help', 'saved', -1],
      ['fast', 'pulled', 1],
      ['edge', 'safe', 0],
      ['dash', 'safe', 0],
      ['fail', 'powder', 0]
    ]) {
      const { f, a, b, go, calls, fore, pressure } = slide(hz, mode)
      assert.equal(f.slide.result, result, [hz, mode, f.slide.result])
      assert.equal(fore, role)
      assert.equal(calls.filter((x) => x.e === 'grip_pole').length, role ? 1 : 0)
      const sound = calls.find((x) => x.e === 'slab')
      assert.ok(sound && calls.find((x) => x.e === 'slide').t - sound.t >= 0.63)
      assert.ok(!f.slide.busy && !a.reaching && !b.reaching)
      if (role) assert.ok(pressure > 0.72 && a.s > 140)
      if (mode === 'edge') assert.ok(a.x > 68 && a.s < 70)
      if (mode === 'fail') {
        assert.equal(calls.filter((c) => c.e === 'burst').length, 1)
        assert.ok(a.buriedAt > 0 && b.buriedAt > 0)
        const dir = a.heading
        for (let i = 0; i < hz; i++) go(0.86, true)
        assert.ok(!a.recovery && !b.recovery && Math.abs(a.heading - dir) > 0.45)
      } else assert.ok(!calls.some((c) => c.e === 'burst'))
    }
  }
})
test('B03　自己先越过裂缝、关掉支线或留在雪人村都不启动雪浪', () => {
  const { f } = slide(60, 'off')
  assert.equal(f.slide.started, -100)
  for (const x of [1.54, 58]) {
    const { f, go } = play(60, x, 33, 2, -3)
    for (let i = 0; i < 210; i++) go()
    assert.ok(!f.slide.busy && f.slide.started < 0)
  }
})

test('B04　完整通过才记路线。相反岸边输入让次趟小满分别向湖面和松林指杖', () => {
  for (const dir of [-1, 0, 1]) {
    const { f, a, b, go } = play(60)
    assert.equal(f.habits.route, 0)
    const x = dir === -1 ? -14 : dir === 1 ? 27 : 48
    for (let i = 0; i < 290; i++) {
      a.x = x
      a.z = -(68 + i * 0.55)
      a.ice = +(dir < 0)
      f.habits.watch(a, b, 1 / 60)
    }
    assert.equal(f.habits.route, 0)
    f.habits.nextLap()
    assert.equal(f.habits.route, dir)
    a.x = 1.54
    a.z = b.z = -51
    f.friend.intent = 'coast'
    for (let j = 0; j < 49; j++) go()
    assert.equal(Math.sign(b.point), dir)
    a.jump = 'wall'
    a.pose.landing = 1
    f.habits.watch(a, b, 1 / 120)
    assert.equal(f.habits.flight, undefined)
    f.habits.nextLap()
    assert.equal(f.habits.flight, 'wall')
  }
})

test('林间跷板由实际同时踩板触发，第一块弹小满，第二块换阿川，慢滑也能配合', () => {
  for (const hz of rates)
    for (const gas of [false, true]) {
      const { f, a, b, go, aim, calls } = play(hz)
      const contact = [],
        jumps = []
      let apex = 0
      for (let i = 0; i < hz * 38 && a.s < 262; i++) {
        const s = a.s,
          active = calls.length
        go(aim(s < 39 ? 1.54 : s < 55 ? -30 : -54.76, 13), gas, hz === 30)
        for (const skier of [a, b])
          for (let j = 1; j < lanternPoles.length; j++) {
            const [x, , base] = lanternPoles[j - 1],
              [end, , last] = lanternPoles[j]
            const dx = end - x,
              ds = last - base
            const v = ((skier.x - x) * dx + (skier.s - base) * ds) / (dx * dx + ds * ds)
            if (v < 0 || v > 1) continue
            const [wx, wy, wz] = lanternWire(j, v)
            if (Math.hypot(skier.x - wx, skier.z - wz) < 1.06)
              assert.ok(wy - skier.y > 3.2, [hz, j, skier.s, wy - skier.y])
          }
        for (const call of calls.slice(active)) {
          if (call.e === 'rocker') {
            assert.ok(a.plank && a.plank === b.plank && a.x > b.x, [hz, gas, s])
            contact.push(call.t)
          }
          if (call.e === 'springboard') {
            const launched = a.airborne ? a : b
            assert.ok(launched.jump === 'seesaw' && a.airborne !== b.airborne)
            assert.ok(call.t - contact.at(-1) > 0.15)
            jumps.push(launched.side)
          }
        }
        apex = Math.max(apex, a.pose.lift, b.pose.lift)
      }
      assert.deepEqual(jumps, [-1, 1], [hz, gas])
      assert.equal(contact.length, 2)
      assert.ok(apex > (gas ? 5.3 : 3.1))
    }
})
test('两块跷板间横切后再转回来，小满只离队一次，接上第二跳仍会庆祝', () => {
  for (const hz of rates) {
    const { f, a, go, aim, calls } = play(hz)
    let turn = 0,
      changes = 0
    for (let i = 0; i < 35 * hz && a.s < 255; i++) {
      if (!turn && a.s >= 133) turn = f.run.time
      const crossing = turn && f.run.time - turn < 0.88
      const active = f.rockers.active
      go(crossing ? 1 : aim(a.s < 39 ? 1.54 : a.s < 55 ? -30 : -54.76, 13))
      if (turn && a.s < 195 && active !== f.rockers.active) changes++
    }
    assert.equal(changes, 2, hz)
    assert.equal(calls.filter(({ e }) => e === 'springboard').length, 2, hz)
    assert.deepEqual(
      calls.filter(({ e, t }) => e.startsWith('salute_') && t > turn).map(({ e }) => e),
      ['salute_orange', 'salute_blue'],
      hz
    )
  }
})

test('跷板少一人、站同侧或有人已腾空，都不能隔空压出奖励', () => {
  const { f, a, b } = play(60, -54, 116, -7, 0, 18)
  const d = f.rockers.decks[0]
  f.rockers.active = true
  for (const x of [-73, -52.8, -61]) {
    b.x = x
    b.pose.airDuration = x === -61 ? 0.5 : 0
    f.rockers.contact(f, 1 / 120)
    assert.ok(!d.launched && d.at < 0 && !a.airborne)
  }
})

test('C03　同一入口按候车位置换晨光、夜色。完整乘车和跳过都能直出，不再撞顶站塔柱', () => {
  for (const hz of rates)
    for (const side of [-1, 1])
      for (const skip of [true, false])
        for (const x of [18.6, 22, 25.5]) {
          const { f, a, b, go } = play(hz, x, 586, side * 2.5, 0, 8.2)
          f.friend.lane = side
          let board = false,
            arrived = false,
            impact = 0
          for (let i = 0; i < hz * 20; i++) {
            go(0, skip && f.lift.phase > 1 && f.lift.riding)
            board ||= f.lift.riding
            if (!board || f.lift.riding) continue
            arrived = true
            assert.equal(f.park.light, x < 20 ? 'dawn' : 'night')
            assert.ok(-a.dz > 0.98 && !a.airborne, [hz, side, x, a.s, a.x])
            impact = Math.max(impact, a.impact)
            if (a.s > 27) break
          }
          assert.ok(board && arrived && a.s > 27)
          assert.equal(impact, 0)
        }
})
test('C03　光景改变可选的西岸，不改主路、季节以外的判定或碰撞体', () => {
  const laps = ['sunset', 'night', 'dawn'].map((light) => {
    const { f, a, b, go } = play(60)
    f.park.light = light
    const trace = []
    for (let i = 0; i < 16 * 60; i++) {
      go(0, true)
      if (!(i % 20)) trace.push([a.x, a.s, a.y, a.pose.speed, b.s])
    }
    return trace
  })
  assert.deepEqual(laps[0], laps[1])
  assert.deepEqual(laps[1], laps[2])
  const coast = ['sunset', 'night', 'dawn'].map((light) => {
    const { f, a, go } = play(60, -41, 124, 2.6, 0, 16)
    f.park.light = light
    for (let i = 0; i < 100; i++) go(0, true)
    return a.s
  })
  assert.deepEqual(coast[0], coast[1])
  assert.ok(coast[2] > coast[0] + 3, coast)
  const { f: w } = play(60)
  for (const expected of ['night', 'dawn', 'sunset']) {
    w.park.nextLap(22)
    assert.equal(w.park.light, expected)
  }
})
test('C03　鹿只在观景台确实停留后出现，经过、腾空、扬雪时不抢镜', () => {
  for (const stop of [true, false]) {
    const { f, a, go } = play(60, -42, 137, 3, 0, 8.2)
    for (let i = 0; i < 140; i++) go(0, !stop)
    assert.equal(f.gladeAt > 0, stop)
    assert.equal(a.rest, stop)
  }
})

test('掉头回追时小满能从两侧收速出槽，不在同一面雪墙反复弹回', () => {
  for (const hz of rates)
    for (const side of [-1, 1])
      for (const back of [true, false]) {
        const { f, a, b, go } = play(hz, -3 + 33 * side, 478, -27 * side, 0, 17)
        a.heading = a.travel = back ? Math.PI : 0
        b.heading = b.travel = side * (back ? 1.97 : 1.1)
        let reunited = false
        for (let k = 0; k < hz * 3; k++) {
          go()
          assert.ok(!b.airborne || b.jump !== 'wall')
          reunited ||= distance(a, b) < 7
        }
        assert.ok(reunited && (b.x + 3) * side > 16)
      }
})

test('空中收拢时逐步错肩，落地前后都不会一帧跳开一米', () => {
  const { a, b, go } = play(120, 1, 82, -2.25, 0, 16)
  a.heading = a.travel = -0.08
  b.heading = b.travel = 0.03
  a.liftOff()
  b.liftOff()
  for (let i = 0; i < 208; i++) {
    const prev = { x: b.x, z: b.z }
    go()
    assert.ok(distance(prev, b) < 0.31)
    if (Math.abs(a.y - b.y) < 0.64) assert.ok(distance(a, b) > 0.91)
  }
  assert.ok(!a.airborne && !b.airborne)
})

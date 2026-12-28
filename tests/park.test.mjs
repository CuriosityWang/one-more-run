import * as THREE from 'three'
import { trail } from '../src/fieldTracks.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { floorY, pipe, rail, distance, roof, roofY, overRoof, angleDelta, Park } from '../src/snowPark.ts'
import { FieldSkier } from '../src/fieldSkier.ts'
import { Skier } from '../src/race.ts'

const rates = [20, 30, 60, 90, 120, 144]
function startAt(x, s, speed = 20) {
  const events = []
  const f = new MeadowPlay((name, r) => events.push([name, r.time, f.chuan.s]))
  for (const c of [f.chuan, f.xiao]) {
    c.x = x + (c === f.chuan ? 0 : 3)
    c.z = -s
    c.y = c.ground = floorY(c.x, c.z)
    c.pose.speed = speed
  }
  return { f, events }
}
function cross(
  hz,
  { pop = false, late = false, spin = false, low = false, coast = false, hold = true } = {}
) {
  const { f, events } = startAt(low ? 8 : roof.x, 260)
  const a = f.chuan
  let prev = true,
    maxSpin = 0,
    maxTilt = 0,
    fly = 0,
    launched = 0,
    landing,
    deck = false,
    over,
    spinEnd = 0,
    post,
    release = false
  for (let k = 0; k < hz * 18; k++) {
    const flight = a.airborne && a.jump === 'roof'
    const arm =
      pop && !release && (late ? flight && a.pose.airTime > 0.025 : a.onRoof && a.s > roof.eave - 1.35)
    release ||= arm
    const tuck = !coast && !arm && !(!hold && flight && a.pose.airTime > a.pose.airDuration - 0.25)
    const steer = spin && flight && a.pose.airTime > 0.12 ? 1 : 0
    f.tick(1 / hz, { steer, tuck, pressed: tuck && !prev, released: arm, grab: false })
    prev = tuck
    if (a.onRoof) {
      deck = true
      assert.ok(Math.abs(a.y - roofY(a.x, a.s)) < 0.002)
    }
    if (a.airborne && a.jump === 'roof') {
      if (!launched) launched = f.run.time
      maxSpin = Math.max(maxSpin, Math.abs(a.pose.spin))
      if (Math.abs(a.pose.spin) > 0.01) spinEnd = f.run.time
      maxTilt = Math.max(maxTilt, a.pose.trick)
    }
    if (Math.abs(a.s - rail.s) < 1) over = a.y
    if (!a.airborne && launched && !landing) {
      fly = f.run.time - launched
      landing = f.run.time
    }
    if (landing && f.run.time - landing >= 1 - 1e-6) {
      post = a.s
      break
    }
    if (a.s > 464) break
  }
  const times = (k) => events.filter(([e]) => e === k)
  return { deck, over, fly, post, spinEnd, maxSpin, maxTilt, landing, events, times }
}

test('屋顶两段按真实高度接雪。慢滑落到檐下，桥洞不会吸到桥上', () => {
  for (const hz of rates) {
    const high = cross(hz),
      slow = cross(hz, { coast: true }),
      low = cross(hz, { low: true })
    assert.ok(high.deck && high.over > rail.y + 4.5)
    assert.equal(high.times('launch').length, 2)
    assert.equal(high.times('land').length, 2)
    assert.equal(high.times('stomp').length, 2)
    assert.equal(high.times('train').length, 1)
    assert.ok(high.fly > 1.9 && high.fly < 2.4)
    assert.equal(slow.deck, false)
    assert.equal(low.deck, false)
    assert.equal(slow.times('launch').length, 1)
    assert.ok(low.over < rail.y - 5 && slow.over < rail.y - 5)
    assert.equal(low.times('launch').length, 0)
  }
})

test('台沿前后各能弹射，飞远四米以上，一秒压稳落地多滑两米以上', () => {
  for (const hz of rates) {
    const regular = cross(hz),
      charged = cross(hz, { pop: true }),
      late = cross(hz, { pop: true, late: true })
    const coast = cross(hz, { hold: false })
    const length = (q) => q.times('land').at(-1)[2] - q.times('launch').at(-1)[2]
    for (const run of [charged, late]) {
      assert.ok(length(run) - length(regular) >= 4, [hz, length(run), length(regular)])
      assert.equal(run.times('launch').length, 2)
    }
    assert.ok(regular.post - coast.post >= 2, [hz, regular.post, coast.post])
  }
})

test('空中明确横拨才旋转两周，地面持续转向不带进起跳，落地前自动收板', () => {
  for (const hz of rates) {
    const silent = cross(hz),
      spin = cross(hz, { spin: true })
    assert.equal(silent.maxSpin, 0)
    assert.ok(spin.maxSpin > 12.36 && spin.maxTilt > 0.98)
    assert.ok(spin.landing - spin.spinEnd > 0.24, [hz, spin.landing - spin.spinEnd])
    assert.ok(Math.abs(silent.landing - spin.landing) < 0.001)
  }
})

test('半管连续交替压刃三跳增高，之后封顶，放开方向可从槽底离开', () => {
  for (const hz of rates) {
    const { f, events } = startAt(0, 431)
    const a = f.chuan
    let side = -1
    const heights = []
    for (let i = 0; i < 16 * hz; i++) {
      if (a.airborne) side = Math.sign(pipe.x - a.x)
      const steer = side * Math.max(0.25, Math.min(1, (1.12 - Math.abs(a.heading)) * 2))
      f.tick(1 / hz, { steer, tuck: true, grab: false })
      if (a.airborne) heights[a.pumps] = Math.max(heights[a.pumps] || 0, a.pose.airTime)
      assert.ok(a.pumps <= 2)
    }
    assert.ok(events.filter((e) => e[0] === 'launch').length >= 3)
    assert.ok(heights[1] > heights[0] && heights[2] > heights[1], [hz, heights])
    const { f: direct } = startAt(pipe.x, 412)
    for (let i = 0; i < 10 * hz; i++) direct.tick(1 / hz, { steer: 0, tuck: true, grab: false })
    assert.ok(direct.chuan.s > pipe.end)
  }
})

test('从雪人村出发可一路上屋顶再借壁起跳。走低路时，小满走屋顶，两路都能汇合', () => {
  for (const high of [true, false]) {
    const events = []
    const f = new MeadowPlay((e) => events.push(e)),
      a = f.chuan,
      b = f.xiao
    let sawHigh = false,
      sawLow = false,
      again = false
    for (let i = 0; i < 26 * 60; i++) {
      const x = a.s < 248 ? 1.5 : high ? -14 : 8
      const approach = angleDelta(Math.atan2(x - a.x, 16), a.heading)
      const steer = a.s < 414 ? Math.max(-1, Math.min(1, approach * 1.83)) : high ? 0.8 : 0
      f.tick(1 / 60, { steer, tuck: true, grab: false })
      if (a.s > rail.s - 32 && a.s < rail.s + 20) {
        if (a.y > rail.y + 5 && b.y < rail.y - 4) sawHigh = true
        if (b.y > rail.y + 5 && a.y < rail.y - 4) sawLow = true
      }
      if (a.s > rail.s + 20 && Math.hypot(b.x - a.x, b.z - a.z) < 9) again = true
    }
    assert.ok(high ? sawHigh : sawLow)
    assert.ok(again)
    assert.equal(events.filter((e) => e === 'train').length, 1)
    if (high) assert.ok(events.filter((e) => e === 'launch').length >= 3)
  }
})

test('屋顶侧切、速度不足和窄边起跳都避开铁路和屋面实体', () => {
  const park = new Park()
  for (const x of [-24, -22, -18, -14, -10, -6, -4, 0]) {
    for (const speed of [8, 13, 14, 15.5, 20, 24.5]) {
      for (const heading of [-0.3, -0.1, 0, 0.1, 0.3]) {
        for (const turn of [-1, 0, 1]) {
          const a = new FieldSkier(1, new Skier(0), x)
          a.travel = a.heading = heading
          a.z = -301
          a.y = a.ground = floorY(x, a.z)
          a.pose.tuck = +(speed > 14)
          a.pose.speed = speed
          for (let i = 0; i < 1600 && a.s >= 298 && a.s < rail.s + 3; i++) {
            a.glide(1 / 120, a.onRoof && a.s > 348 ? turn : 0, speed, speed > 14, park)
            if (Math.abs(a.s - rail.s) < 2.05) {
              const dx = Math.abs(((a.x - rail.start) % rail.spacing) - rail.spacing * 0.5)
              const ceiling = rail.y - 5.8 + 4.25 * Math.sqrt(Math.max(0, 1 - (dx / 10.42) ** 2))
              assert.ok(a.y + 2.1 <= ceiling || a.y > rail.y + 4.14, [
                x,
                speed,
                heading,
                turn,
                a.s,
                a.y,
                ceiling
              ])
            }
            if (overRoof(a.x, a.s)) {
              const distance = a.y - roofY(a.x, a.s)
              assert.ok(distance >= -0.12 || distance < -2.86, [x, speed, heading, turn, a.s, distance])
            }
          }
        }
      }
    }
  }
})

test('明确转体可以反打收旋，离台前已压的方向与不足时间的短跳不强转', () => {
  for (const turning of [true, false]) {
    const { f } = startAt(roof.x, 374, 20)
    const a = f.chuan
    a.onRoof = true
    a.y = a.ground = roofY(a.x, a.s)
    let spin = 0,
      finalSpin = 0,
      ended = false
    for (let k = 0; k < 190; k++) {
      const steer = turning ? (a.pose.airTime < 0.08 ? 0 : a.pose.airTime < 0.32 ? 1 : -1) : 0.76
      f.tick(1 / 60, { steer, tuck: true, grab: false })
      spin = Math.max(spin, Math.abs(a.pose.spin))
      if (a.airborne && a.pose.airTime > 0.65) finalSpin = Math.max(finalSpin, Math.abs(a.pose.spin))
      if (a.pose.landing > 0) {
        ended = true
        break
      }
    }
    assert.ok(ended)
    if (turning) assert.ok(spin > 0.4 && spin < Math.PI)
    else assert.equal(spin, 0)
    assert.ok(finalSpin < 0.01)
  }
})

test('低速进站才乘车，缆车沿索道移动，途中可跳过，到站不附带跳跃和第二次登车', () => {
  for (const hz of rates) {
    for (const skip of [false, true]) {
      const { f, events } = startAt(22, 577, 8)
      let entry = 0,
        returned = 0,
        lastZ = -1000,
        pressed = false
      for (let k = 0; k < 15 * hz; k++) {
        const jump = skip && f.lift.riding && f.lift.phase > 1
        const held = skip && pressed && f.run.time < entry + 2
        f.tick(1 / hz, {
          tuck: jump || held,
          pressed: jump && !pressed,
          steer: 0,
          grab: false,
          released: pressed && !held
        })
        pressed ||= jump
        if (f.lift.riding && f.lift.travel > 0 && f.lift.travel < 1) {
          assert.ok(f.chuan.z >= lastZ - 0.06)
          assert.ok(f.chuan.y + 1 > floorY(f.chuan.x, f.chuan.z))
          lastZ = f.chuan.z
          assert.ok(!f.canSpray)
        }
        if (!entry && f.lift.riding) entry = f.run.time
        if (entry && !returned && !f.lift.riding) returned = f.run.time
      }
      assert.ok(entry > 3 && returned > entry)
      assert.ok(skip ? returned - entry < 1.15 : returned - entry > 7 && returned - entry < 8)
      assert.ok(f.chuan.s > -18 && f.chuan.s < 100)
      assert.deepEqual(
        events.filter(([e]) => ['board', 'arrive', 'launch'].includes(e)).map(([e]) => e),
        ['board', 'arrive']
      )
    }
    for (const [x, tuck] of [
      [22, true],
      [12, false]
    ]) {
      const { f, events } = startAt(x, 577)
      for (let i = 0; i < hz * 5; i++) f.tick(1 / hz, { steer: 0, grab: false, tuck })
      assert.ok(!f.lift.riding && f.chuan.s > 611)
      assert.ok(!events.some(([e]) => e === 'board'))
    }
  }
})

test('滑到湖边停下来，小满在长椅附近停住，转向重新出发，不被反复催促', () => {
  for (const x of [-46, -44, -42, -40, -38]) {
    const { f, events } = startAt(x, 119, 8.2)
    let stopped
    for (let i = 0; i < 35 * 60; i++) {
      f.tick(1 / 60, { steer: 0, tuck: false, grab: false })
      if (i === 600) stopped = [f.chuan.z, f.xiao.z]
    }
    assert.equal(f.friend.intent, 'wait')
    assert.ok(f.chuan.rest && f.xiao.rest && f.xiao.pose.speed < 0.01)
    assert.ok(Math.abs(stopped[0] - f.chuan.z) + Math.abs(stopped[1] - f.xiao.z) < 0.1)
    assert.ok(events.length === 0)
    for (let i = 0; i < 36; i++) f.tick(1 / 60, { steer: 0.53, tuck: false, grab: false })
    assert.ok(!f.chuan.rest && f.chuan.pose.speed > 3 && !f.xiao.rest)
  }
})

test('从山顶右切推球，直滑被埋、换线小满中招、从雪唇跳过。无人失去控制，礼帽保持归属', () => {
  for (const hz of rates)
    for (const expected of [1, -1, 0]) {
      const events = []
      const f = new MeadowPlay((name, r) => events.push([name, r.time]))
      const a = f.chuan,
        b = f.xiao,
        o = f.ball
      let radius = o.radius,
        arc = 0,
        entry = 0,
        owner,
        held = false,
        lift = 0
      for (let i = 0; i < hz * 31; i++) {
        const s = a.s
        const x =
          s < 213
            ? 1.54
            : s < 230
              ? 14
              : s < 249
                ? 22.42
                : s < 281
                  ? 22
                  : expected === 1
                    ? 22
                    : expected === -1
                      ? 28
                      : 20.18
        const steer = Math.max(
          -1,
          Math.min(1, angleDelta(Math.atan2(x - a.x, s < 249 ? 11 : 8), a.heading) * 2)
        )
        const tuck = a.s < 188
        const old = { x: o.x, z: o.z }
        f.tick(1 / hz, {
          steer,
          tuck,
          grab: false,
          prank: o.rolling,
          pressed: tuck && !held,
          released: !tuck && held
        })
        held = tuck
        if (!entry && o.rolling) {
          entry = f.run.time
          owner = f.hat
        }
        assert.ok(distance(o, old) <= 32 * (1 / hz + 1 / 120))
        assert.ok(o.radius >= radius)
        if (o.rolling) {
          assert.equal(f.canSpray, false)
          assert.equal(owner, f.hat)
          assert.ok(!f.duel.busy)
        }
        if (s > 348) lift = Math.max(lift, a.pose.lift)
        radius = o.radius
        arc = Math.max(arc, o.x)
        if (o.broken) break
      }
      assert.ok(entry > 12 && o.pushedByFriend && arc > 58)
      assert.equal(o.hit, expected, [hz, expected, o.hit])
      assert.ok(o.burstAt - o.crackedAt > 1.5)
      assert.equal(f.hat, owner)
      assert.deepEqual(
        events.filter(([e]) => e === 'crack' || e === 'burst').map(([e]) => e),
        ['crack', 'burst']
      )
      if (!expected) assert.ok(lift > 1.5)
      else {
        const heading = a.heading
        assert.ok((expected === 1 ? a : b).recovery > 0)
        for (let i = 0; i < Math.ceil(0.69 * hz); i++) f.tick(1 / hz, { steer: 1, tuck: false, grab: false })
        assert.ok(Math.abs(heading - a.heading) > 0.21 && a.recovery === 0 && b.recovery === 0)
      }
    }
})

test('只有玩家真推到才开滚。主动回到高处，球仍走完同一条路', () => {
  const pass = startAt(25, 247, 8.2)
  for (let i = 0; i < 4 * 60; i++) pass.f.tick(1 / 60, { tuck: false, steer: 0, grab: false })
  assert.equal(pass.f.ball.rolling, false)
  assert.equal(pass.f.ball.s, 267)
  const { f } = startAt(22, 249, 8.2)
  let length = 0,
    maxSeparation = 0
  for (let k = 0; k < 17 * 60; k++) {
    const o = f.ball,
      a = f.chuan
    const old = { x: o.x, z: o.z }
    f.tick(1 / 60, { steer: a.s > 280 ? 1 : 0, tuck: false, grab: false })
    length += distance(old, o)
    maxSeparation = Math.max(maxSeparation, distance(a, o))
    if (o.broken) break
  }
  assert.ok(maxSeparation > 48 && length > 108 && f.ball.broken && f.ball.burstAt > 10)
  assert.notEqual(f.ball.hit, 1)
})

test('险点回归。桥柱斜跳、在屋脊上提前松手或逆行都不穿入实体', () => {
  const park = new Park()
  for (const [zone, x, speed, heading, start] of [
    ['bridge', 8, 21.2, -0.63, 9],
    ['lip', -23, 13, 0, 0],
    ['roof', -23, 8.2, -0.63, 3],
    ['roof', -20, 18, -0.63, 21],
    ['back', -20, 18, Math.PI + 0.63, 24],
    ['roof', -23.65, 9.3, -1.23, 0.03],
    ['roof', -17.65, 28, 1.25, 9.4],
    ['roof', -14.51, 14.17, 1.25, 0.48]
  ]) {
    const a = new FieldSkier(1, new Skier(0), x)
    a.onRoof = zone === 'roof' || zone === 'back'
    a.z =
      zone === 'back'
        ? -roof.front - start
        : start - (zone === 'bridge' ? rail.s : zone === 'lip' ? roof.lip : roof.eave)
    a.y = a.ground = a.surface(x, a.z)
    a.heading = a.travel = heading
    a.pose.speed = speed
    a.pose.tuck = +(speed > 13)
    a.release()
    for (let n = 0; n < 530; n++) {
      a.glide(1 / 120, 0, speed, speed > 13, park)
      if (Math.abs(a.s - rail.s) < 2.05) {
        const dx = Math.abs(((a.x - rail.start) % rail.spacing) - rail.spacing * 0.5)
        const ceiling = rail.y - 5.8 + 4.25 * Math.sqrt(Math.max(0, 1 - (dx / 10.42) ** 2))
        assert.ok(a.y + 2.1 < ceiling || a.y > rail.y + 4.14, [zone, x, a.s, a.y, ceiling])
      }
      if (overRoof(a.x, a.s)) {
        const d = a.y - roofY(a.x, a.s)
        assert.ok(d > -0.12 || d < -2.86, [zone, x, a.s, d])
      }
    }
  }
})

test('半管用键盘交替满舵也能完成三连跳，脚下确实往前走，触雪前回正', () => {
  for (const hz of rates)
    for (const x of [-12, -3, 0, 7]) {
      const { f } = startAt(x, 432, 17)
      const a = f.chuan
      a.pose.tuck = 1
      let side = 1,
        prev = 0,
        air = false
      const launches = []
      for (let i = 0; i < 20 * hz; i++) {
        if (a.airborne) side = Math.sign(pipe.x - a.x)
        const before = a.s
        f.tick(1 / hz, { steer: side, tuck: true, grab: false })
        assert.ok(a.s >= before, [x, hz, i, a.s, before])
        if (a.airborne && !air) {
          launches.push([a.s, a.pose.airDuration])
          assert.ok(a.s > prev + 12)
          prev = a.s
        }
        air = a.airborne
        if (a.s > 568) break
      }
      assert.ok(a.s > 567 && launches.length >= 3)
      assert.ok(launches[2][1] > launches[1][1] && launches[1][1] > launches[0][1])
    }
})

test('候车区内起跳不会同时上车，真实落地并减速后重新计满停留时间', () => {
  const { f, events } = startAt(23, 595.8, 8.2)
  f.xiao.x = 20.8
  for (const c of [f.chuan, f.xiao]) c.travel = c.heading = 0.4
  for (let k = 0; k < 228; k++) {
    if (k === 17) assert.ok(f.chuan.s > 598.5)
    f.tick(1 / 60, { steer: 0, tuck: k < 17, pressed: k === 0, released: k === 17, grab: false })
    if (f.chuan.airborne) assert.ok(!f.lift.riding)
  }
  assert.deepEqual(
    events.slice(0, 3).map((v) => v[0]),
    ['launch', 'land', 'board']
  )
  assert.ok(events[2][1] - events[1][1] >= 0.8 && f.lift.riding)
})

test('乘车不交叉换座，从两侧进站都保持两个人的相对左右关系', () => {
  for (const side of [-1, 1]) {
    const { f } = startAt(22, 585, 8.2)
    f.xiao.x = f.chuan.x + side * 3
    f.friend.lane = side
    for (let i = 0; i < 9 * 60; i++) {
      f.tick(1 / 60, { steer: 0, tuck: false, grab: false })
      if (!f.lift.riding) continue
      assert.equal(Math.sign(f.xiao.x - f.chuan.x), side)
      assert.ok(distance(f.chuan, f.xiao) > 1.03)
    }
    assert.equal(f.lift.riding, true)
  }
})

test('真实雪痕网格保留上一趟，但两次乘车前后的顶点不再跨谷相连', () => {
  const scene = new THREE.Scene()
  const mark = trail(scene, 0xffbb15)
  const a = new FieldSkier(1, new Skier(0), 1)
  const { geometry } = scene.children[0]
  function check() {
    const pos = geometry.getAttribute('position')
    const faces = geometry.getIndex()
    let high = false,
      low = false
    for (let i = 0; i < geometry.drawRange.count; i += 3) {
      const z = [0, 1, 2].map((k) => pos.getZ(faces.getX(i + k)))
      assert.ok(Math.max(...z) - Math.min(...z) < 1.6, z)
      high ||= Math.max(...z) > 10
      low ||= Math.min(...z) < -590
    }
    assert.ok(high && low)
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = -21; i <= 603; i++) {
      a.z = -i
      mark(a, false)
      if (pass && i === -19) check()
    }
  }
  check()
  geometry.dispose()
  scene.children[0].material.dispose()
})

test('两人先从座椅前方滑出，再各自向外转身，绝不穿过椅背', () => {
  const { f } = startAt(22, 581, 8.2)
  let sat = false,
    front = false,
    returned = false
  for (let k = 0; k < 14 * 120; k++) {
    f.tick(1 / 120, { steer: 0, tuck: false, grab: false })
    if (f.lift.travel < 1) continue
    if (!f.lift.riding) {
      returned = true
      break
    }
    for (const rider of [f.chuan, f.xiao]) {
      if (rider.seated > 0.8) sat = true
      const edge = Math.abs(rider.x + 2)
      if (rider.z > 25.6) front = true
      if (edge < 1.7) assert.ok(rider.z >= 24)
      if (rider.z < 24) assert.ok(front && edge > 2.9)
    }
  }
  assert.ok(sat && front && returned)
})

test('半管回程朝铁路桥也能左右换刃，半途入槽时一直滑到出口，不原地掉头', () => {
  for (const hz of rates)
    for (const [x, s] of [
      [-12, 551],
      [-3, 551],
      [0, 551],
      [7, 551],
      [-3, 492]
    ]) {
      const { f } = startAt(x, s)
      const a = f.chuan
      for (const skier of [a, f.xiao]) {
        skier.travel = skier.heading = Math.PI
        skier.pose.tuck = 1
      }
      let steer = -1
      const walls = [],
        heights = []
      for (let k = 0; k < 15 * hz && a.s > pipe.start + 7; k++) {
        const air = a.airborne,
          before = a.s
        f.tick(1 / hz, { tuck: true, steer })
        assert.ok(a.s <= before, [s, x, hz, a.s, before])
        if (!air && a.airborne) {
          walls.push(Math.sign(a.x - pipe.x))
          heights.push(a.pose.airDuration)
          steer *= -1
        }
      }
      const sequence = s === 492 ? [1, -1] : [1, -1, 1]
      assert.deepEqual(walls.slice(0, sequence.length), sequence)
      assert.ok(a.s <= pipe.start + 7 && heights[1] > heights[0])
      if (sequence.length === 3) assert.ok(heights[2] > heights[1])
    }
})

test('小满先指壁再实跳。直滑才有一次换边提示，学会后不重复，经过缆车能找到返顶方法', () => {
  for (const hz of rates)
    for (const dir of [-1, 1]) {
      const { f } = startAt(-3, dir === 1 ? 414 : 555)
      const a = f.chuan,
        b = f.xiao
      for (const p of [a, b]) {
        p.heading = p.travel = dir === 1 ? 0 : Math.PI
        p.pose.tuck = 1
      }
      let point = false,
        lift = false,
        prompt = false,
        board = false,
        returned = false
      assert.match(f.nearby, /换边/)
      for (let i = 0; i < hz * 10 && a.s > 413 && a.s < 590; i++) {
        const prev = { x: b.x, z: b.z }
        f.tick(1 / hz, { steer: 0, tuck: true })
        assert.ok(distance(prev, b) < 32 * (1 / hz + 1 / 120))
        point ||= !lift && Math.abs(b.point) > 0.8
        lift ||= b.airborne && b.jump === 'wall' && b.pose.lift > 1.6 && b.pose.pop
        returned ||= lift && !b.airborne && distance(a, b) < 6
        if (f.hint.includes('雪墙')) {
          assert.ok(point && lift)
          prompt = true
        }
        board ||= f.hint.includes('缆车')
        assert.ok(!a.airborne && Math.abs(a.x - pipe.x) < 0.01)
      }
      assert.ok(point && lift && prompt && returned, [hz, dir, point, lift, prompt, returned])
      assert.equal(board, dir === 1)
    }
  const { f } = startAt(-3, 430)
  let jumped = false
  for (let i = 0; i < 360; i++) {
    f.tick(1 / 60, { steer: jumped ? 0 : -1, tuck: true })
    jumped ||= f.chuan.airborne
    assert.doesNotMatch(f.hint, /雪墙/)
  }
  assert.ok(jumped)
})

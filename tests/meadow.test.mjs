import test from 'node:test'
import assert from 'node:assert/strict'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { angleDelta, distance, pineLine, tower } from '../src/snowPark.ts'
import { range } from '../src/snowDuel.ts'

const rates = [20, 30, 60, 90, 120, 144]
const aim = (a, x) => Math.max(-1, Math.min(1, angleDelta(Math.atan2(x - a.x, 12), a.heading) * 1.85))
const iceLine = (s) => (s < 75 ? 0 : s < 121 ? -13 : s < 161 ? -11 : s < 193 ? -7 : -2)

function session(hz = 60) {
  const events = []
  const field = new MeadowPlay((cue, run) => events.push({ cue, t: run.time, snow: run.prank.result }))
  const tick = (seconds, input = {}) => {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      field.tick(1 / hz, {
        steer: 0,
        tuck: false,
        grab: false,
        ...input,
        released: !i && input.released,
        prank: !i && input.prank
      })
    }
  }
  return { field, tick, events }
}

test('雪原没有终点，两个身体独立前进，路标不随玩家绕回而复制', () => {
  for (const hz of rates) {
    const { field: f } = session(hz)
    const { chuan: a, xiao: b } = f
    const spots = f.marks.map((m) => [m.x, m.z])
    let changedSide = false
    for (let i = 0; i < 90 * hz; i++) {
      const oldA = { x: a.x, z: a.z },
        oldB = { x: b.x, z: b.z }
      f.tick(1 / hz, { steer: 0, tuck: true, grab: false })
      assert.ok(distance(a, oldA) < 32 * (1 / hz + 1 / 120), '阿川位置连续')
      assert.ok(distance(b, oldB) < 44 * (1 / hz + 1 / 120), '小满位置连续')
      if (f.run.orange.x > 1) changedSide = true
    }
    assert.equal(f.run.winter, 24)
    assert.ok(!f.run.done && !f.run.retry && changedSide)
    assert.deepEqual(
      f.marks.map((m) => [m.x, m.z]),
      spots
    )
    assert.ok(f.run.blue.s > f.run.stage.length)
  }
})

test('按住方向或横拖都能画一圈，松手后回落到跟拍', () => {
  for (const steering of [{ steer: 1 }, { target: 6 }, { target: -7 }]) {
    const { field, tick, events } = session()
    tick(4, steering)
    assert.ok(Math.abs(field.chuan.heading) > Math.PI * 2)
    assert.ok(Math.sign(field.chuan.heading) === Math.sign(steering.steer || steering.target))
    assert.ok(field.circle > 0.97)
    assert.equal(events.filter((e) => e.cue === 'salute_orange').length, 1)
    tick(1.6)
    assert.ok(field.circle < 0.03 && Math.abs(field.run.blue.lean) < 0.05)
  }
})

test('雪原蓄力松手双跳，小满晚半拍模仿，空中按住俯身双双落地加速', () => {
  const { field, tick, events } = session()
  const r = field.run
  tick(0.1, { tuck: true })
  tick(0.1, { released: true })
  assert.equal(r.blue.lift, 0)
  tick(0.5, { tuck: true })
  tick(0.1, { released: true })
  assert.ok(r.blue.lift > 0 && !r.orange.lift)
  tick(0.6, { tuck: true })
  assert.ok(r.blue.lift > 2 && r.orange.lift > 1.9)
  assert.ok(r.blue.trick > 0 && r.orange.trick > 0)
  tick(0.9, { tuck: true })
  assert.ok(!r.blue.lift && !r.orange.lift && r.blue.stomp && r.orange.stomp)
  assert.deepEqual(
    events.filter((e) => ['launch', 'land', 'stomp'].includes(e.cue)).map((e) => e.cue),
    ['launch', 'land', 'stomp']
  )
})

test('两次忽略邀请后安静同行，不会到了第六秒就丢帽，也不会追着打', () => {
  const { field: f, tick, events } = session()
  tick(3.6)
  assert.equal(f.hat, -1)
  assert.equal(f.friend.intent, 'invite')
  assert.ok(f.xiao.waving > 0.75)
  tick(16)
  assert.equal(f.friend.intent, 'quiet')
  tick(30)
  assert.equal(f.friend.intent, 'quiet')
  assert.equal(f.hat, -1)
  assert.equal(events.filter((e) => e.cue === 'powder_sweep').length, 0)
  assert.equal(events.filter((e) => e.cue === 'hat_land').length, 1)
})

test('阿川先切进雪人身边能抢到第一顶礼帽，小满会改从右侧追回', () => {
  const { field: f } = session()
  for (let i = 0; i < 135; i++)
    f.tick(1 / 60, { tuck: true, steer: aim(f.chuan, f.chuan.s < 30 ? -4.8 : 0), grab: false })
  assert.equal(f.hat, 1)
  assert.ok(f.xiao.x > f.chuan.x)
  assert.equal(f.friend.intent, 'hunt')
})

test('单回合从压刃到接触再飞帽，跳开、横移、对撞保留帽子', () => {
  for (const hz of rates)
    for (const mode of ['hit', 'jump', 'turn', 'clash']) {
      const { field: f, events } = session(hz)
      let first = -1,
        again = false,
        kick = false,
        ownSince = 0,
        asked = false
      const results = new Set()
      for (let i = 0; i < 8.2 * hz; i++) {
        const t = i / hz
        let prank = false,
          steer = 0,
          tuck = false,
          released = false
        if (!asked && f.canSpray && t >= 3) prank = asked = true
        if (f.duel.warning && first < 0) first = t
        if (first >= 0 && f.duel.warning) {
          if (mode === 'turn') steer = 1
          if (mode === 'clash' && t - first > 0.88 && !again) prank = again = true
          if (mode === 'jump') {
            tuck = t - first < 0.88
            if (!tuck && !kick) released = kick = true
          }
        }
        f.tick(1 / hz, { steer, tuck, prank, released, grab: false })
        if (f.hat === 1 && !ownSince) ownSince = f.run.time
        if (f.hat === -1 && ownSince) assert.ok(f.run.time - ownSince > 2)
        if (f.chuan.gesture.flinch && mode !== 'hit' && mode !== 'clash') assert.fail('落空不能挡脸')
        for (const q of f.duel.throws) if (q.outcome) results.add(q.outcome)
      }
      assert.ok(ownSince > 0 && first > 0)
      const when = (k) => events.filter((e) => e.cue === k).map((e) => e.t)
      assert.ok(first - ownSince > 1.44)
      assert.ok(Math.abs(when('powder_hit')[0] - when('powder_sweep')[0] - 0.35) < 0.012)
      assert.ok(Math.abs(when('hat_land')[1] - when('powder_hit')[0] - 0.43) < 0.012)
      assert.equal(f.hat, mode === 'hit' ? -1 : 1)
      assert.equal(when('hat_land').length, mode === 'hit' ? 3 : 2)
      assert.equal(when('powder_hit').length, mode === 'jump' || mode === 'turn' ? 1 : 2)
      assert.ok(results.has(mode === 'jump' || mode === 'turn' ? 'miss' : mode))
    }
})

test('隔树、不同高度和腾空时不能隔空抢帽', () => {
  const { field: f } = session()
  const { chuan: a, xiao: b } = f
  assert.equal(range(a, b, f.park), true)
  a.z = b.z = -26
  a.x = -1.25
  b.x = -4.75
  assert.equal(range(a, b, f.park), false)
  a.z = b.z = -32
  b.y = a.y + 3
  assert.equal(range(a, b, f.park), false)
  b.y = a.y
  b.liftOff()
  assert.equal(range(a, b, f.park), false)
})

test('冰湖抄近路能在钟楼截住小满，林道可跟滑到同一出口', () => {
  for (const hz of rates) {
    const times = []
    for (const line of [iceLine, pineLine]) {
      const { field: f } = session(hz)
      let split = 0,
        asked = false
      for (let i = 0; i < 15 * hz; i++) {
        const { chuan: a, xiao: b } = f
        const prank = !asked && f.canSpray && a.s > 218
        asked ||= prank
        f.tick(1 / hz, { steer: aim(a, line(a.s + 16)), tuck: true, prank, grab: false })
        if (a.s > 110 && a.s < 190) split = Math.max(split, distance(a, b))
        if (a.s >= -tower.z && times.length === (line === pineLine ? 1 : 0)) times.push(i / hz)
        if (a.s > 270) break
      }
      assert.ok(line === iceLine ? split > 18 : split < 14, [hz, split])
      assert.ok(asked, '到达汇合处前有一段真实抢帽机会')
      assert.equal(f.hat, 1, [hz, line.name])
    }
    const gain = times[1] - times[0]
    assert.ok(gain > 1.4 && gain < 2.5, [hz, gain])
  }
})

test('放手后连续绕回，小满转身追过来，不从画外切回固定位置', () => {
  const { field: f, tick } = session()
  tick(3)
  const first = f.xiao.s
  tick(1.8, { steer: 1 })
  assert.ok(f.xiao.s > first && f.chuan.s < f.xiao.s)
  tick(4)
  assert.ok(distance(f.chuan, f.xiao) < 8)
})

test('擦枝先颤后落。慢滑压中阿川，快速通过打空，近处掉头不会重新积雪', () => {
  for (const hz of rates)
    for (const fast of [false, true]) {
      const { field: f, tick, events } = session(hz)
      const tree = f.marks.find((m) => m.z === -59 && !m.snowman)
      const pass = { tuck: fast }
      tick(fast ? 2.6 : 5.8, pass)
      assert.ok(tree.hit < 0)
      while (f.run.time < 7 && tree.hit < 0) tick(1 / hz, pass)
      const at = tree.hit
      assert.ok(at > 0 && !tree.bare)
      tick(0.3, pass)
      assert.ok(tree.bare && f.chuan.buriedAt < 0)
      tick(0.7, pass)
      assert.equal(f.chuan.buriedAt > 0, !fast)
      assert.ok(f.xiao.buriedAt < 0)
      assert.deepEqual(
        events.filter((e) => e.cue.startsWith('branch_')).map((e) => e.cue),
        [fast ? 'branch_land' : 'branch_hit']
      )
      tick(3.55, { steer: -1 })
      assert.ok(tree.bare && tree.hit === at)
    }
})

test('同侧重复夺帽后小满转去挑枝，玩家反绕可避，雪留在真实的树下', () => {
  const { field: f } = session()
  let tap = 0,
    ambush = 0,
    shake = 0
  for (let k = 0; k < 25 * 60; k++) {
    f.tick(1 / 60, { steer: 0, tuck: false, prank: f.canSpray && f.hat < 0, grab: false })
    if (f.friend.intent === 'ambush') {
      ambush++
      tap = Math.max(tap, Math.abs(f.xiao.tap))
    }
    if (f.park.branches.some((b) => b.tree.hit > 20)) shake++
  }
  assert.ok(f.friend.defending)
  assert.ok(ambush > 90 && tap > 0.75 && shake > 0, [ambush, tap, shake])
  assert.ok(f.chuan.buriedAt < 20 && f.xiao.buriedAt < 20)
})

test('从左右两侧掉头各拒绝两次，至少三十秒内不再邀请，主动扬雪仍能接招', () => {
  for (const dir of [-1, 1]) {
    const { field: f } = session()
    let turnUntil = -1,
      times = 0,
      quiet = 0,
      asked = false
    let end = -10
    for (let i = 0; i < 60 * 56; i++) {
      const t = i / 60
      if (f.friend.offering && t > turnUntil + 1) {
        assert.ok(t - end >= 12 - 1 / 60)
        times++
        end = t
        turnUntil = t + 3.8
      }
      if (!quiet && f.friend.intent === 'quiet') quiet = t
      const steer = t <= turnUntil ? dir : Math.max(-1, Math.min(1, angleDelta(0, f.chuan.heading) * 1.9))
      const prank = quiet > 0 && t - quiet >= 30.02 && f.canSpray
      f.tick(1 / 60, { steer, tuck: false, grab: false, prank })
      if (prank) {
        asked = true
        assert.ok(f.duel.busy)
        break
      }
      if (quiet) assert.ok(!f.friend.offering && !f.duel.warning)
    }
    assert.ok(asked && times === 2, [dir, quiet, times])
  }
})

test('低速滑近空头雪人可以还帽，两人离开前不重取，松得太晚不自动归还', () => {
  for (const early of [true, false]) {
    const { field: f, tick, events } = session()
    const { chuan: a, xiao: b, duel } = f
    f.friend.release(0)
    a.x = 10.5
    a.z = -238
    a.pose.speed = 8.2
    b.x = 13
    b.z = -240
    b.pose.speed = 8.2
    duel.owner = a
    tick(1.36)
    tick(0.14, { tuck: !early })
    tick(0.51)
    assert.ok(!duel.hatFlight)
    if (early) {
      assert.equal(duel.owner, f.park.snowmen[1])
      assert.equal(events.filter((e) => e.cue === 'hat_lift').length, 1)
      assert.ok(!f.duel.warning)
    } else assert.equal(f.hat, 1)
  }
})

test('橙衣滑过低枝先被埋，蓝衣从外侧绕开不会同时挡脸', () => {
  const { field: f, tick } = session()
  f.friend.release(0)
  const branch = f.park.branches.find((p) => p.z === -59)
  const { chuan: a, xiao: b } = f
  a.x = 6
  a.z = -52.8
  b.x = branch.x
  b.z = -54.46
  a.pose.speed = b.pose.speed = 8.2
  tick(0.27)
  assert.ok(branch.tree.bare && b.buriedAt < 0)
  tick(0.46)
  assert.ok(b.buriedAt > 0 && a.buriedAt < 0)
})

test('小满从后面看完阿川的转体，另找安全的一跳模仿，不同步改坐标', () => {
  const { field: f } = session()
  let chuan = 0,
    xiao = 0,
    landed = false
  for (let i = 0; i < 8 * 60; i++) {
    const t = i / 60
    f.tick(1 / 60, { tuck: i < 24, released: i === 24, steer: t > 0.54 && t < 1.6 ? 1 : 0, grab: false })
    if (!chuan && Math.abs(f.chuan.pose.spin) > 5.9) chuan = t
    if (!xiao && Math.abs(f.xiao.pose.spin) > 5.9) xiao = t
    if (xiao && f.xiao.pose.landing > 0) landed = true
  }
  assert.ok(chuan > 0 && xiao - chuan > 1 && landed, [chuan, xiao])
})

test('连续两次扑空后至少给够 1.5 秒真实机会，不按键永远不会白拿帽子', () => {
  const { field: f, events } = session(30)
  let attempts = 0,
    last = -3,
    misses = 0,
    ask = 0
  const seen = new Set()
  for (let i = 0; i < 30 * 19; i++) {
    const t = i / 30
    const prank = t > 9 && attempts < 2 && f.canSpray
    if (prank) {
      attempts++
      last = t
    }
    f.tick(1 / 30, { steer: t - last < 1.2 ? -1 : 0, tuck: false, prank, grab: false })
    for (const q of f.duel.throws) {
      if (q.outcome === 'miss' && !seen.has(q)) {
        seen.add(q)
        misses++
      }
    }
    if (misses === 2 && f.canSpray) ask += 1 / 30
  }
  assert.ok(misses === 2 && ask >= 1.5, [misses, ask])
  assert.equal(f.hat, -1)
  assert.equal(events.filter((e) => e.cue === 'powder_hit').length, 0)
  assert.equal(events.filter((e) => e.cue === 'hat_land').length, 1)
})

test('已经离板的反击锁住落点。下一拍突然变向不会让雪扇跟着改道', () => {
  for (const turn of [-1, 1]) {
    const { field: f, tick } = session()
    tick(3.2)
    tick(0.1, { prank: true })
    for (let i = 0; i < 4 * 60 && !f.duel.warning; i++) tick(1 / 60)
    const reply = f.duel.throws.find((q) => q.from === f.xiao)
    assert.ok(reply && !reply.started)
    for (let i = 0; i < 90 && !reply.started; i++) tick(1 / 60)
    assert.ok(reply.started)
    const aim = { ...reply.goal }
    tick(0.45, { steer: turn })
    assert.deepEqual(reply.goal, aim)
  }
})

test('对撞回弹的两个人各自保持出手时的方向，挡脸时钟连续', () => {
  const { field: f, tick } = session(120)
  tick(3.2)
  tick(0.1, { prank: true })
  while (f.run.time < 7 && !f.duel.warning) tick(1 / 120)
  assert.ok(f.duel.warning)
  tick(0.89)
  tick(1 / 120, { prank: true })
  const tracks = [[], []]
  for (let i = 0; i < 150; i++) {
    tick(1 / 120)
    for (const [index, c] of [f.chuan, f.xiao].entries()) {
      if (c.gesture.flinch > 0) tracks[index].push({ sign: c.gesture.fanSide, since: c.gesture.since })
    }
  }
  for (const rows of tracks) {
    assert.ok(rows.length > 64)
    assert.equal(new Set(rows.map((s) => s.sign)).size, 1)
    for (let j = 1; j < rows.length; j++)
      assert.ok(Math.abs(rows[j].since - rows[j - 1].since - 1 / 120) < 1e-6)
  }
  assert.equal(tracks[0][0].sign, -tracks[1][0].sign)
})

test('冰面早出弯能先到，漂向远端湖岸再回切时，小满会先过钟楼', () => {
  for (const hz of rates) {
    for (const wide of [true, false]) {
      const { field: f } = session(hz)
      let chuan = 0,
        pal = 0,
        lead = 0
      for (let i = 0; i < 17 * hz; i++) {
        const a = f.chuan,
          b = f.xiao,
          s = a.s + 16
        const x = wide ? (s < 75 ? 0 : s < 159 ? -11 : s < 199 ? -43 : -2) : iceLine(s)
        f.tick(1 / hz, { steer: aim(a, x), tuck: true, grab: false })
        if (a.s > 130 && a.s < 160) lead = Math.max(lead, a.s - b.s)
        if (!chuan && a.s >= 248) chuan = f.run.time
        if (!pal && b.s >= 248) pal = f.run.time
        if (chuan && pal) break
      }
      assert.ok(lead > 0 && chuan && pal, [hz, wide, lead, chuan, pal])
      assert.ok(wide ? pal < chuan : chuan < pal, [hz, wide, chuan, pal])
    }
  }
})

test('没有礼帽也能并肩扬雪。命中只引出一次还手，清静后不再连发', () => {
  const { field: f, events, tick } = session(60)
  const { chuan: a, xiao: b } = f
  a.z = -35
  b.z = -36
  a.pose.speed = b.pose.speed = 8.2
  f.friend.release(0)
  tick(1.6)
  assert.ok(f.canSpray && f.hat === 0)
  tick(11, { prank: true })
  assert.equal(events.filter((e) => e.cue === 'powder_sweep').length, 2)
  assert.equal(f.hat, 0)
  assert.ok(!f.duel.warning && !f.duel.busy)
})

test('同帧同距离挑帽只给阿川，空中只有一顶，落头后雪人保持空头', () => {
  const { field: f } = session(120)
  const { chuan: a, xiao: b, duel: d } = f
  const m = f.park.snowmen[0]
  a.x = m.x - 1.6
  b.x = m.x + 1.6
  a.z = b.z = m.z
  f.run.time = 2
  d.tick(f.run.time, false, true, false)
  assert.equal(d.hatFlight?.to, a)
  f.run.time += 0.42
  d.tick(f.run.time, false, true, false)
  assert.equal(d.owner, a)
  assert.equal(d.hatFlight, undefined)
  assert.equal(f.hat, 1)
})

test('礼帽刚戴稳后亮起的第一帧出手，保护结束之后才接触，命中确实换帽', () => {
  for (const hz of rates) {
    const { field: f, events } = session(hz)
    let asked = false
    for (let i = 0; i < 5 * hz; i++) {
      const prank = !asked && f.canSpray
      asked ||= prank
      f.tick(1 / hz, { steer: 0, tuck: false, grab: false, prank })
    }
    const when = (e) => events.find((a) => a.cue === e).t
    assert.ok(when('powder_hit') - when('hat_land') >= 0.6)
    assert.equal(f.hat, 1, hz + 'Hz')
  }
})

test('右手触控被取消不吞掉左手在同个物理步里已经按下的扬雪，暂停则清空两者', () => {
  for (const cancel of ['cancelTuck', 'resetControls']) {
    const { field: f, tick, events } = session(120)
    tick(3.23)
    assert.ok(f.canSpray)
    f.tick(1 / 144, { tuck: true, prank: true, steer: 0, grab: false })
    f[cancel]()
    tick(0.69)
    assert.equal(events.filter((e) => e.cue === 'powder_sweep').length, cancel === 'cancelTuck' ? 1 : 0)
    assert.equal(f.chuan.airborne, false)
  }
})

test('钟楼分路尚未上台时，近处无帽扬雪能引出小满的回击', () => {
  for (const s of [266, 272]) {
    const { field: f, events } = session()
    f.friend.release(0)
    f.chuan.x = 7.4
    f.chuan.z = -210
    f.chuan.pose.speed = 8
    f.xiao.x = 4.6
    f.xiao.z = -211
    f.xiao.pose.speed = 8
    let asked = false
    for (let i = 0; i < 14 * 60; i++) {
      const prank = !asked && f.chuan.s >= s && f.canSpray
      asked ||= prank
      f.tick(1 / 60, { prank, steer: 0, grab: false, tuck: false })
    }
    assert.equal(events.filter((e) => e.cue === 'powder_sweep').length, 2)
    assert.equal(f.hat, 0)
  }
})

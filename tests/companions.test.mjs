import test from 'node:test'
import assert from 'node:assert/strict'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { distance, floorY, angleDelta } from '../src/snowPark.ts'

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
  for (const [cut, side] of [
    [29, 1],
    [54, -1]
  ]) {
    const { f, a, go, aim } = play(60)
    let ready = 0
    for (let i = 0; i < 650 && !f.tow.lastFlight; i++) {
      const x = a.s < cut ? 1.54 : a.s < 87 ? -19 : -24
      const steer = f.tow.active ? (f.tow.joined ? f.tow.turn * 0.59 : 0) : aim(x, 13)
      if (f.tow.charged) ready++
      go(steer, ready <= 7)
    }
    assert.equal(f.tow.lastFlight, side)
  }
})

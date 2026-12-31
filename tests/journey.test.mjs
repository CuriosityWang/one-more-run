import test from 'node:test'
import { statSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chapterFor, chapterOpacity, meets } from '../src/timeline.ts'
import { gripFrames, gripShot } from '../src/grip.ts'
import { Run, inserts, runs } from '../src/race.ts'
import { RaceDialogue, retryLine } from '../src/dialogue.ts'
import { voices } from '../src/voices.ts'
import {
  bendSurface,
  cliffs,
  divider,
  grade,
  height,
  jumps,
  lowRoad,
  nightWater,
  halfWidth,
  kicker,
  timber,
  banks
} from '../src/course.ts'
import { funeral, funeralShot, departure, departureShot } from '../src/funeral.ts'
import { axleY, clearPlate, pinFlight, suspension } from '../src/hitch.ts'
import { procession } from '../src/procession.ts'
import { chapters, dialogueShots, story, timing, canAnswer, canRespond, shotAt } from '../src/story.ts'

const sprint = () => ({ steer: 0, tuck: true })
const idle = () => ({ steer: 0, tuck: false })

function play(index, input = sprint, observe = () => {}, rate = 90, retries = 0) {
  const r = new Run(index, retries)
  const events = []
  const dt = 1 / rate
  let tick = 0
  while (!r.done && tick < rate * 55) {
    r.tick(dt, input(r), (e) => events.push({ e, time: r.time, s: r.blue.s, gap: r.gap }))
    observe(r)
    tick++
  }
  assert.equal(r.done, true, '无法结束 ' + r.stage.name)
  const finish = r.time
  r.tick(dt, idle(), () => assert.fail('终止后发出事件'))
  assert.equal(r.time, finish)
  return { r, names: events.map((v) => v.e), events, seconds: tick / rate }
}

// Plain waypoints, with the same lateral steering range as a touch drag.
// None is a switch that enables a bonus or a story transition.
function route(r, delay = 0, high = false) {
  const s = r.blue.s - delay
  switch (r.index) {
    case 0:
      if (s < 247) return s < 21 ? -1.9 : s < 78 ? -4.06 : s < 134 ? 4.12 : s < 192 ? -4.12 : 4.26
      return s < 305 ? 1.82 : s < 362 ? -3.4 : s < 440 ? 3.6 : s < 501 ? 1.7 : s < 558 ? -4.15 : 4.12
    case 1:
      if (s < 225) return s < 29 ? -1.34 : s < 108 ? 3.79 : s < 149 ? 1.26 : -3.59
      if (s < 272) return high ? 1.95 : -1.93
      if (s < 315) return high ? 6 : -6
      if (s < 450) return high ? 8 : lowRoad(s)
      if (s < 696) return s < 510 ? 1.8 : s < 628 ? -3.3 : 3.2
      return s < 750 ? -2.8 : s < 856 ? 1.7 : s < 977 ? -4 : 3.56
    case 2:
      if (s < 350) return s < 19 ? 0.76 : s < 116 ? 2.2 : s < 237 ? -2.33 : 2.4
      return s < 427 ? -1.85 : s < 479 ? 2.25 : s < 513 ? -1.65 : 0
    case 3:
      return s < 47 ? -2.88 : s < 89 ? 3.14 : -0.48
    case 4:
      // The two neighbouring metre samples exist only once Xiaoman has
      // passed them. When in front, carve on the terrain rather than his wake.
      if (r.gap >= 1) return r.wake.at(r.blue.s)
      if (s < 331) return s < 170 ? 1.5 : s < 267 ? -2.6 : 3.5
      if (s < 570) return s < 420 ? -1.1 : 3.1
      return s < 648 ? -1.2 : s < 695 ? 3.8 : 1.8
  }
}
const follow = (r) => ({ ...sprint(), target: route(r) })
const keys = (r) => {
  const distance = route(r) - r.blue.x
  return { steer: Math.abs(distance) > 0.55 ? Math.sign(distance) : 0, tuck: true }
}
const count = (events, name) => events.filter((e) => e === name).length

for (const i of [0, 1, 2]) {
  test(runs[i].name + ' 只按住俯身或拖到固定位置不能直接获胜', () => {
    const positions = Array.from({ length: 31 }, (_, n) => n * 0.5 - 7.5)
    for (const drive of [idle, sprint, ...positions.map((target) => () => ({ ...sprint(), target }))]) {
      const { r, names } = play(i, drive)
      assert.ok(r.retry)
      assert.equal(names.at(-1), 'retry_taunt')
      assert.ok(!names.includes('line'))
    }
    assert.equal(timing.retry, 1.2)
    const restart = new Run(i)
    assert.equal(restart.time + restart.blue.s + restart.orange.s, 0)
  })
  test(runs[i].name + ' 键盘和拖动能主动超车，晚半拍转弯也有机会追回', () => {
    for (const rate of [60, 90, 144]) {
      const targetSeconds = [26, 37, 25][i]
      for (const drive of [keys, follow, (r) => ({ ...sprint(), target: route(r, 8) })]) {
        const { r, names, seconds } = play(i, drive, undefined, rate)
        assert.equal(names.at(-1), 'line')
        assert.ok(count(names, 'pass') >= 1)
        assert.ok(r.delta > 0 && Math.abs(seconds - targetSeconds) < 1.1)
        assert.ok(r.blue.finishTime < r.orange.finishTime)
      }
    }
  })
}

test('前三关只给几次定时方向键输入，整套动作晚 200 毫秒也能赢', () => {
  // Seconds since the start, release time, direction. No state or opponent feedback.
  const turns = [
    [
      [1.9, 2.2, -1],
      [4, 4.85, 1],
      [6.3, 7.15, -1],
      [8.1, 8.95, 1],
      [12.9, 13.65, -1],
      [14.45, 15.15, 1],
      [20.25, 21.1, -1],
      [21.85, 22.7, 1]
    ],
    [
      [2, 2.55, 1],
      [6.2, 7.05, -1],
      [10.55, 10.95, -1],
      [15.85, 16.55, 1],
      [18.95, 19.3, -1],
      [23.35, 24.05, 1],
      [26, 26.6, -1],
      [26.9, 27.4, 1],
      [31.15, 31.75, -1],
      [32.9, 34.3, 1]
    ],
    [
      [1.4, 1.8, 1],
      [5.2, 5.7, -1],
      [9.7, 10.2, 1],
      [13.9, 14.35, -1],
      [16.7, 17.15, 1],
      [18.8, 19.25, -1],
      [19.65, 19.85, 1]
    ]
  ]
  for (const [i, profile] of turns.entries()) {
    for (const delay of [0, 0.2]) {
      const { r, names } = play(
        i,
        ({ time }) => {
          const t = time - delay
          const key = profile.find(([from, to]) => t >= from && t < to)
          return { steer: key?.[2] ?? 0, tuck: true }
        },
        undefined,
        60
      )
      assert.ok(!r.retry && r.delta > 0, r.stage.name)
      assert.equal(names.at(-1), 'line')
    }
  }
})

test('白桦坡四组反向弯中冰雪相反，贴身超车时有飞雪', () => {
  assert.ok(bendSurface(50, -4).ice > 0.92)
  assert.ok(bendSurface(50, 4).powder > 0.92)
  assert.ok(bendSurface(108, 4).ice > 0.92)
  let distance
  const { names, events } = play(0, follow, (r) => {
    if (r.splash === 1) distance = Math.abs(r.blue.x - r.orange.x)
  })
  assert.equal(count(names, 'ice'), 8)
  assert.ok(events.find((e) => e.e === 'pass').s > 100)
  assert.ok(distance < 4)
})

test('少年、青年、大师与重回少年都先回头、沉肩、压刃再扬雪，笑声只接一次', () => {
  for (const [stage, from, to] of [
    [0, 161, 190],
    [1, 110, 185],
    [2, 465, 510],
    [4, 549, 600]
  ]) {
    const beat = {}
    let fanTime = 0
    const { names, events, r } = play(stage, follow, (run) => {
      for (const action of ['look', 'dip', 'cut', 'fan', 'flinch'])
        if (run.prank[action]) beat[action] ??= run.time
      if (run.prank.fan) {
        assert.ok(!run.orange.airDuration && !run.blue.airDuration)
        fanTime += 1 / 90
      }
    })
    assert.deepEqual(Object.keys(beat), ['look', 'dip', 'cut', 'fan', 'flinch'])
    const windup = beat.fan - beat.look
    if (stage === 0) assert.ok(Math.abs(windup - 1) < 0.02)
    else assert.ok(windup >= 0.44 && windup <= 0.61)
    assert.ok(Math.abs(fanTime - (stage < 2 ? 0.5 : 0.31)) < 0.02)
    assert.equal(r.prank.result, 'hit')
    assert.equal(count(names, 'spray'), 1)
    assert.equal(count(names, 'chuckle'), 1)
    const spray = events.find((e) => e.e === 'spray')
    assert.equal(count(names, 'snow_edge'), stage < 2 ? 1 : 0)
    if (stage < 2) {
      const edge = events.find((e) => e.e === 'snow_edge')
      assert.ok(Math.abs(edge.time - beat.cut) <= 1 / 90 + 1e-8)
      assert.ok(Math.abs(spray.time - edge.time - 0.2) <= 1 / 90 + 1e-8)
    }
    assert.ok(Math.abs(spray.gap) <= 5 && spray.s > from && spray.s < to)
    assert.ok(events.find((e) => e.e === 'chuckle').time > beat.fan + fanTime)
  }
})

test('白桦坡首跳落地后，侧前方预谋、压刃、扫雪、挡脸、回笑和撑杖不被对白或下一跳截断', () => {
  for (const rate of [30, 60, 90, 120, 144]) {
    for (const drive of [keys, follow, freestyle, sprint]) {
      const dialogue = new RaceDialogue()
      const beat = {}
      let strong = 0
      const { events, r } = play(
        0,
        drive,
        (run) => {
          const line = dialogue.current(run)
          const p = run.prank
          if (!p.active) return
          assert.equal(line, undefined)
          assert.ok(!run.blue.airDuration && !run.orange.airDuration)
          beat.start ??= run.time
          beat.end = run.time
          for (const action of ['dip', 'fan', 'flinch', 'laugh', 'push'])
            if (p[action]) beat[action] ??= run.time
          if (p.fan > 0.8) {
            strong++
            assert.ok(run.gap > 0 && run.gap < 4)
            assert.ok(Math.abs(run.blue.x - run.orange.x) > 2.4)
            assert.ok(p.shot > 0.95)
          }
          if (p.since > 0.56 && p.since < 0.91) assert.ok(p.flinch > 0.99)
        },
        rate
      )
      assert.equal(r.prank.result, 'hit')
      assert.ok(beat.start > events.find((e) => e.e === 'land').time && beat.start > 4.9)
      assert.ok(beat.end < events.filter((e) => e.e === 'launch')[1].time)
      assert.ok(Math.abs(beat.dip - beat.start - 0.6) <= 1 / rate + 1e-8)
      assert.ok(Math.abs(beat.fan - beat.dip - 0.4) <= 1 / rate + 1e-8)
      assert.ok(beat.flinch > beat.fan + 0.29 && beat.laugh > beat.flinch && beat.push > beat.laugh)
      assert.ok(Math.abs(beat.end - beat.start - 2.8) <= 1 / rate + 1e-8)
      assert.ok(strong >= Math.floor(0.35 * rate))
    }
  }
})

test('错过首弯蓝冰仍能遇到恶作剧，掉队只留脚边雪，末弯重滑不重演', () => {
  const late = play(0, (r) => ({ ...sprint(), target: r.blue.s < 60 ? 0 : route(r) }))
  const spray = late.events.find((e) => e.e === 'spray')
  assert.ok(spray.time > late.events.find((e) => e.e === 'land').time && spray.s < jumps(0)[1].s)
  assert.equal(late.r.prank.result, 'hit')
  for (const stage of [0, 1, 2]) {
    const far = play(stage, idle, (r) => assert.equal(r.prank.flinch, 0))
    assert.equal(far.r.prank.result, 'far')
    assert.ok(!far.names.includes('snow_edge') && !far.names.includes('chuckle'))
    for (const retry of [1, 2]) {
      const { names } = play(
        stage,
        follow,
        (r) => {
          assert.equal(r.prank.look + r.waitLook + r.wave + r.rejoin, 0)
        },
        90,
        retry
      )
      assert.ok(!names.includes('snow_edge') && !names.includes('spray') && !names.includes('chuckle'))
    }
    assert.equal(count(play(stage, follow).names, 'spray'), 1)
  }
})

test('落日岭用原有方向键或拖动即可躲开和回敬，预告方向锁定，雪扇不影响操控', () => {
  for (const rate of [30, 60, 90, 120, 144]) {
    for (const steer of [keys, follow]) {
      for (const [expected, start, turn] of [
        ['hit', 0, 0],
        ['dodge', 138, 1],
        ['counter', 141, -1]
      ]) {
        const drive = (r) => {
          if (!turn || r.blue.s < start || r.blue.s >= 151) return steer(r)
          return steer === keys ? { steer: turn, tuck: true } : { ...sprint(), target: turn * 7 }
        }
        const dialogue = new RaceDialogue()
        let surprise = 0,
          laugh = 0,
          retort = 0
        let side,
          duck = 0,
          approach,
          crossed = false
        const { names, events, r } = play(
          1,
          drive,
          (r) => {
            if (r.prank.look) {
              side ??= Math.sign(r.blue.x - r.orange.x)
              approach ??= r.gap
              assert.equal(r.prank.side, side)
            }
            if (r.prank.fan && !crossed) {
              crossed = true
              assert.equal(r.prank.fanSide, expected === 'counter' ? -side : side)
              assert.equal(r.impact, 0)
              if (expected === 'counter') {
                assert.ok(approach > 0 && r.gap < 0)
                assert.ok(Math.abs(r.blue.x - r.orange.x) <= 3 && r.blue.lean * side < 0)
              }
            }
            if (r.prank.fan && expected === 'counter') assert.ok(Math.abs(r.blue.x - r.orange.x) > 1.7)
            duck = Math.max(duck, r.prank.flinch)
            surprise = Math.max(surprise, r.prank.surprise)
            laugh = Math.max(laugh, r.prank.laugh)
            const line = dialogue.current(r)
            if (line?.text === '想得美！') {
              assert.equal(expected, 'counter')
              assert.ok(line.blue && r.prank.result === 'counter' && r.prank.since >= 0.48)
              retort += 1 / rate
            }
          },
          rate
        )
        assert.ok(crossed && !r.retry)
        assert.equal(r.prank.result, expected)
        assert.equal(count(names, 'snow_edge'), 1)
        const cut = events.find((event) => event.e === 'snow_edge')
        const fan = events.find((event) => event.e === 'spray')
        assert.ok(Math.abs(fan.time - cut.time - 0.2) <= 1 / rate + 1e-8)
        assert.equal(count(names, 'spray'), 1)
        assert.equal(duck > 0, expected !== 'dodge')
        assert.equal(surprise === 1, expected === 'dodge')
        assert.equal(laugh === 1, expected !== 'dodge')
        assert.equal(count(names, 'chuckle'), expected === 'dodge' ? 0 : 1)
        assert.equal(retort > 1, expected === 'counter')
        // Replaying the same inputs without the performance must give identical physics.
        const baseline = new Run(1)
        baseline.prank.tick = () => {}
        while (!baseline.done && baseline.time < 50) baseline.tick(1 / rate, drive(baseline), () => {})
        assert.equal(r.blue.x, baseline.blue.x)
        assert.equal(r.blue.finishTime, baseline.blue.finishTime)
        assert.equal(r.orange.finishTime, baseline.orange.finishTime)
      }
    }
  }
})

test('落日岭能绕开横切，林间近道的七个跳坡起落各一次', () => {
  assert.ok(kicker(84, 4, 1) > 2 && kicker(84, -4, 1) === 0)
  assert.ok(kicker(207, -4, 1) > 2 && kicker(207, 4, 1) === 0)
  let peak = 0,
    blocked = 0
  const { names } = play(1, follow, (r) => {
    peak = Math.max(peak, r.blue.lift)
    blocked += r.blocked
    assert.ok(r.blue.lift >= 0)
  })
  let direct = 0
  play(1, sprint, (r) => {
    direct += r.blocked
  })
  assert.ok(peak > 3 && direct > blocked)
  assert.deepEqual(
    names.filter((n) => n === 'launch' || n === 'land'),
    Array(7).fill(['launch', 'land']).flat()
  )
})

test('暮松镇绕过三个侧枝，借尾流从中央水面超车', () => {
  assert.equal(timber.length, 3)
  assert.ok(halfWidth(116, 2) < halfWidth(553, 2))
  let reserve = 0,
    passX
  const { names, events } = play(2, follow, (r) => {
    reserve = Math.max(reserve, r.momentum)
    if (r.splash === 1) passX = r.blue.x
  })
  assert.ok(reserve > 0.44)
  assert.ok(names.includes('draft') && !names.includes('brush'))
  const passes = events.filter((e) => e.e === 'pass')
  assert.ok(passes.length >= 2 && passes[0].s < 465)
  assert.ok(Math.abs(passX) < 2 && passes.at(-1).s > 527)
  assert.equal(count(play(2, () => ({ ...sprint(), target: 0 })).names, 'brush'), 3)
})

test('暮松镇只在路中央留一小段浅水，出水后恢复雪面', () => {
  assert.equal(nightWater(528, 0), 0)
  assert.equal(nightWater(544, 0), 1)
  assert.equal(nightWater(560, 0), 0)
  for (let s = 0; s < runs[2].length; s++) {
    assert.equal(nightWater(s, -2.3), 0)
    assert.equal(nightWater(s, 2.3), 0)
    assert.equal(nightWater(s, 1.7), nightWater(s, -1.7))
  }
  const { events } = play(2, (r) => ({ ...sprint(), target: r.blue.s < 486 ? route(r) : 0 }))
  const crossings = events.filter((e) => e.e === 'ice')
  assert.equal(crossings.length, 1)
  assert.ok(crossings[0].s > 528 && crossings[0].s < 560)
})

test('暮松镇从中央穿水可以提速，跟滑后沿左右雪地也能冲线', () => {
  for (const rate of [30, 60, 90, 120, 144]) {
    const finishOn = (lane) =>
      play(
        2,
        (r) => ({
          ...sprint(),
          target: r.blue.s < 486 ? route(r) : lane
        }),
        undefined,
        rate
      )
    const water = finishOn(0)
    assert.ok(water.r.delta > 0 && water.names.includes('ice'))
    for (const lane of [-3, 3]) {
      const snow = finishOn(lane)
      assert.ok(snow.r.delta > 0 && !snow.names.includes('ice'))
      assert.ok(water.r.blue.finishTime < snow.r.blue.finishTime)
    }
    const trail = play(2, (r) => ({ ...sprint(), target: r.wake.at(r.blue.s) }), undefined, rate)
    assert.ok(trail.r.delta > 0)
  }
})

test('少年赛两人一起试跳，连跳后双双越溪，出溪后再抢一组弯', () => {
  let together = 0
  const { events } = play(0, follow, (r) => {
    if (r.blue.launchS === 465 && r.blue.lift > 0.25 && r.orange.lift > 0.25) together++
  })
  assert.ok(together > 35)
  const takeoffs = events.filter((e) => e.e === 'launch')
  assert.equal(takeoffs.length, 4)
  assert.ok(takeoffs[0].time > 4.6 && takeoffs[0].time < 5.7)
  assert.ok(events.filter((e) => e.e === 'land').at(-1).s < 512)
})

test('少年雪丘与青年木屋连跳，第一跳压稳着陆会把冲力带上第二个台沿', () => {
  for (const [index, first, next] of [
    [0, 232, 285],
    [1, 616, 682]
  ]) {
    function takeoff(tuckOnLanding) {
      const r = new Run(index)
      let result
      while (r.blue.s < next + 2) {
        const landed =
          r.blue.launchS === first && r.blue.airDuration && r.blue.airTime > r.blue.airDuration - 0.21
        r.tick(1 / 90, { ...follow(r), tuck: tuckOnLanding || !landed }, (e) => {
          if (e === 'launch' && r.blue.launchS === next) {
            result = [r.blue.linked, r.blue.speed, r.blue.airDuration]
          }
        })
      }
      return result
    }
    const carried = takeoff(true),
      unweighted = takeoff(false)
    assert.ok(carried[0] && !unweighted[0])
    assert.ok(carried[1] > unweighted[1] && carried[2] > unweighted[2])
  }
})

test('落日岭越桥、双屋、铁桥和终点台依次起跳，左右两路都能自动过峡谷', () => {
  for (const high of [false, true]) {
    const { events } = play(1, (r) => ({ ...sprint(), target: route(r, 0, high) }))
    const lips = events.filter((e) => e.e === 'launch').map((e) => Math.floor(e.s))
    assert.deepEqual(
      lips,
      high ? [84, 207, 373, 456, 616, 682, 790, 962] : [84, 207, 456, 616, 682, 790, 962]
    )
    assert.ok(events.at(-1).time - events.filter((e) => e.e === 'launch').at(-1).time > 2)
  }
})

test('长飞跃的短暂慢镜只出现在空中，落地恢复原速，云海留给双人特写', () => {
  for (const i of [0, 1, 2, 4]) {
    const holds = new Map()
    const r = new Run(i)
    let wall = 0
    while (!r.done && wall < 50) {
      const amount = r.flightHold
      if (amount > 0) {
        assert.ok(r.blue.lift > 2 && !r.cutin)
        const s = r.blue.launchS
        holds.set(s, (holds.get(s) ?? 0) + 1 / 120)
      }
      r.tick((1 - 0.4 * amount) / 120, follow(r), () => {})
      wall += 1 / 120
    }
    assert.ok(r.done)
    assert.deepEqual([...holds.keys()], [[465], [456, 790], [], [], [610]][i])
    for (const duration of holds.values()) assert.ok(duration >= 0.3 && duration <= 0.5)
    assert.equal(r.flightHold, 0)
  }
})

test('暮松镇只跳一次，小满落地才踉跄，嘴硬的回话随动作出现且不打断操控', () => {
  let landed = 0,
    stumble = 0,
    line = 0,
    end = 0
  const { names, r } = play(2, follow, (r) => {
    if (r.orange.landing === 1) landed = r.time
    if (r.stumble > 0 && !stumble) stumble = r.time
    if (r.teasing && !line) line = r.time
    if (r.teasing) end = r.time
  })
  assert.equal(count(names, 'launch'), 1)
  assert.ok(landed && landed < stumble && stumble < line)
  assert.ok(end - line > 2 && end - line < 2.3 && r.delta > 0)
  assert.equal(r.stumble, 0)
  assert.ok(!r.teasing)
})

test('灯坡落地掉速、阿川超前回望、小满抬杖追回，浅水前收起动作', () => {
  for (const drive of [keys, follow, (r) => ({ ...sprint(), target: route(r, 8) })]) {
    const times = {}
    const { r } = play(2, drive, (r) => {
      if (r.orange.landing === 1) {
        times.land = r.time
        assert.ok(r.gap > 0 && !r.orange.stomp)
      }
      if (r.stumble && r.orange.speed < r.blue.speed) times.slip ??= r.time
      if (r.gap < -0.5) times.pass ??= r.time
      if (r.waitLook > 0.7) {
        assert.ok(r.gap < 0 && r.blue.tuck > 0.98)
        times.look ??= r.time
      }
      if (r.wave > 0.5) times.wave ??= r.time
      if (times.wave && r.gap > 0) times.retake ??= r.time
      if (r.prank.fan > 0) times.spray ??= r.time
      if (r.blue.s >= 528) {
        times.water ??= r.time
        assert.equal(r.waitLook + r.wave + r.prank.fan + r.prank.look, 0)
        if (r.gap < 0) times.win ??= r.time
      }
    })
    assert.deepEqual(Object.keys(times), [
      'land',
      'slip',
      'pass',
      'look',
      'wave',
      'retake',
      'spray',
      'water',
      'win'
    ])
    assert.ok(times.retake - times.pass > 1 && r.delta > 0)
  }
  play(2, idle, (r) => assert.equal(r.waitLook + r.wave, 0))
  const delayed = play(2, (r) => ({ ...follow(r), tuck: r.time < 12 || r.time > 15.7 }))
  assert.ok(delayed.r.delta > 0)
})

test('最后一场先穿暖灯，再越云桥，变回少年后重过小溪', () => {
  const echoes = []
  let side = 0
  const r = new Run(4)
  while (!r.done && r.time < 50) {
    r.tick(1 / 90, follow(r), (e) => {
      if (e === 'launch') {
        echoes.push([r.blue.launchS, r.winter])
      }
    })
    if (r.blue.launchS === 610 && r.blue.airDuration) {
      side ||= r.pairSide
      assert.ok((r.orange.x - r.blue.x) * side >= 0.79)
    }
  }
  assert.deepEqual(echoes, [
    [132, 74],
    [382, 24],
    [610, 11]
  ])
  assert.ok(r.done && r.delta < 0)
  assert.equal(cliffs[0][0].kind, cliffs[4][1].kind)
  assert.equal(cliffs[0][0].drop, cliffs[4][1].drop)
})

test('青年赛两条路都能赢，小满根据入弯前的路线选另一侧，分道中不能穿过树林', () => {
  for (const high of [false, true]) {
    let flank,
      mutual = false,
      onRidge = 0
    const { r, names } = play(
      1,
      (r) => ({ ...sprint(), target: route(r, 0, high) }),
      (r) => {
        if (!flank && r.rivalSide) flank = r.rivalSide
        if (r.rejoin > 0) {
          assert.ok(Math.min(r.orange.s, r.blue.s) > 450)
          mutual = true
        }
        if (r.blue.s > 328 && r.blue.s < 432) {
          assert.equal(r.rivalSide, flank)
          assert.ok(r.blue.x * (high ? 1 : -1) >= divider(r.blue.s) - 0.01)
          assert.ok(r.orange.x * flank >= divider(r.orange.s) - 0.01)
          onRidge++
        }
      }
    )
    assert.equal(r.rivalSide, high ? -1 : 1)
    assert.ok(mutual)
    assert.ok(onRidge > 300)
    assert.equal(count(names, 'launch'), high ? 8 : 7)
    assert.equal(names.at(-1), 'line')
    assert.ok(count(names, 'pass') >= 2)
  }
})

test('入林前临时跟进同一条近道，贴身让位时两人都留在雪堤外', () => {
  const switchLine = (r) => {
    const s = r.blue.s
    const x = s < 230 || s >= 396 ? route(r) : s < 271 ? 3.7 : s < 313 ? -0.45 : s < 368 ? -7.95 : -5.55
    return { ...sprint(), target: x }
  }
  let closest = Infinity
  const { r } = play(
    1,
    switchLine,
    (r) => {
      if (r.blue.s < 326 || r.blue.s > 415) return
      for (const racer of [r.blue, r.orange]) assert.ok(racer.x <= -divider(racer.s))
      closest = Math.min(closest, Math.hypot(r.gap, r.blue.x - r.orange.x))
    },
    60
  )
  assert.equal(r.playerSide, -1)
  assert.equal(r.rivalSide, -1)
  assert.ok(closest > 1 && closest < 2)
  assert.ok(!r.retry)
})

test('错过一片蓝冰、一个跳台或擦碰一根树枝，都能靠后程选线追回', () => {
  for (const [i, misses] of [
    [0, [50, 105, 162, 218, 328, 389, 532, 590]],
    [1, [84, 207]],
    [2, timber.map((b) => b.s)]
  ]) {
    for (const miss of misses) {
      const { names, r } = play(i, (r) => ({
        ...sprint(),
        target: Math.abs(r.blue.s - miss) < 26 ? 0 : route(r)
      }))
      assert.ok(!r.retry, `stage ${i}, miss at ${miss}`)
      assert.equal(names.at(-1), 'line')
      if (i === 1) assert.equal(count(names, 'launch'), 6)
      if (i === 2) assert.equal(count(names, 'brush'), 1)
    }
  }
})

test('暮松镇擦枝后 0.8 秒恢复，换线时仍能带着尾流冲出末弯', () => {
  let before = 0,
    hit = 0,
    previous = 0,
    recovered = 0,
    reserve = 0
  const { r } = play(
    2,
    (r) => ({ ...sprint(), target: Math.abs(r.blue.s - 202) < 24 ? 0 : route(r) }),
    (r) => {
      if (r.impact === 1) {
        hit = r.time
        assert.ok(r.blue.speed > 0.86 * previous)
        assert.ok(r.momentum > 0.78 * before && before > 0.2)
      }
      if (hit && !recovered && r.impact === 0) recovered = r.time - hit
      if (r.blue.s > 427 && !reserve) reserve = r.momentum
      previous = r.blue.speed
      before = r.momentum
    }
  )
  assert.ok(recovered >= 0.79 && recovered < 0.82)
  assert.ok(reserve > 0.4 && r.delta > 0)
})

test('小满先回头再俯身加速，落后时能看到他起身等人', () => {
  for (const i of [0, 1, 2]) {
    let seen = 0,
      sprinting = 0,
      called = false
    play(i, follow, (r) => {
      if (r.glance > 0.8 && !r.calling) seen = r.time
      if (!sprinting && r.charge > 0.3 && r.orange.tuck > 0.45) {
        assert.ok(seen && r.time > seen)
        sprinting = r.time
      }
    })
    play(i, idle, (r) => {
      if (r.calling && r.glance > 0.9 && r.orange.tuck < 0.39) called = true
    })
    assert.ok(sprinting && called)
  }
})

test('小满在红线前刹住，首次重滑从末弯并排出发，6 至 8 秒内可凭操作过关', () => {
  for (const i of [0, 1, 2]) {
    const { r: lost } = play(i, idle)
    for (let k = 0; k < 72; k++) lost.brake(1 / 60)
    assert.ok(lost.orange.s < lost.stage.length)
    const opening = new Run(i, 1)
    assert.ok(opening.playing && !opening.assisted && opening.blue.s > 0.6 * opening.stage.length)
    assert.ok(opening.gap > 0 && opening.gap < 4 && opening.blue.speed > 0)
    const { r, seconds } = play(i, follow, undefined, 90, 1)
    assert.ok(seconds > 6 && seconds < 8 && r.delta > 0)
  }
})

test('再失误才开启转向辅助，按住俯身能过关，完全松手仍然要自己应战', () => {
  for (const i of [0, 1, 2]) {
    assert.ok(play(i, sprint, undefined, 90, 1).r.retry)
    for (const rate of [30, 60, 144]) {
      const { r, seconds } = play(i, (r) => (r.time < 0.5 ? idle() : sprint()), undefined, rate, 2)
      assert.ok(r.assisted && r.delta > 0 && !r.retry)
      assert.ok(seconds > 6 && seconds < 8)
      assert.ok(play(i, idle, undefined, rate, 3).r.retry)
    }
  }
})

test('高速赛道都有连续陡降，溪谷和断崖的落差来自雪面高度', () => {
  for (const index of [0, 1, 2, 4]) {
    let dives = 0,
      samples = 0
    for (let s = 1; s < runs[index].length; s++) {
      const g = grade(s, index)
      if (g <= -0.36 && g >= -0.44) {
        if (++samples === 15) dives++
      } else samples = 0
    }
    assert.ok(dives >= 3)
    for (const lip of cliffs[index])
      assert.ok(Math.abs(height(lip.s, index) - height(lip.s + 4, index) - lip.drop) < 0.3)
  }
  assert.ok(height(186.5, 0) > height(193, 0))
  assert.equal(jumps(2).length, 1)
  assert.equal(cliffs[2].length, 0)
})

function freestyle(r) {
  const held = !jumps(r.index).some((lip) => r.blue.s >= lip.s - 3 && r.blue.s < lip.s + 6)
  return { ...follow(r), tuck: held }
}

test('少年跨溪、青年飞越木桥和终局双人跳的实际飞行时间，松键弹射能多留一拍', () => {
  for (const [index, n, min, max] of [
    [0, 0, 1.4, 1.6],
    [1, 0, 2, 2.4],
    [1, 1, 2.6, 3],
    [4, 0, 1.9, 2.2],
    [4, 1, 1.4, 1.6]
  ]) {
    for (const hz of [60, 90, 120, 144]) {
      const durations = []
      for (const drive of [follow, freestyle]) {
        let peak = 0,
          duet = 0,
          maxSpin = 0,
          styled = false
        const lip = cliffs[index][n]
        const { events } = play(
          index,
          drive,
          (r) => {
            if (r.cutin || r.blue.launchS !== lip.s || !r.blue.airDuration) return
            peak = Math.max(peak, r.blue.lift)
            if (r.orange.lift > 1.6 && r.blue.lift > 1.6) duet += 1 / hz
            if (r.blue.trick > 0.7) styled = true
            maxSpin = Math.max(maxSpin, Math.abs(r.blue.spin))
            if (r.blue.airTime > r.blue.airDuration - 0.25) {
              assert.equal(r.blue.spin, 0)
              assert.equal(r.blue.trick, 0)
            }
            if (index === 4) assert.ok(Math.abs(r.orange.x - r.blue.x) > 0.76)
          },
          hz
        )
        const launch = events.find((e) => e.e === 'launch' && e.s >= lip.s)
        const land = events.find((e) => e.e === 'land' && e.time > launch.time)
        const seconds = land.time - launch.time
        assert.ok(seconds >= min - 1 / hz && seconds <= max + 1 / hz, `${index} / ${hz} / ${seconds}`)
        assert.ok(peak > lip.drop && duet > 0.7)
        if (drive === freestyle) {
          assert.ok(events.some((e) => e.e === 'pop' && e.time === launch.time))
          assert.ok(styled)
          if (lip.kind !== 'creek') assert.ok(maxSpin > 6)
        }
        durations.push(seconds)
      }
      assert.ok(durations[1] > durations[0] + 0.06)
    }
  }
})

test('再次点俯身触发转体，落地有力，松开不摔，爆冲不污染基础速度', () => {
  for (const [held, style] of [
    [false, false],
    [true, false],
    [true, true]
  ]) {
    const r = new Run(1)
    r.blue.s = 433
    r.orange.s = 438
    r.blue.speed = r.orange.speed = r.stage.pace
    r.time = 16
    r.blue.tuck = 1
    let before = 0
    const events = []
    while (r.blue.s < 540 && !r.blue.landing) {
      const tap = style && r.blue.airTime > 0.34 && r.blue.airTime < 0.41
      before = r.blue.speed
      r.tick(1 / 120, { steer: 0, tuck: r.blue.s < 465 || (held && !tap) }, (e) => events.push(e))
    }
    assert.equal(r.blue.landing, 1)
    assert.equal(events.includes('trick'), style)
    assert.equal(events.includes('stomp'), held)
    assert.equal(r.blue.stomp, held ? 1.6 : 0)
    assert.ok(Math.abs(r.blue.speed / before - (held ? (style ? 1.4 : 1.32) : 1)) < 0.01)
    for (let n = 0; n < 193; n++) r.tick(1 / 120, sprint(), () => {})
    assert.equal(r.blue.stomp, 0)
  }
})

test('压刃蓄力必须持续，回正触发真实加速，按死在雪道边不会反复得利', () => {
  // Start outside and carve into the first patch of blue ice. The
  // opposite edge at this landmark is deep powder, not a launch line.
  const run = new Run(0)
  run.blue.x = 2.32
  let peak = 0,
    kicks = 0,
    speedGain = 0
  for (let n = 0; n < 570; n++) {
    const speed = run.blue.speed
    run.tick(1 / 120, { steer: n >= 279 && n < 361 ? -1 : 0, tuck: true }, (e) => {
      if (e === 'carve') kicks++
    })
    peak = Math.max(peak, run.carveLoad)
    if (run.carveBoost === 0.9) speedGain = run.blue.speed - speed
  }
  assert.equal(peak, 1)
  assert.equal(kicks, 1)
  assert.ok(speedGain > 2.4)
  assert.equal(run.carveBoost, 0)
})

test('贴柱、过桥与擦过树枝仅在高速安全间隙触发，冲击来自物体所在一侧', () => {
  for (const [index, s, x] of [
    [1, 147, -7.1],
    [1, 314, 3.8],
    [1, 349, -5.8],
    [2, 140, 3.1],
    [2, 82, 1.2]
  ]) {
    for (const [speed, expected] of [
      [21, false],
      [27, true]
    ]) {
      const r = new Run(index)
      r.time = 6
      r.blue.s = s - (s === 82 ? 1.1 : 0) - 0.08
      r.orange.s = s + 6
      r.blue.speed = speed
      r.orange.speed = 25
      r.blue.x = x
      const events = []
      r.tick(1 / 90, sprint(), (e) => events.push(e))
      assert.equal(events.includes('near'), expected)
      if (expected) {
        assert.equal(r.nearMiss, 0.85)
        assert.equal(r.nearSide, s === 314 || s === 82 ? -1 : s === 349 ? 1 : Math.sign(x))
        assert.ok(r.blue.speed > speed + 1.6)
      }
    }
  }
  const { events } = play(2, (r) => ({ ...sprint(), target: 0 }))
  for (const hit of events.filter((e) => e.e === 'brush'))
    assert.ok(!events.some((e) => e.e === 'near' && Math.abs(e.time - hit.time) < 0.09))
})

test('连续弹射、空中转体与极限尾流在四种刷新率都保住终局惜败', () => {
  for (const hz of [60, 90, 120, 144]) {
    for (const drive of [
      freestyle,
      (r) => ({ ...freestyle(r), target: undefined, steer: Math.sign(Math.cos(3 * r.time)) })
    ]) {
      const { r, names, seconds } = play(4, drive, undefined, hz)
      assert.ok(r.delta <= -0.1 && r.delta >= -0.35)
      assert.ok(seconds >= 32 && seconds <= 35)
      assert.equal(count(names, 'stomp'), 3)
      assert.equal(count(names, 'pop'), 3)
      assert.ok(count(names, 'trick') >= 2)
    }
  }
})

test('两次撞雪都会扬起碎屑，主动避让能更早抓住把手', () => {
  const fast = play(3, (r) => ({ ...follow(r), grab: true }))
  const slow = play(3, () => ({ ...sprint(), grab: true }))
  assert.equal(count(fast.names, 'shatter'), banks.length)
  assert.equal(count(fast.names, 'dodge'), 2)
  assert.equal(count(slow.names, 'brush'), 2)
  const contact = (p) => p.events.find((e) => e.e === 'grabbing').time
  assert.ok(contact(fast) + 1 < contact(slow))
})

for (const [branch, hold] of [
  ['release', 1.27],
  ['torn', Infinity]
]) {
  test('追雪橇 ' + branch + '，抓握锁定、树前分离、过白重逢', () => {
    const seen = new Set()
    let tension = 0,
      crossed = false,
      heldWide = 0
    const { r, events, names } = play(
      3,
      (r) => ({ ...follow(r), grab: r.grabTime < hold }),
      (r) => {
        seen.add(r.chasePhase)
        if (r.chasePhase === 'grabbing') {
          assert.ok(r.tension >= tension && r.tension <= 1)
          tension = r.tension
          assert.ok(r.gap < 3.2 && r.gap > 1.8)
        }
        if (r.chasePhase === 'released' && r.forkView === 1 && Math.abs(r.blue.s - r.obstacleTreeS) < 6) {
          heldWide += 1 / 90
          assert.ok(r.blue.x > 2.3 && r.orange.x < -2.3)
        }
        if (r.obstacleTreeS > 0 && Math.abs(r.blue.s - r.obstacleTreeS) < 0.2) {
          assert.ok(r.blue.x > 2.3 && r.orange.x < -2.3)
          crossed = true
        }
      }
    )
    assert.ok(crossed)
    assert.ok(heldWide > 0.57, '两侧分离后仍然同框')
    assert.deepEqual([...seen], ['approach', 'grab_ready', 'grabbing', 'released', 'white'])
    assert.deepEqual(names, [
      'start',
      'shatter',
      'dodge',
      'shatter',
      'dodge',
      'grab_ready',
      'grabbing',
      branch,
      'white',
      'memory'
    ])
    const grab = events.find((e) => e.e === 'grabbing')
    const release = events.find((e) => e.e === branch)
    assert.ok(events.find((e) => e.e === 'grab_ready').time >= 6 && grab.time < 8)
    assert.equal(grab.s + 135, r.obstacleTreeS)
    const remaining = r.obstacleTreeS - release.s
    const white = events.find((e) => e.e === 'white')
    assert.ok(white.s > r.obstacleTreeS + 3)
    assert.ok(Math.abs(events.at(-1).time - white.time - timing.white) < 0.012)
    if (branch === 'torn') assert.ok(remaining <= 9 && remaining > 8.6)
    else assert.ok(remaining > 40)
  })
}
test('极早松手、临树松手和撕脱都先拉开机位，再从树两侧过白', () => {
  for (const hz of [60, 90, 144]) {
    for (const hold of [0.03, 2.9, 5.72, Infinity]) {
      let atTree = false
      const { events } = play(
        3,
        (r) => ({ ...follow(r), grab: r.grabTime < hold }),
        (r) => {
          if (r.forkTime >= 0 && r.releaseTime > 0)
            assert.equal(r.shot, r.chasePhase === 'white' ? 'white' : 'fork')
          if (r.forkTime >= 0.1) assert.equal(r.loosen, 0)
          if (r.releaseTime > 0 && Math.abs(r.blue.s - r.obstacleTreeS) < 0.16) {
            atTree = true
            assert.equal(r.forkView, 1)
            assert.ok(r.orange.x < -3.6 && r.blue.x > 3.6)
          }
        },
        hz
      )
      assert.ok(atTree)
      assert.deepEqual(
        events.slice(-3).map(({ e }) => e),
        [Number.isFinite(hold) ? 'release' : 'torn', 'white', 'memory']
      )
      assert.ok(Math.abs(events.at(-1).time - events.at(-2).time - timing.white) < 1 / hz + 0.0001)
    }
  }
})

test('滑偏后能追近，未按住时留在把手旁，仍可伸手', () => {
  const late = play(3, (r) => ({ steer: -1, tuck: r.time >= 14, grab: r.time >= 14 }))
  assert.equal(late.names.at(-1), 'memory')
  assert.ok(late.events.find((e) => e.e === 'grabbing').time >= 14)
  assert.ok(late.names.includes('torn'))
})

test('等伸手时雪橇还在滑，迟抓也留足六秒拉扯', () => {
  for (const rate of [60, 90, 144]) {
    for (const delay of [0, 1, 6, 24]) {
      let ready,
        near = 0,
        earliest,
        lastS = 0
      const { events, r } = play(
        3,
        (run) => ({
          steer: 0,
          tuck: true,
          grab: run.chasePhase !== 'grab_ready' || run.time - ready >= delay
        }),
        (run) => {
          if (run.chasePhase === 'grab_ready') {
            ready ??= run.time
            assert.ok(run.orange.speed >= 10.99)
            assert.ok(run.orange.s > lastS)
            assert.ok(run.gap <= 3.2 && Math.abs(run.blue.x - run.orange.x) < 1.8)
            lastS = run.orange.s
          }
          if (run.chasePhase === 'grabbing') {
            if (run.grabTime >= 0.5) assert.ok(run.orange.speed >= 20.5 && run.orange.speed <= 21.51)
            if (run.grabTime < 1.9) assert.ok(run.tension < 0.2)
            if (run.treeVisibility >= 0.9) earliest ??= run.time
            if (run.tension > 0.9) near++
          }
        },
        rate
      )
      const end = events.find((e) => e.e === 'torn').time
      const held = end - events.find((e) => e.e === 'grabbing').time
      assert.ok(held >= 5.5 && held <= 6.01, '拉扯秒数 ' + held)
      assert.ok(end - earliest >= 3.5 && near > 0)
      assert.ok(r.done)
    }
  }
})

// Inspect the actual mesh passed to Three.js, including both sides of the camera cut.
function snowSnapshots() {
  let ridge
  const draw = procession({
    render(scene) {
      ridge = scene.getObjectByName('snow-ridge')
      ridge.updateWorldMatrix(true, false)
    }
  })
  return (time, aspect = 16 / 9, reduced = false) => {
    draw(time, aspect, reduced)
    assert.ok(ridge.visible && !ridge.material.transparent)
    const p = ridge.geometry.getAttribute('position')
    const heights = Float32Array.from({ length: p.count }, (_, i) => p.getY(i))
    return {
      transform: ridge.matrixWorld.toArray(),
      heights,
      volume: heights.reduce((sum, y) => sum + Math.max(0, y), 0),
      at(x) {
        const i = heights.findIndex((_, i) => Math.abs(p.getX(i) - x) < 0.001 && Math.abs(p.getZ(i)) < 0.001)
        return heights[i]
      }
    }
  }
}

test('履带只压出两条槽，挤到两侧的雪与中央余雪一直留在原地', () => {
  const sample = snowSnapshots()
  const initial = sample(funeral.tow)
  const passed = sample(funeral.wide)
  const settled = sample(funeral.crowd - 0.01)
  assert.deepEqual(settled.transform, initial.transform)
  for (const side of [-1, 1]) {
    assert.ok(passed.at(side) < initial.at(side) - 0.2)
    assert.ok(settled.at(side) <= passed.at(side))
    assert.ok(settled.at(side * 2) > initial.at(side * 2) + 0.08)
  }
  assert.equal(passed.at(0), initial.at(0))
  assert.ok(settled.at(0) > 0.16)
  assert.ok(settled.at(-0.5) < passed.at(-0.5)) // a runner followed the tractor
  assert.ok(settled.volume < initial.volume && settled.volume > 0.65 * initial.volume)
})

test('插销特写切回远景不重置雪堆，跳帧、竖屏和重播得到同样的车辙', () => {
  const sample = snowSnapshots()
  const initial = sample(funeral.tow)
  for (let i = 1; i < 75; i++) sample(funeral.tow + i / 24)
  const close = sample(funeral.wide - 0.001)
  const wide = sample(funeral.wide)
  assert.deepEqual(wide.heights, close.heights)
  const end = sample(10)
  assert.deepEqual(sample(11.6).heights, end.heights)
  assert.deepEqual(sample(funeral.tow).heights, initial.heights)
  assert.deepEqual(sample(funeral.wide, 390 / 844, true).heights, wide.heights)
  assert.deepEqual(sample(11.6, 390 / 844, true).heights, end.heights)
})

test('履带前后越脊，车身滞后，车尾在连接处特写中下挫后回弹', () => {
  const { tow, bump, impact, close, pin, wide } = funeral
  assert.equal(suspension(tow).hookY, axleY)
  assert.equal(funeralShot(bump), 'tow')
  assert.equal(funeralShot(impact), 'tow')
  const front = suspension(bump)
  const rear = suspension(impact)
  assert.ok(front.trackPitch < 0 && rear.trackPitch > 0)
  assert.ok(front.hookY < axleY && rear.hookY > axleY)
  assert.ok(suspension(close).lift > suspension(close).trackLift + 0.08)
  for (const hz of [24, 30, 60, 90, 120, 144]) {
    const samples = []
    for (let n = Math.ceil(close * hz); n / hz < pin; n++) samples.push(suspension(n / hz).hookY)
    const bottom = Math.min(...samples)
    assert.ok(samples[0] - bottom > 0.42 && samples.at(-1) - bottom > 0.16, String(hz))
  }
  assert.ok(Math.abs(suspension(wide - 0.01).hookY - axleY) < 0.02)
  assert.deepEqual(suspension(impact), rear)
})

test('插销承接车尾上行速度，先穿出牵引环再清出上夹板，翻落声与触雪在同一帧', () => {
  const { pin, release, drop, wide } = funeral
  const dt = 1 / 240
  const initial = suspension(pin).hookY
  assert.equal(pinFlight(pin), initial)
  const rebound = (initial - suspension(pin - dt).hookY) / dt
  const velocity = (pinFlight(pin + dt) - initial) / dt
  assert.ok(rebound > 2 && Math.abs(velocity - rebound) < 0.03)
  assert.ok(pin < release && release < clearPlate && clearPlate < drop)
  // The pin extends 209 mm below its origin. The eye and the upper fork
  // surface sit 34 mm and 161 mm above the coupling centre, respectively.
  const clearance = (t) => pinFlight(t) - 0.209 - suspension(t).hookY
  assert.ok(clearance(release) > 0.034)
  assert.ok(clearance(clearPlate) > 0.161)
  assert.ok(pinFlight(clearPlate) > initial + 0.25)
  const rest = pinFlight(wide)
  assert.ok(pinFlight(drop - dt) > rest && pinFlight(drop + dt) === rest)
  assert.ok(wide - drop > 0.2)
})

test('葬礼的目光、机械故障、旁观者反应与主动出发', () => {
  const events = []
  for (let n = 0; n <= 1600; n++) {
    const shot = funeralShot(n / 100)
    if (events.at(-1) !== shot) events.push(shot)
  }
  assert.deepEqual(events, [
    'gold',
    'mourners',
    'empty_seat',
    'silver',
    'breath',
    'tow',
    'hitch',
    'split',
    'alarm',
    'turn',
    'silver',
    'skis',
    'resolve'
  ])
  assert.equal(funeralShot(funeral.pin), 'hitch')
  assert.equal(funeralShot(funeral.drop), 'hitch')
  assert.ok(funeral.crowd - funeral.wide > 3.8)
  assert.equal(canAnswer('funeral', funeral.prompt - 0.001), false)
  assert.equal(canAnswer('funeral', funeral.prompt), true)
  assert.equal(departureShot(0), 'grab_skis')
  assert.equal(departureShot(departure.buckle), 'buckle')
  assert.equal(departureShot(departure.push), 'push_off')
  assert.ok(departure.chase > departure.push)
  assert.equal(funeralShot(1.85), 'empty_seat')
  assert.ok(!canAnswer('again', 999))
})

test('重逢后橙左黑右，阿川先蹬雪，小满半秒后才追，开始滑行就能转向', () => {
  const r = new Run(4)
  assert.ok(r.orange.x < 0 && r.blue.x > 0)
  const startX = r.blue.x
  const actions = []
  const step = () => r.tick(1 / 120, { steer: 1, tuck: true }, (e) => actions.push(e))
  step()
  assert.ok(r.blue.s > 0 && r.blue.x > startX && r.blue.tuck > 0)
  while (r.time < 0.46) step()
  assert.equal(r.orange.s, 0)
  assert.ok(r.blue.s > 2 && r.blue.s < 4)
  while (r.time < 0.6) step()
  assert.ok(r.orange.s > 0 && r.gap < 0)
  assert.deepEqual(actions, ['start', 'pursue'])
})

test('只有真正跟在雪痕后面才吃到尾流，亲近度按双方实际距离计算', () => {
  const testRun = new Run(4)
  testRun.orange.s = 12
  const behind = testRun.closeness
  testRun.blue.s = 24
  assert.ok(behind > 0 && behind < 1)
  assert.equal(behind, testRun.closeness)
  let drafting = 0
  const best = play(4, follow, (r) => {
    if (r.gap <= 0) assert.equal(r.draft, 0)
    if (!r.cutin && r.draft > 0.6) drafting += 1 / 90
    if (r.cutin?.event === 'cutin_youth') {
      assert.ok(r.closeup && r.blue.lift > 2.4 && r.orange.lift > 2.4)
    }
  })
  assert.ok(drafting > 4)
  assert.equal(count(best.names, 'paired'), 1)
  assert.ok(Math.abs(best.events.find((e) => e.e === 'paired').gap) < 5)
  const slow = play(4, idle)
  assert.ok(!slow.names.includes('paired'))
  assert.ok(slow.r.closeness < 0.03)
  assert.ok(slow.r.blue.finishTime - best.r.blue.finishTime > 1.2)
})

test('从两边都能并肩起跳，空中反打方向不会互相穿过，落地恢复自由转向', () => {
  for (const side of [1, -1]) {
    let airborne = 0
    const { r, names } = play(
      4,
      (r) => {
        if (r.pairSide && r.blue.launchS === 382) return { steer: side, tuck: true }
        if (r.blue.s >= 332 && r.blue.s < 383) return { ...sprint(), target: 1.28 - side * 2.35 }
        return follow(r)
      },
      (r) => {
        if (r.pairSide && r.blue.launchS === 382) {
          airborne++
          assert.equal(r.pairSide, side)
          assert.ok((r.orange.x - r.blue.x) * side > 0.77)
        }
      }
    )
    assert.ok(airborne > 90)
    assert.equal(count(names, 'paired'), 1)
    assert.equal(r.pairSide, 0)
    assert.ok(r.delta < 0)
  }
})

// The race clock freezes during inserts. Count a lead only after holding
// half a metre for 200 ms of actual skiing.
function finishStats(drive, hz) {
  const leads = [],
    portraits = []
  let closest = Infinity,
    shoulder = 0,
    leader = 0,
    held = 0,
    lastTime = 0
  const { r, seconds } = play(
    4,
    drive,
    (r) => {
      if (r.cutin && !r.cutTime) portraits.push(r.closeup)
      const dt = r.time - lastTime
      if (!dt) return
      lastTime = r.time
      const gap = Math.abs(r.gap)
      const side = Math.abs(r.blue.x - r.orange.x)
      closest = Math.min(closest, Math.hypot(gap, side))
      if (gap <= 3 && side <= 4) shoulder += dt
      if (gap < 0.5 || Math.sign(r.gap) === leader) held = 0
      else {
        held += dt
        if (held + 1e-8 >= 0.2) {
          leader = Math.sign(r.gap)
          leads.push([leader, r.blue.s])
          held = 0
        }
      }
    },
    hz
  )
  return { r, seconds, closest, shoulder, leads, portraits }
}

test('末场四种刷新率五条路线，真实争先、并肩时长和冲线差', (t) => {
  t.diagnostic('Hz 路线 最近距离(m) 并肩(s) 阿川(s) 小满(s) 冲线差(s)')
  for (const hz of [60, 90, 120, 144]) {
    const stats = [follow, keys, freestyle, sprint, idle].map((drive) => {
      const m = finishStats(drive, hz)
      const { r, seconds, shoulder, closest, portraits } = m
      const metrics = [closest, shoulder, r.blue.finishTime, r.orange.finishTime, r.delta]
      t.diagnostic([hz, drive.name, ...metrics.map((n) => n.toFixed(3))].join(' '))
      assert.ok(closest > 1)
      assert.equal(portraits.length, 3)
      assert.equal(portraits[0], true, '老年合照不受两人距离限制')
      if (drive === idle) {
        assert.deepEqual(portraits, [true, false, false])
        assert.ok(r.delta < -1)
      } else {
        assert.ok(-0.35 <= r.delta && r.delta <= -0.1, '冲线差 ' + r.delta)
        assert.ok(seconds >= 33 && seconds <= 35)
      }
      return m
    })
    const best = stats[0],
      straight = stats[3]
    assert.deepEqual(best.portraits, [true, true, true])
    assert.ok(best.shoulder > straight.shoulder + 3)
    assert.ok(best.r.delta > straight.r.delta)
    assert.deepEqual(
      best.leads.map(([sign]) => sign),
      [-1, 1, -1, 1]
    )
    const [, lamp, pass, turn] = best.leads
    assert.ok(lamp[1] > 80 && lamp[1] < 160)
    assert.ok(pass[1] > 188 && pass[1] < 382)
    assert.ok(turn[1] > 650 && turn[1] < 730)
  }
})

test('第一张老年合照遮住换装，雪道再次可见时已经是青年', () => {
  for (const drive of [sprint, idle, () => ({ steer: 1, tuck: true })]) {
    let speed
    const { names } = play(4, drive, (run) => {
      if (run.cutin?.event !== 'cutin_old') return
      speed ??= run.blue.speed
      assert.equal(run.cutin.art, 'rejuv_old')
      assert.equal(run.closeup, true)
      assert.equal(run.blue.speed, speed)
      if (run.cutTime < 0.09) assert.deepEqual([run.winter, run.kick], [74, 0])
      if (run.cutin.duration - run.cutTime <= 0.09) assert.deepEqual([run.winter, run.kick], [24, 1])
    })
    assert.equal(count(names, 'cutin_old'), 1)
  }
})

for (const drive of [follow, sprint, idle]) {
  test('逆龄 ' + drive.name + ' 按顺序触发三个年龄的镜头，插画和远景期间均冻结里程与时钟', () => {
    const r = new Run(4),
      events = [],
      ages = new Set()
    let frozen = 0
    for (let j = 0; j < 3800 && !r.done; j++) {
      const before = [r.time, r.blue.s, r.orange.s]
      const lastHeight = r.blue.lift
      const shot = r.cutin
      r.tick(1 / 90, drive(r), (e) => {
        if (e.startsWith('cutin_')) {
          const shot = inserts[events.filter((e) => e.startsWith('cutin_')).length]
          if (e === 'cutin_youth') {
            assert.equal(shot.at, 'apex')
            assert.ok(r.blue.lift > 11 && r.blue.lift <= lastHeight && lastHeight - r.blue.lift < 0.02)
          } else assert.ok(r.fraction >= shot.at && r.fraction - shot.at < 0.001)
        }
        events.push(e)
      })
      if (shot?.event === 'cutin_old' && !r.cutin) {
        assert.equal(r.kick, 1)
        assert.equal(r.winter, 24)
      }
      if (shot?.event === 'cutin_youth') assert.equal(r.winter, 24)
      if (shot?.event === 'cutin_kid' && r.cutTime >= 0.09) assert.equal(r.winter, 11)
      if (shot) {
        assert.deepEqual([r.time, r.blue.s, r.orange.s], before)
        frozen++
      }
      ages.add(r.winter)
    }
    assert.deepEqual(
      events.filter((e) => e.startsWith('cutin_')),
      ['cutin_old', 'cutin_youth', 'cutin_kid']
    )
    assert.equal(events.at(-1), 'line')
    assert.deepEqual([...ages], [74, 24, 11])
    assert.equal(r.kick, 0)
    assert.equal(frozen / 90, 4.5)
  })
}

function listen(index, drive = follow, retries = 0, childhood) {
  const dialogue = new RaceDialogue(childhood)
  const lines = []
  let previous
  play(
    index,
    drive,
    (r) => {
      const line = dialogue.current(r)
      if (line && line.text !== previous) {
        lines.push({
          text: line.text,
          blue: line.blue,
          start: r.time,
          s: r.blue.s,
          age: r.winter,
          jumping: r.orange.airDuration > 0 || r.blue.airDuration > 0,
          teasing: r.teasing
        })
      }
      if (line) {
        lines.at(-1).end = r.time
        lines.at(-1).endS = r.blue.s
      }
      previous = line?.text
    },
    90,
    retries
  )
  return lines
}

test('少年小满先挑杖，重逢过溪时阿川先挑，听到的两声与动作一致', () => {
  const orange = 'salute_orange', blue = 'salute_blue'
  for (const rate of [30, 60, 90, 120, 144]) {
    for (const drive of [follow, keys]) {
      for (const [index, order] of [
        [0, [orange, blue, orange, blue]],
        [1, [orange, blue]],
        [2, [blue, orange]],
        [4, [blue, orange]]
      ]) {
        const raised = []
        const { events } = play(index, drive, (r) => {
          const { orange: pal, blue: me } = r.salute
          if (!(pal.lift || me.lift)) return
          assert.equal(pal.side, -me.side)
          assert.ok(me.side * (r.orange.x - r.blue.x) > 0)
          assert.ok(!r.prank.active && !r.cutin && Math.abs(r.gap) < 5.6)
          if (r.winter === 11 && r.playing && r.blue.s > 1) {
            assert.ok(r.blue.airDuration && r.orange.airDuration)
            assert.equal(r.blue.launchS, r.orange.launchS)
          }
          if (pal.lift > 0.99 && raised.at(-1) !== orange) raised.push(orange)
          if (me.lift > 0.99 && raised.at(-1) !== blue) raised.push(blue)
        }, rate)
        assert.deepEqual(raised, order)
        const sounds = events.filter(({ e }) => e.startsWith('salute_'))
        assert.deepEqual(sounds.map(({ e }) => e), order)
        for (let n = 1; n < sounds.length; n += 2) {
          const delay = sounds[n].time - sounds[n - 1].time
          assert.ok(delay > 0.28 && delay < 0.55)
        }
      }
    }
  }
})

test('拉开距离或末弯重滑时不隔空招手，阿川主动抓板时不抢手势', () => {
  const salutes = (result) => result.events.filter(({ e, s }) => e.startsWith('salute_') && s > 1)
  for (const i of [0, 1, 2, 4]) {
    assert.deepEqual(salutes(play(i, idle)), [])
    if (i < 3) assert.deepEqual(salutes(play(i, follow, undefined, 90, 1)), [])
  }
  const jumping = play(0, (r) => r.blue.s >= 465 && r.blue.s < 485 ? { ...sprint(), steer: 1 } : follow(r))
  assert.ok(jumping.events.some(({ e, s }) => e === 'trick' && s >= 465))
  assert.deepEqual(salutes(jumping).map(({ e }) => e), ['salute_orange'])
})

test('少年趁沉肩向外闪能躲雪，十三年后小满还记得上次有没有得手', () => {
  for (const drive of [keys, follow]) {
    const escape = (r) => {
      if (r.blue.s < 155 || r.blue.s >= 186) return drive(r)
      return drive === keys ? { ...sprint(), steer: -1 } : { ...sprint(), target: -8 }
    }
    for (const rate of [30, 60, 90, 120, 144]) {
      const { r } = play(0, escape, undefined, rate)
      assert.equal(r.prank.result, 'dodge')
      assert.ok(r.delta > 0)
    }
    const heard = (child) => listen(1, drive, 0, play(0, child).r.prank.result)
      .filter((l) => l.s > 160 && l.s < 290).map((l) => l.text)
    assert.deepEqual(heard(drive), ['又灌我一脖子雪！', '你倒是躲啊！'])
    assert.deepEqual(heard(escape), ['这回没躲开吧！', '你给我等着。'])
  }
  assert.deepEqual(listen(1, follow, 1, 'dodge'), [])
})

test('青年看穿偷瞄和贴身回敬各有接话，掉队时不会对着空气斗嘴', () => {
  for (const [s, side, expected] of [
    [138, 1, ['你一回头我就知道。', '我看看你还不行啊？']],
    [141, -1, ['想得美！', '嘿！偷学我的！']]
  ]) {
    const drive = (r) => r.blue.s >= s && r.blue.s < 151 ? { ...sprint(), target: side * 7 } : follow(r)
    const exchange = listen(1, drive, 0, 'hit').filter((l) => l.s > 151 && l.s < 290)
    assert.deepEqual(exchange.map((l) => l.text), expected)
    assert.ok(exchange[0].blue && !exchange[1].blue && exchange[1].start > exchange[0].end)
  }
  assert.ok(!listen(1, idle, 0, 'hit').some((l) => l.s > 150 && l.s < 290))
})

test('灯坡落地后松开俯身等他才有路灯这句，起跳松键和点按不误触', () => {
  for (const [start, end, waits] of [[379, 390, false], [419, 430, true], [443, 454, true], [443, 445, false]]) {
    const easeOff = (r) => ({ ...follow(r), tuck: r.blue.s < start || r.blue.s >= end })
    const lines = listen(2, easeOff)
    const reply = lines.find((l) => l.text === '我看路灯呢。')
    assert.equal(!!reply, waits)
    if (reply) {
      assert.ok(reply.blue && reply.start > lines[2].end && reply.endS < 528)
      assert.ok(play(2, easeOff).r.delta > 0)
    }
  }
})

test('白桦坡第一次起跳才喊看我，超车喊话等阿川答完再出', () => {
  const lines = listen(0)
  assert.deepEqual(
    lines.map((l) => l.text),
    ['阿川！看我！', '看路！', '喂！等等我！']
  )
  assert.deepEqual(
    lines.map((l) => l.blue),
    [false, true, false]
  )
  assert.ok(lines[0].jumping && lines[0].start > 4.9 && lines[0].s < jumps(0)[1].s)
  assert.ok(lines[1].start - lines[0].end > 0.15 && lines[2].start - lines[1].end > 0.3)
  assert.ok(!listen(0, idle).some((l) => l.text === '喂！等等我！'))
})

test('落日岭两条路线都在列车飞跃双人落地后才接三句，掉队时不截断对话', () => {
  for (const drive of [follow, (r) => ({ ...sprint(), target: route(r, 0, true) }), sprint]) {
    const lines = listen(1, drive).slice(-3)
    assert.deepEqual(
      lines.map((l) => l.text),
      ['刚才那下，看见没？', '没看。', '那你笑什么？']
    )
    assert.deepEqual(
      lines.map((l) => l.blue),
      [false, true, false]
    )
    assert.ok(!lines[0].jumping && lines[0].s > cliffs[1][1].s + cliffs[1][1].span)
    assert.ok(lines[2].end - lines[2].start > 1.4)
  }
  assert.ok(!listen(1, idle).some((l) => l.text === '刚才那下，看见没？'))
})

test('暮松镇回望才招来嘴硬的回答，落后时只招呼，重滑不重复念对白', () => {
  const lines = listen(2)
  assert.deepEqual(
    lines.map((l) => l.text),
    ['老伙计，还能滑吗？', '赢你够了。', '看什么看，滑你的！']
  )
  assert.deepEqual(
    lines.map((l) => l.blue),
    [false, true, false]
  )
  assert.ok(lines[2].teasing && lines[2].s > 410 && lines[2].s < 465)
  const dropped = listen(2, idle)
  assert.equal(dropped.at(-1).text, '喂！人呢？')
  assert.ok(!dropped.some((l) => l.teasing))
  assert.equal(story.elder.button, '行啊，明年。')
  assert.equal(story.elder.next, 'funeral')
  for (const stage of [0, 1, 2])
    for (const retry of [1, 2]) assert.deepEqual(listen(stage, follow, retry), [])
})

test('追逐与再出发不喊话，最后变回少年过溪才接上看着呢，末弯前收住', () => {
  assert.deepEqual(
    listen(3, (r) => ({ ...follow(r), grab: true })),
    []
  )
  for (const drive of [follow, sprint, idle]) {
    const lines = listen(4, drive)
    assert.deepEqual(
      lines.map((l) => l.text),
      ['阿川！', '看着呢。']
    )
    assert.deepEqual(
      lines.map((l) => l.blue),
      [false, true]
    )
    assert.ok(lines[0].jumping && lines[0].age === 11)
    assert.ok(Math.abs(lines[0].s - cliffs[4][1].s) < 0.5)
    assert.ok(lines[0].end - lines[0].start > 0.55)
    assert.ok(lines[1].end - lines[1].start > 0.7 && lines[1].endS < 650)
  }
})

test('对照录像，握柄、压板、拉扯、看树、回手、落空、绕树、过白顺序连贯', () => {
  const frames = [50, 72, 84, 119, 151, 168, 186, 218, 231.5]
  const shots = ['handle', 'wedge', 'skis', 'strain', 'pine', 'eyes', 'slip', 'slip_hand', 'fork']
  for (const [i, f] of frames.entries()) {
    assert.equal(gripShot(f), shots[i])
    if (i > 0) assert.equal(gripShot(f - 0.001), shots[i - 1])
  }
  const seen = new Map()
  play(
    3,
    (r) => ({ ...follow(r), grab: true }),
    (r) => {
      if (!seen.has(r.shot)) seen.set(r.shot, r.time)
    }
  )
  assert.deepEqual([...seen.keys()], ['approach', ...shots, 'white'])
  for (const [i, f] of frames.entries())
    assert.ok(Math.abs(seen.get(shots[i]) - seen.get('handle') - (f - 50) / 30) < 0.06, shots[i])
  assert.ok(Math.abs(seen.get('white') - seen.get('fork') - 1) < 0.13)
  assert.equal(gripFrames.fps, 30)
})

test('按住空格不代替抓握，E 可单独抓，保持俯身时松开 E 也能放手', () => {
  const r = new Run(3),
    events = []
  const step = (grab, tuck) => r.tick(1 / 90, { steer: 0, grab, tuck }, (e) => events.push(e))
  for (let i = 0; i < 14 * 90; i++) step(false, true)
  assert.equal(r.chasePhase, 'grab_ready')
  for (let i = 0; i < 90; i++) step(true, false)
  assert.equal(r.chasePhase, 'grabbing')
  for (let i = 0; i < 120; i++) step(true, true)
  step(false, true)
  assert.equal(r.chasePhase, 'released')
  assert.equal(events.at(-1), 'release')
  assert.equal(r.torn, false)
})

test('赛后从不服到举指，青年阿川先问，大师赛小满喘匀后才约明年', () => {
  assert.equal(shotAt('promise', 0).art, 'promise_pout')
  assert.equal(shotAt('promise', 0.7).text, '不算！再来一次！')
  assert.equal(shotAt('youth', 0).art, 'youth_ready')
  assert.equal(shotAt('youth', timing.mimic).art, 'youth_steal')
  assert.equal(shotAt('youth', timing.mimic).text, '再来一次？')
  assert.equal(shotAt('youth', timing.retort).art, 'youth_reply')
  assert.equal(shotAt('youth', timing.retort).text, '再来一次！！')
  assert.ok(timing.retort - timing.mimic >= 1)
  assert.ok(story.youth.offerAt - timing.retort >= 1)
  assert.equal(shotAt('elder', 0).art, 'elder_breath')
  assert.equal(shotAt('elder', timing.invitation).text, '再来一次？')
  assert.equal(shotAt('elder', timing.invitation).art, 'elder_medal')
  assert.equal(story.elder.button, '行啊，明年。')
  for (const page of ['promise', 'youth', 'elder']) {
    const offer = story[page].offerAt
    assert.ok(!canAnswer(page, offer - 0.01) && canAnswer(page, offer))
  }
})

test('过白后看见背影和怔住的阿川，小满的举指和问句保留到玩家主动俯身', () => {
  assert.equal(chapters[3], 'stunned')
  assert.equal(timing.glimpse, 0.8)
  assert.equal(timing.recognition, 1.1)
  assert.equal(story.stunned.offerAt, timing.glimpse + timing.recognition)
  assert.equal(story.stunned.next, 'again')
  const invitation = shotAt('again', 0)
  assert.equal(invitation.art, 'again')
  assert.equal(invitation.text, '再来一次？')
  assert.equal(invitation.voice, 'xm74_again')
  for (const t of [1.2, 1.9, 30, 120]) assert.equal(shotAt('again', t), invitation)
  assert.ok(!canRespond('stunned', 3) && !canRespond('again', 1.89))
  assert.ok(canRespond('again', 1.9) && canRespond('again', 30))
  assert.ok(!canAnswer('again', 120))
  const r = new Run(story.again.next)
  assert.ok(r.orange.x < r.blue.x)
  r.tick(1 / 60, sprint(), () => {})
  assert.ok(r.blue.s > 0 && r.orange.s === 0)
})

test('终点先回看、愣住、笑开，沉默等待，不替玩家举指', () => {
  assert.equal(story.finish_wait.line, '')
  assert.deepEqual(
    [0, 0.9, 1.8, 3.4, 30].map((t) => shotAt('finish_wait', t).art),
    ['finish_turn', 'finish_realize', 'finish_wait', 'finish_wait', 'finish_wait']
  )
  assert.ok(!canAnswer('finish_wait', 3.39) && canAnswer('finish_wait', 30))
  assert.equal(story.finish_wait.next, 'finish')
  assert.equal(story.silence.line, '……再来一次。')
})

test('终点按下后 0.16 秒举手，1.05 秒开始叠化，静音结束时只剩老人', () => {
  assert.equal(timing.raise, 0.16)
  assert.equal(story.finish.offerAt, 1.05)
  assert.equal(timing.silence, 0.8)
  assert.ok(timing.raise < timing.hand && timing.silence < timing.sob)
})

test('小溪落地后没有足够窗口放双闪，连续看见压刃带速和两人真实越线', () => {
  for (const drive of [idle, follow, sprint]) {
    let carve = 0,
      speedAtTurn = 0,
      exitSpeed = 0,
      lastInsert = 0
    const crossed = []
    const hz = 120
    const { r } = play(
      4,
      drive,
      (r) => {
        if (r.cutin) lastInsert = r.time
        if (r.finalCarve > 0.98 && !r.orange.airDuration) {
          carve += 1 / hz
          speedAtTurn = r.orange.speed
        }
        if (r.orange.s > 700 && r.orange.s < 740) exitSpeed = Math.max(exitSpeed, r.orange.speed)
        for (const skier of [r.orange, r.blue]) {
          if (!skier.finishTime || crossed.includes(skier)) continue
          assert.ok(skier.s >= r.stage.length && skier.s - skier.speed / hz < r.stage.length)
          const crossing = r.time - (skier.s - r.stage.length) / skier.speed
          assert.ok(Math.abs(skier.finishTime - crossing) < 1e-8)
          crossed.push(skier)
        }
      },
      hz
    )
    assert.ok(carve > 0.3 && exitSpeed > speedAtTurn)
    assert.ok(r.orange.finishTime - lastInsert >= 0.8)
    assert.equal(crossed[0], r.orange)
    assert.equal(crossed[1], r.blue)
  }
})

test('首次应战经过三届比赛，63 年后的金牌只落年份，追逐与逆龄不再标年', () => {
  const entries = [0, ...chapters.slice(0, 3).map((page) => story[page].next)]
  const cues = entries.map((next) => chapterFor(next))
  assert.deepEqual(
    cues.map((cue) => [cue.title, cue.category]),
    [
      ['1962 · 11 岁', '少年赛'],
      ['1975 · 24 岁', '青年赛'],
      ['2012 · 61 岁', '大师赛'],
      ['2025', '']
    ]
  )
  assert.deepEqual(
    meets.map((meet) => meet.banner),
    ['少年滑雪赛', '滑雪锦标赛', '大师滑雪赛']
  )
  assert.equal(Number(cues.at(-1).title) - meets[0].year, 63)
  assert.equal(chapterFor(story.funeral.next), undefined)
  assert.equal(chapterFor(story.again.next), undefined)
})

test('少年赛开滑前字卡已显，持住 1.8 秒时仍能转弯和俯身', () => {
  const cue = chapterFor(0)
  const r = new Run(0)
  assert.equal(chapterOpacity(cue, 0.35), 0)
  assert.equal(chapterOpacity(cue, r.startAt - 0.35), 1)
  assert.equal(chapterOpacity(cue, cue.full + 1.8), 1)
  assert.ok(chapterOpacity(cue, 2.62) < 1 && chapterOpacity(cue, 2.62) > 0)
  assert.equal(chapterOpacity(cue, 2.9), 0)
  const start = r.blue.x
  for (let f = 0; f < 135; f++) r.tick(1 / 90, { steer: -1, tuck: true, grab: false }, () => {})
  assert.equal(chapterOpacity(cue, r.time), 1)
  assert.ok(r.blue.s > 0 && r.blue.x < start && r.blue.tuck > 0)
})

test('跨年中段先显字，入道停 1.6 秒，金牌落款在悼念人群出现前淡尽', () => {
  const warm = chapterFor(story.promise.next)
  const dusk = chapterFor(story.youth.next)
  const medal = chapterFor(story.elder.next)
  assert.deepEqual(
    [warm, dusk, medal].map((cue) => [cue.effect, cue.duration]),
    [
      ['sunset', 0.75],
      ['dusk', 0.85],
      ['mourning', 0.9]
    ]
  )
  assert.equal(warm.duration + dusk.duration + medal.duration - 2 * 0.2, 2.1)
  for (const cue of [warm, dusk]) {
    assert.equal(chapterOpacity(cue, -cue.duration), 0)
    assert.ok(chapterOpacity(cue, -cue.duration / 2) > 0.7)
    assert.equal(chapterOpacity(cue, 0), 1)
    assert.equal(chapterOpacity(cue, 1.6), 1)
    assert.equal(chapterOpacity(cue, 2.1), 0)
  }
  assert.equal(chapterOpacity(medal, -medal.duration / 2), 0)
  assert.equal(chapterOpacity(medal, 0), 1)
  assert.ok(Math.abs(medal.end - medal.start - 1.4) < 0.1)
  assert.equal(funeralShot(medal.end - 0.01), 'gold')
  assert.equal(funeralShot(medal.end), 'mourners')
  assert.equal(chapterOpacity(medal, medal.end), 0)
})

test('三场放水重滑和暂停重开都跳过长转场与落款，重新开局仍从少年赛开始', () => {
  for (const index of [0, 1, 2]) {
    const { r, names } = play(index, idle)
    assert.equal(names.at(-1), 'retry_taunt')
    assert.equal(chapterFor(index, r.retry), undefined)
    assert.equal(chapterFor(index, true), undefined)
    assert.equal(chapterFor(index).category, meets[index].category)
  }
  assert.equal(chapterFor(0).title, '1962 · 11 岁')
})

test('三次应战，重逢后率先出发，最后只等玩家举手', () => {
  const path = []
  let next = 0
  while (next !== null && path.length < 20) {
    path.push(next)
    next = typeof next === 'number' ? chapters[next] : story[next].next
  }
  assert.deepEqual(path, [
    0,
    'promise',
    1,
    'youth',
    2,
    'elder',
    'funeral',
    3,
    'stunned',
    'again',
    4,
    'finish_wait',
    'finish',
    'silence'
  ])
  assert.ok(!canAnswer('finish_wait', 3.399))
  assert.ok(canAnswer('finish_wait', 3.4) && canAnswer('finish_wait', 3600))
  assert.ok(!canAnswer('finish', 0.1) && !canAnswer('silence', 20))
  assert.equal(story.finish.offerAt, timing.hand)
  assert.equal(story.finish.next, 'silence')
  assert.deepEqual(
    [timing.silence, timing.sob, timing.caption, timing.letter, timing.home, timing.coda],
    [0.8, 2, 2.8, 0.22, 8, 4.5]
  )
})

test('英文语音按章打包，所有对白有独立的片段，编号与录音一一对应', () => {
  const offsets = new Map()
  for (const [bank, offset, length] of Object.values(voices)) {
    assert.ok(offset >= (offsets.get(bank) ?? 0) && length > 0)
    offsets.set(bank, offset + length)
  }
  assert.equal(offsets.size, 4)
  for (const bank of offsets.keys())
    assert.ok(statSync(new URL('../src/audio/' + bank + '.mp3', import.meta.url)).size > 0)
  const covered = new Set(['ac11_on', 'ac24_anytime', 'ac61_year', 'ac11_finish', 'ac74_silence'])
  for (const shots of Object.values(dialogueShots))
    for (const shot of shots) if ('text' in shot) covered.add(shot.voice)
  const branch = (side) => (r) => r.blue.s >= (side < 0 ? 141 : 138) && r.blue.s < 151
    ? { ...sprint(), target: side * 7 } : follow(r)
  const lights = (r) => ({...follow(r), tuck: r.blue.s < 419 || r.blue.s >= 430})
  for (const stage of [0, 1, 2, 4])
    for (const childhood of ['hit', 'dodge'])
      for (const drive of [idle, sprint, follow, keys, lights, branch(1), branch(-1)]) {
        const conversation = new RaceDialogue(childhood)
        const heard = new Set()
        let available = 0
        play(stage, drive, (r) => {
          const line = r.retry ? retryLine(r) : conversation.current(r)
          if (!line || heard.has(line.voice)) return
          assert.ok(r.time + 0.01 >= available, line.voice + ' cuts off a previous line')
          available = r.time + voices[line.voice][2]
          heard.add(line.voice)
          covered.add(line.voice)
        })
      }
  assert.equal(covered.size, 39)
  assert.deepEqual(covered, new Set(Object.keys(voices)))
})

test('奖牌、重逢和终幕的英文短句在按钮、切画和钢琴尾奏前说完', () => {
  for (const [page, shots] of Object.entries(dialogueShots)) {
    for (const [i, shot] of shots.entries()) if (shot.voice)
      assert.ok(shot.at + voices[shot.voice][2] <= (shots[i + 1]?.at ?? story[page].offerAt), shot.voice)
  }
  assert.ok(voices.ac11_on[2] <= meets[1].duration)
  assert.ok(voices.ac24_anytime[2] <= meets[2].duration)
  assert.ok(voices.ac61_year[2] <= chapterFor('funeral').duration)
  assert.ok(voices.ac11_finish[2] < timing.hand)
  assert.ok(timing.caption + voices.ac74_silence[2] < timing.coda)
})

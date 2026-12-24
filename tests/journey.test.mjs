import test from 'node:test'
import assert from 'node:assert/strict'
import { chapterFor, chapterOpacity, meets } from '../src/timeline.ts'
import { gripFrames, gripShot } from '../src/grip.ts'
import { Run, inserts, runs } from '../src/race.ts'
import { RaceDialogue } from '../src/dialogue.ts'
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
import { chapters, story, timing, canAnswer, canRespond } from '../src/story.ts'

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
      return s > 351 && s < 432 ? -1.1 : r.wake.at(r.blue.s)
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
  assert.ok(Math.abs(passX) < 2 && events.find((e) => e.e === 'pass').s > 527)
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
      onRidge = 0
    const { r, names } = play(
      1,
      (r) => ({ ...sprint(), target: route(r, 0, high) }),
      (r) => {
        if (!flank && r.rivalSide) flank = r.rivalSide
        if (r.blue.s > 328 && r.blue.s < 432) {
          assert.equal(r.rivalSide, flank)
          assert.ok(r.blue.x * (high ? 1 : -1) >= divider(r.blue.s) - 0.01)
          assert.ok(r.orange.x * flank >= divider(r.orange.s) - 0.01)
          onRidge++
        }
      }
    )
    assert.equal(r.rivalSide, high ? -1 : 1)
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
  const run = new Run(0)
  let peak = 0,
    kicks = 0,
    speedGain = 0
  for (let n = 0; n < 570; n++) {
    const speed = run.blue.speed
    run.tick(1 / 120, { steer: n >= 279 && n < 361 ? 1 : 0, tuck: true }, (e) => {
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
      assert.ok(seconds >= 33 && seconds <= 35)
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

test('葬礼的目光、机械故障、旁观者反应与主动出发', () => {
  const events = []
  for (let n = 0; n <= 1600; n++) {
    const shot = funeralShot(n / 100)
    if (events.at(-1) !== shot) events.push(shot)
  }
  assert.deepEqual(events, [
    'gold',
    'mourners',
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
  assert.equal(story.stunned.offerAt, 1.1)
  assert.ok(!canAnswer('again', 999))
})

test('抢跑真实发生，俯身有效，快慢两线的小满轨迹相同', () => {
  const fastTrace = [],
    slowTrace = []
  let lead,
    closest = 0
  const fast = play(4, follow, (r) => {
    if (!r.playing) assert.equal(r.blue.s, 0)
    else if (!lead) lead = r.gap
    closest = Math.max(closest, r.closeness)
    fastTrace.push(r.orange.s)
  })
  const slow = play(4, idle, (r) => slowTrace.push(r.orange.s))
  assert.ok(lead >= 13.8 && lead < 15.1)
  assert.ok(closest > 0.98)
  assert.ok(slow.r.closeness < 0.03)
  assert.ok(fast.r.blue.finishTime + 1.2 < slow.r.blue.finishTime)
  assert.ok(slow.r.delta <= -1 && slow.r.delta >= -2)
  assert.equal(fast.r.orange.finishTime, slow.r.orange.finishTime)
  // Wall-clock time includes the frozen inserts, so only compare the first stretch.
  assert.deepEqual(fastTrace.slice(0, 550), slowTrace.slice(0, 550))
})

test('尾流取自小满实际压出的雪痕，只有追到五米内才会并肩腾空', () => {
  let closest = 15,
    wakeSeconds = 0,
    passage
  const best = play(4, follow, (r) => {
    if (r.playing) closest = Math.min(closest, r.gap)
    if (!r.cutin && r.draft > 0.6) wakeSeconds += 1 / 90
    if (r.cutin?.event === 'cutin_youth') passage = [r.blue.lift, r.orange.lift]
  })
  let unsteeredWake = 0
  const straight = play(4, sprint, (r) => {
    if (!r.cutin && r.draft > 0.6) unsteeredWake += 1 / 90
  })
  assert.ok(wakeSeconds > unsteeredWake + 6)
  assert.ok(closest > 0 && closest <= 1.65)
  assert.ok(best.r.delta > straight.r.delta)
  assert.equal(count(best.names, 'paired'), 1)
  assert.ok(!straight.names.includes('paired'))
  assert.ok(best.events.find((e) => e.e === 'paired').gap < 5)
  assert.ok(passage.every((h) => h > 2.4))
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

test('极限冲刺、走内线、不同刷新率都看得见小满先冲线', () => {
  for (const hz of [60, 90, 120, 144]) {
    for (const driver of [sprint, follow, keys]) {
      const { r, seconds } = play(4, driver, () => {}, hz)
      assert.ok(-0.35 <= r.delta && r.delta <= -0.1, '冲线差 ' + r.delta)
      assert.ok(seconds >= 33 && seconds <= 35)
    }
  }
})

test('逆龄特写按里程各触发一次，期间位置与竞赛时钟都冻结', () => {
  const r = new Run(4),
    events = [],
    ages = new Set()
  let frozen = 0
  for (let j = 0; j < 3800 && !r.done; j++) {
    const before = [r.time, r.blue.s, r.orange.s]
    const lastHeight = r.blue.lift
    const shot = r.cutin
    r.tick(1 / 90, sprint(), (e) => {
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

function listen(index, drive = follow, retries = 0) {
  const dialogue = new RaceDialogue()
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
      if (line) lines.at(-1).end = r.time
      previous = line?.text
    },
    90,
    retries
  )
  return lines
}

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

test('暮松镇开场、踉跄后各回一句，赛后亲手约明年，重滑不重复念对白', () => {
  const lines = listen(2)
  assert.deepEqual(
    lines.map((l) => l.text),
    ['老伙计，还能滑吗？', '赢你够了。', '老东西，腰还行不行啊！', '你先站稳了。']
  )
  assert.deepEqual(
    lines.map((l) => l.blue),
    [false, true, false, true]
  )
  assert.ok(lines[2].teasing && !lines[3].teasing)
  assert.equal(story.elder.button, '行啊，明年。')
  assert.equal(story.elder.next, 'funeral')
  for (const stage of [0, 1, 2])
    for (const retry of [1, 2]) assert.deepEqual(listen(stage, follow, retry), [])
})

test('追逐全程无喊话，最后变回少年过溪才接上看着呢，冲刺双闪前收住', () => {
  assert.deepEqual(
    listen(3, (r) => ({ ...follow(r), grab: true })),
    []
  )
  for (const drive of [follow, sprint, idle]) {
    const lines = listen(4, drive)
    assert.deepEqual(
      lines.map((l) => l.text),
      ['哈哈哈！来啊！', '阿川！', '看着呢。']
    )
    assert.deepEqual(
      lines.map((l) => l.blue),
      [false, false, true]
    )
    assert.ok(lines[1].jumping && lines[1].age === 11)
    assert.ok(Math.abs(lines[1].s - cliffs[4][1].s) < 0.5)
    assert.ok(lines[2].end - lines[2].start > 1.48)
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

test('过白先怔住，随后由新一次俯身应战启动真实抢跑', () => {
  assert.equal(chapters[3], 'stunned')
  assert.equal(story.stunned.offerAt, 1.1)
  assert.equal(story.stunned.next, 'again')
  assert.equal(story.again.line, '再来一次？')
  assert.ok(!canRespond('stunned', 3) && !canRespond('again', 0))
  assert.ok(canRespond('again', story.again.offerAt))
  assert.ok(!canAnswer('again', 120))
  const r = new Run(story.again.next)
  r.tick(1 / 60, { tuck: true, grab: false, steer: 0 }, () => {})
  assert.equal(r.blue.s, 0)
  assert.ok(r.orange.s > r.blue.s)
  assert.equal(story.youth.line, '怎么，还想再来一次？')
  assert.equal(timing.retort, 0.9)
  assert.equal(story.youth.reply, '再来一次！！')
})

test('终点按下后 0.16 秒举手，1.05 秒开始叠化，静音结束时只剩老人', () => {
  assert.equal(timing.raise, 0.16)
  assert.equal(story.finish.offerAt, 1.05)
  assert.equal(timing.silence, 0.8)
  assert.ok(timing.raise < timing.hand && timing.silence < timing.sob)
})

test('终点前两次 350 毫秒特写不冻结里程和计时，落后时也能看到冲线', () => {
  for (const drive of [idle, follow, sprint]) {
    const shots = new Map()
    let prior = 0
    const { r } = play(
      4,
      drive,
      (r) => {
        if (r.sprintShot) {
          assert.ok(!r.cutin && r.blue.s > prior)
          shots.set(r.sprintShot, (shots.get(r.sprintShot) ?? 0) + 1 / 120)
          assert.ok(r.blue.s >= r.stage.length - 45 && r.blue.s < r.stage.length - 24)
        }
        prior = r.blue.s
      },
      120
    )
    assert.deepEqual([...shots.keys()], ['sprint_blue', 'sprint_orange'])
    for (const duration of shots.values()) assert.ok(Math.abs(duration - 0.35) < 0.009)
    assert.ok(r.delta < 0)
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

test('三次应战，重逢后抢跑，最后只等玩家举手', () => {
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
    [0.8, 2, 2.8, 0.28, 8, 4.5]
  )
})

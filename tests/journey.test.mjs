import test from 'node:test'
import assert from 'node:assert/strict'
import { chapterFor, chapterOpacity, meets } from '../src/timeline.ts'
import { gripFrames, gripShot } from '../src/grip.ts'
import { Run, inserts, runs } from '../src/race.ts'
import { bendSurface, halfWidth, kicker, timber, banks } from '../src/course.ts'
import { funeral, funeralShot, departure, departureShot } from '../src/funeral.ts'
import { chapters, story, timing, canAnswer, canRespond } from '../src/story.ts'

const sprint = () => ({ steer: 0, tuck: true })
const idle = () => ({ steer: 0, tuck: false })

function play(index, input = sprint, observe = () => {}, rate = 90) {
  const r = new Run(index)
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
function route(r, delay = 0) {
  const s = r.blue.s - delay
  switch (r.index) {
    case 0:
      return s < 21 ? -1.9 : s < 78 ? -4.06 : s < 134 ? 4.12 : s < 192 ? -4.12 : s < 247 ? 4.26 : 1.82
    case 1:
      return s < 29 ? -1.34 : s < 108 ? 3.79 : s < 149 ? 1.26 : s < 222 ? -3.59 : s < 268 ? -1.93 : 1.9
    case 2:
      return s < 19 ? 0.76 : s < 72 ? 2.28 : s < 144 ? -2.39 : s < 211 ? 2.4 : s < 273 ? 3.38 : 1.85
    case 3:
      return s < 47 ? -2.88 : s < 89 ? 3.14 : -0.48
    case 4:
      return s > 293 && s < 371 ? -1.1 : r.wake.at(r.blue.s)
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
      const fixed = play(i, idle, undefined, rate)
      for (const drive of [keys, follow, (r) => ({ ...sprint(), target: route(r, 8) })]) {
        const { r, names, seconds } = play(i, drive, undefined, rate)
        assert.equal(names.at(-1), 'line')
        assert.equal(count(names, 'pass'), 1)
        assert.ok(r.delta > 0 && seconds >= 12 && seconds < 15)
        assert.equal(r.orange.finishTime, fixed.r.orange.finishTime)
      }
    }
  })
}

test('前三关只给几次定时方向键输入，整套动作晚 200 毫秒也能赢', () => {
  // Seconds since the start, release time, direction. No state or opponent feedback.
  const turns = [
    [
      [2.05, 2.35, -1],
      [4.62, 5.47, 1],
      [7.11, 7.96, -1],
      [9.6, 10.45, 1]
    ],
    [
      [2.28, 2.88, 1],
      [6.82, 7.67, -1]
    ],
    [
      [1.25, 1.65, 1],
      [4.14, 4.64, -1],
      [7.26, 7.76, 1],
      [10.04, 10.19, 1]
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

test('白桦坡两组反向弯中冰雪相反，贴身超车时有飞雪', () => {
  assert.ok(bendSurface(50, -4).ice > 0.92)
  assert.ok(bendSurface(50, 4).powder > 0.92)
  assert.ok(bendSurface(108, 4).ice > 0.92)
  let distance
  const { names, events } = play(0, follow, (r) => {
    if (r.splash === 1) distance = Math.abs(r.blue.x - r.orange.x)
  })
  assert.equal(count(names, 'ice'), 4)
  assert.ok(events.find((e) => e.e === 'pass').s > 135)
  assert.ok(distance < 4)
})

test('落日岭能绕开横切，连续飞过两个分处左右的真实坡面并各落地一次', () => {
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
    ['launch', 'land', 'launch', 'land']
  )
})

test('暮松镇绕过三个侧枝，借尾流从末弯外侧超车', () => {
  assert.equal(timber.length, 3)
  assert.ok(halfWidth(116, 2) < halfWidth(249, 2))
  let reserve = 0,
    passX
  const { names, events } = play(2, follow, (r) => {
    reserve = Math.max(reserve, r.momentum)
    if (r.splash === 1) passX = r.blue.x
  })
  assert.ok(reserve > 0.44)
  assert.ok(names.includes('draft') && !names.includes('brush'))
  assert.ok(passX > 2 && events.find((e) => e.e === 'pass').s > 220)
  assert.equal(count(play(2, () => ({ ...sprint(), target: 0 })).names, 'brush'), 3)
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
        if (r.pairSide) return { steer: side, tuck: true }
        if (r.blue.s >= 295 && r.blue.s < 325) return { ...sprint(), target: 1.28 - side * 2.35 }
        return follow(r)
      },
      (r) => {
        if (r.pairSide) {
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
      assert.ok(seconds >= 30 && seconds <= 32)
    }
  }
})

test('逆龄特写按里程各触发一次，期间位置与竞赛时钟都冻结', () => {
  const r = new Run(4),
    events = [],
    ages = new Set()
  let frozen = 0
  for (let j = 0; j < 3400 && !r.done; j++) {
    const before = [r.time, r.blue.s, r.orange.s]
    const shot = r.cutin
    r.tick(1 / 90, sprint(), (e) => {
      if (e.startsWith('cutin_')) {
        const shot = inserts[events.filter((e) => e.startsWith('cutin_')).length]
        assert.ok(r.fraction >= shot.at && r.fraction - shot.at < 0.001)
        if (e === 'cutin_youth') assert.ok(r.blue.lift > 2.55)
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
          assert.ok(r.blue.s >= 575 && r.blue.s < 596)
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

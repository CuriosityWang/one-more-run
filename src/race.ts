import {
  banks,
  bendSurface,
  centre,
  clamp,
  damp,
  debrisCenter,
  downhill,
  grade,
  halfWidth,
  jumps,
  kicker,
  lipWeight,
  memoryJumps,
  mix,
  nightLine,
  outside,
  sledLine,
  smooth,
  timber
} from './course.ts'
import { gripFrames as g, gripShot } from './grip.ts'
import { timing } from './story.ts'

export const runs = [
  { name: '白桦坡', age: 11, length: 270, pace: 21.25 },
  { name: '落日岭', age: 24, length: 310, pace: 24.44 },
  { name: '暮松镇', age: 61, length: 300, pace: 23.1 },
  { name: '旧雪道', age: 74, length: 260, pace: 0 },
  { name: '白桦坡', age: 74, length: 620, pace: 24.2 }
] as const
export interface Input {
  steer: number
  target?: number
  tuck: boolean
  grab: boolean
}
export const inserts = [
  { at: 0.25, duration: 1.4, event: 'cutin_old', art: 'rejuv_old' },
  { at: 0.55, duration: 1.5, event: 'cutin_youth', art: 'rejuv_youth' },
  { at: 0.78, duration: 1.6, event: 'cutin_kid', art: 'rejuv_kid' }
] as const
type Insert = (typeof inserts)[number]
type ChasePhase = 'approach' | 'grab_ready' | 'grabbing' | 'released' | 'white'
export type Change =
  | 'start'
  | 'pass'
  | 'ice'
  | 'block'
  | 'draft'
  | 'launch'
  | 'land'
  | 'brush'
  | 'shatter'
  | 'dodge'
  | 'paired'
  | 'line'
  | 'retry_taunt'
  | 'grab_ready'
  | 'grabbing'
  | 'release'
  | 'torn'
  | 'white'
  | 'memory'
  | Insert['event']
type Emit = (change: Change) => void

// Mark the rival's actual line every metre. No physics step can skip a sample.
class Wake {
  private readonly samples: Float32Array
  constructor(length: number) {
    this.samples = new Float32Array(length + 2)
    this.samples[0] = 1.5
  }
  record(start: number, x: number, end: number, to: number) {
    const s = Math.floor(start) + 1
    if (s <= end && s < this.samples.length) this.samples[s] = mix(x, to, (s - start) / (end - start))
  }
  at(s: number) {
    const k = Math.floor(clamp(s, 0, this.samples.length - 2))
    return mix(this.samples[k], this.samples[k + 1], s - k)
  }
}
export class Skier {
  s = 0
  x: number
  lift = 0
  pitch = 0
  landing = 0
  private rise = 0
  private verticalSpeed = 0
  speed = 0
  lateral = 0
  lean = 0
  tuck = 0
  finishTime = 0
  constructor(x: number) {
    this.x = x
  }
  advance(dt: number, elapsed: number, index: number) {
    const before = this.s
    this.s += this.speed * dt
    const length = runs[index].length
    if (!this.finishTime && this.s >= length) this.finishTime = elapsed - (this.s - length) / this.speed
    this.landing = Math.max(0, this.landing - 3.2 * dt)
    let airTime = dt,
      takeoff = 0
    for (const lip of jumps(index)) {
      if (before >= lip.s || this.s < lip.s) continue
      const hit = lipWeight(lip, this.x)
      if (hit < 0.12) continue
      this.rise = hit * lip.height
      this.verticalSpeed = (hit * this.speed * 2 * lip.height) / lip.runup
      airTime = (this.s - lip.s) / this.speed
      takeoff = hit
    }
    if (this.rise > 0) {
      this.rise += this.verticalSpeed * airTime - 4.905 * airTime * airTime
      this.verticalSpeed -= 9.81 * airTime
      this.lift = Math.max(0, this.rise - kicker(this.s, this.x, index))
      this.pitch = Math.atan2(this.verticalSpeed, this.speed)
      if (this.rise <= 0) {
        this.rise = this.lift = this.pitch = 0
        this.landing = 1
      }
    }
    return takeoff
  }
}

export class Run {
  readonly index: number
  readonly stage: (typeof runs)[number]
  readonly blue = new Skier(-1.54)
  readonly orange = new Skier(1.5)
  time = 0
  done = false
  retry = false
  overtaken = false
  braking = 0
  cutin?: Insert
  cutTime = 0
  private insertIndex = 0
  private sprintAt = -1
  private dashAt = -1
  readonly wake: Wake
  ice = 0
  powder = 0
  draft = 0
  momentum = 0
  blocked = 0
  splash = 0
  impact = 0
  pairSide = 0
  passingSide = 0
  private iceSound = false
  private inWake = false
  private blockTarget = 0
  private blockAt = -1
  private nextTimber = 0
  branchHit = -1
  readonly collisions = banks.map(() => ({ at: -1, cleared: false }))
  chasePhase: ChasePhase = 'approach'
  grabTime = 0
  tension = 0
  obstacleTreeS = 0
  releaseTime = 0
  torn = false
  private phaseTime = 0
  private releaseX = 0
  private releaseSledX = 0
  get chase() {
    return this.index === 3
  }
  get last() {
    return this.index === 4
  }
  get racing() {
    return this.index < 3
  }
  get playing() {
    return this.time >= this.startAt
  }
  get startAt() {
    return this.last ? 1.2 : this.chase ? 0.24 : this.index === 0 ? 0.99 : 0.67
  }
  get elapsed() {
    return Math.max(0, this.time - this.startAt)
  }
  get fraction() {
    return clamp(this.blue.s / this.stage.length, 0, 1)
  }
  get delta() {
    return this.orange.finishTime - this.blue.finishTime
  }
  get gap() {
    return this.orange.s - this.blue.s
  }
  get closeness() {
    return 1 - smooth(this.gap, 4, 18)
  }
  get winter() {
    if (!this.last) return this.stage.age
    const throughMist = this.cutin && this.cutTime >= this.cutin.duration - 0.09
    const step = this.insertIndex + (throughMist ? 1 : 0)
    return step === 0 ? 74 : step === 1 ? 24 : 11
  }
  get treeVisibility() {
    if (!this.obstacleTreeS) return 0
    return 1 - smooth(this.obstacleTreeS - this.blue.s, 90, 107)
  }
  get kick() {
    return this.sprintAt < 0 ? 0 : 1 - smooth(this.time - this.sprintAt, 0.07, 0.68)
  }
  private slipAt = 0
  get gripFrame() {
    if (this.chasePhase === 'grabbing') return g.first + (this.grabTime - 0.3) * g.fps
    return this.slipAt + this.releaseTime * g.fps
  }
  get shot() {
    return this.chasePhase === 'white' ? 'white' : gripShot(this.gripFrame)
  }
  get sprintShot() {
    if (this.dashAt < 0) return
    const t = this.time - this.dashAt
    if (t + 1e-8 < timing.flash) return 'sprint_blue'
    if (t + 1e-8 < 2 * timing.flash) return 'sprint_orange'
  }
  get sprintProgress() {
    return (this.time - this.dashAt - (this.sprintShot === 'sprint_orange' ? timing.flash : 0)) / timing.flash
  }
  get forkTime() {
    return (this.gripFrame - g.fork) / g.fps
  }
  get forkView() {
    return Number(this.forkTime >= 0)
  }
  get whiteout() {
    return this.chasePhase === 'white' ? smooth(this.phaseTime, 0, 4 / g.fps) : 0
  }
  get loosen() {
    if (this.chasePhase === 'grab_ready') return smooth(this.phaseTime, 0, 0.26)
    if (this.chasePhase === 'approach') return 0
    return 1 - smooth(this.releaseTime, 0.08, 0.47)
  }
  get contact() {
    if (this.chasePhase === 'grabbing') return smooth(this.gripFrame, 54, g.caught + 2)
    return 0
  }
  constructor(index: number) {
    this.index = index
    this.stage = runs[index]
    this.wake = new Wake(this.stage.length)
    if (this.chase) {
      this.orange.s = 15
      this.orange.x = 0.18
      this.blue.x = -0.57
    }
  }
  tick(dt: number, input: Input, emit: Emit) {
    if (this.done) return
    if (this.cutin) {
      this.cutTime += dt
      if (this.cutTime + 1e-8 >= this.cutin.duration) {
        if (this.cutin.event === 'cutin_old') {
          this.sprintAt = this.time
          this.blue.speed += 1.68
        }
        this.cutin = undefined
        this.insertIndex++
      }
      return
    }
    const before = this.time
    this.time += dt
    const pal = this.orange,
      me = this.blue
    if (before < this.startAt) {
      if (this.last) {
        // Xiaoman pushes off first. His head start is real distance, not a late speed boost.
        const u = Math.min(1, this.time / this.startAt)
        pal.speed = this.stage.pace * u
        const last = pal.s
        pal.s = 0.5 * this.stage.pace * this.startAt * u * u
        this.wake.record(last, pal.x, pal.s, pal.x)
      } else if (this.racing) {
        pal.s = 0.51 * smooth(this.time / this.startAt, 0, 1)
      }
      if (!this.playing) return
      emit('start')
      if (this.last) me.speed = 17.5
      dt = this.elapsed
      if (dt < 1e-8) return
    }
    this.splash = Math.max(0, this.splash - 2.4 * dt)
    this.impact = Math.max(0, this.impact - 2.15 * dt)
    const steer = input.target === undefined ? input.steer : clamp((input.target - me.x) * 0.64, -1, 1)
    me.tuck = damp(me.tuck, +input.tuck, 8, dt)
    if (!this.chase || this.chasePhase === 'approach') {
      const travel = steer * (11.65 - 2 * me.tuck)
      me.lateral = damp(me.lateral, travel, me.lift > 0.08 ? 1.3 : 8.4, dt)
      const limit = halfWidth(me.s, this.index) + (this.index === 2 ? 0.52 : 1.18)
      me.x = clamp(me.x + me.lateral * dt, -limit, limit)
      me.lean = damp(me.lean, me.lateral / 11.65, 8.2, dt)
    }
    if (this.chase) {
      this.pursuit(dt, input, emit)
      return
    }
    this.race(dt, emit)
    if (this.last) {
      // Keep integrating both racers during the final two close-ups.
      if (this.dashAt < 0 && this.stage.length - me.s <= 45) this.dashAt = this.time
      const insert = inserts[this.insertIndex]
      if (insert && this.fraction >= insert.at) {
        this.cutin = insert
        this.cutTime = 0
        emit(insert.event)
      }
    }
    if (this.racing && pal.finishTime && (!me.finishTime || this.delta < 0)) {
      this.done = true
      this.retry = true
      emit('retry_taunt')
    } else if (me.finishTime && pal.finishTime) {
      this.done = true
      emit('line')
    }
  }
  private race(dt: number, emit: Emit) {
    const { blue: me, orange: pal, index: i } = this
    const t = this.elapsed,
      s = me.s,
      pace = this.stage.pace
    const edgeLoss = 3.4 * smooth(Math.abs(me.x) - halfWidth(s, i), -0.16, 1.7)
    const slant = Math.abs(me.lean)
    const gap = this.gap
    const onTrail = i === 2 || this.last
    const alignment = onTrail ? 1 - smooth(Math.abs(me.x - this.wake.at(s)), 0.73, i === 2 ? 1.96 : 1.93) : 0
    const pull =
      alignment *
      (this.last ? smooth(gap, 0.47, 1.75) : smooth(gap, 1.28, 3.32)) *
      (1 - smooth(gap, 11, 20)) *
      (1 - smooth(this.impact, 0, 0.14))
    this.draft = damp(this.draft, pull, 9, dt)
    if (this.draft > 0.57 && !this.inWake) {
      this.inWake = true
      emit('draft')
    }
    if (this.draft < 0.17) this.inWake = false

    let line: number
    if (this.last) {
      // Orange follows his own pace. The wake benefits the pursuing skier
      // until the two draw level and no longer shelter one another.
      const fall = 0.94 * Math.sin(t * 1.18) - 0.57 * Math.sin(t * 1.93)
      pal.speed = pace + fall + 1.12 * smooth(t, 22.6, 24.4)
      const inside = clamp((centre(s - 12, i) + centre(s + 12, i) - 2 * centre(s, i)) * me.x * 0.42, 0, 1)
      const burst = 3.18 * Math.exp(-t / 2.18)
      const room = smooth(gap, 1.68, 6.85)
      const gain = room * (0.045 + 3.25 * this.draft + 1.52 * inside) * smooth(t, 0.5, 2.46)
      const target =
        pace +
        fall -
        1.05 +
        (0.03 + 1.025 * this.draft + burst + gain) * me.tuck -
        0.13 * slant -
        0.094 * edgeLoss
      me.speed = damp(me.speed, target, 3.65, dt)
      line = 3.46 * Math.sin(pal.s * 0.036 + 0.47)
      line = mix(line, 1.28, smooth(pal.s, 292, 323) * (1 - smooth(pal.s, 365, 397)))
    } else {
      const scale = pace / runs[0].pace
      const fall = clamp((-grade(s, i) - 0.205) * 12, -1.02, 1.12)
      pal.speed = damp(
        pal.speed,
        pace +
          scale *
            (2.47 * Math.exp(-t / 2.48) +
              (i === 0 ? 2.2 * (1 - smooth(pal.s, 45, 112)) : 0) +
              0.92 * Math.sin(t * 1.31) -
              0.67 * Math.sin(t * 2.25)),
        1.95,
        dt
      )
      let drive = pace * (0.876 + 0.17 * me.tuck) + fall - 0.39 * slant - edgeLoss
      if (i === 0) {
        const { ice, powder } = bendSurface(s, me.x)
        this.ice = ice
        this.powder = powder
        if (ice > 0.56 && !this.iceSound) {
          this.iceSound = true
          emit('ice')
        }
        if (ice < 0.12) this.iceSound = false
        drive += ice * (3.52 + 1.86 * me.tuck) - powder * 5.46 - 1.01
        line = 1.05 + 1.86 * Math.sin(pal.s * 0.046)
      } else if (i === 1) {
        // Commit to the old line: either side is open once he cuts across.
        const trap = pal.s < 120 ? 16 : 137
        if (pal.s >= trap && this.blockAt !== trap) {
          this.blockAt = trap
          this.blockTarget = clamp(me.x, -6.55, 6.55)
        }
        const cutting = smooth(pal.s, trap, trap + 14) * (1 - smooth(pal.s, trap + 47, trap + 65))
        line = mix(1.4 + 1.68 * Math.sin(pal.s * 0.045), this.blockTarget, cutting)
        const checked =
          cutting *
          smooth(gap, 0.1, 1.85) *
          (1 - smooth(gap, 5, 11)) *
          (1 - smooth(Math.abs(me.x - pal.x), 0.74, 2.3))
        if (this.blocked < 0.48 && checked >= 0.48) emit('block')
        this.blocked = checked
        drive -= 0.765 + 5.71 * checked
        if (me.lift > 0.03) drive += 5.61
      } else {
        line = nightLine(pal.s + 5)
        this.momentum = damp(this.momentum, this.draft * me.tuck, this.draft > 0.27 ? 0.4 : 0.115, dt)
        const exit = outside(s, me.x)
        drive +=
          -1.89 -
          12.73 * this.impact +
          (3.05 * this.draft + 1.46 * this.momentum) * smooth(gap, 1.68, 5.72) +
          exit * (2.48 + this.momentum * 4.65) +
          this.momentum * 2.03 * smooth(s, 211, 247)
        const log = timber[this.nextTimber]
        if (log && s + me.speed * dt >= log.s - 1.1) {
          this.nextTimber++
          if ((me.x - log.tip) * log.side > -0.4) {
            this.branchHit = log.s
            this.momentum = 0
            me.speed *= 0.6
            me.lateral = -log.side * 5
            this.impact = 1
            emit('brush')
          }
        }
      }
      me.speed = damp(me.speed, drive, 1.88, dt)
    }
    this.steerRival(dt, line)
    const start = pal.s
    pal.advance(dt, t, i)
    this.wake.record(start, pal.x - pal.lateral * dt, pal.s, pal.x)
    const takeoff = me.advance(dt, t, i)
    if (takeoff) {
      if (i === 1) me.speed += takeoff * 1.65
      emit('launch')
      if (this.last && s < memoryJumps[1].s && me.s >= memoryJumps[1].s && this.gap < 5) {
        this.pairSide = pal.x >= me.x ? 1 : -1
        me.speed += 2.35
        emit('paired')
      }
    }
    if (me.landing === 1) {
      this.pairSide = 0
      emit('land')
    }
    if (this.racing && !this.overtaken && this.gap < 0) {
      this.overtaken = true
      this.splash = 1
      this.passingSide = Math.sign(pal.x - me.x)
      emit('pass')
    }
  }
  private steerRival(dt: number, line: number) {
    const me = this.blue,
      pal = this.orange
    const gap = Math.abs(this.gap)
    const clearance = 1 - smooth(gap, 0.65, this.index === 0 ? 6.7 : 1.98)
    const side = pal.x >= me.x ? 1 : -1
    const room = clearance * 1.86
    const old = pal.x
    if (this.index === 0)
      line = mix(line, me.x + side * 1.83, smooth(me.s, 54, 96) * (1 - smooth(gap, 2.5, 7)))
    if (this.overtaken && this.index === 1 && this.gap < 0) {
      line = mix(line, me.x + this.passingSide * 2.48, 1 - smooth(gap, 3.1, 6.4))
    }
    const aim = !this.last && (line - me.x) * side < room ? me.x + side * room : line
    const bound = halfWidth(pal.s, this.index) - 0.29
    pal.x = old + clamp(damp(old, clamp(aim, -bound, bound), 5.53, dt) - old, -dt * 9.76, dt * 9.76)
    // During the shared jump hold the take-off order, even if steering
    // crosses the rival's track. Ground steering resumes on landing.
    if (this.pairSide) {
      const side = this.pairSide
      if ((pal.x - me.x) * side < 0.8) me.x = pal.x - 0.8 * side
    } else if (this.last && clearance > 0 && (pal.x - me.x) * side < 1.13 * clearance)
      me.x = pal.x - side * 1.13 * clearance
    else if ((pal.x - me.x) * side < 1.13 * clearance && clearance > 0) {
      pal.x = clamp(me.x + side * 1.13 * clearance, -bound - 0.46, bound + 0.46)
      me.x = pal.x - side * 1.13 * clearance
    }
    pal.lateral = (pal.x - old) / dt
    pal.lean = damp(pal.lean, clamp(pal.lateral / 10, -1, 1), 6, dt)
    pal.tuck = damp(pal.tuck, 0.57 + 0.36 * Math.sin(this.elapsed * 1.94), 4, dt)
  }
  brake(dt: number) {
    this.braking += dt
    const pal = this.orange
    pal.speed = damp(pal.speed, 0, 4.8, dt)
    pal.s += pal.speed * dt
    pal.lean = -Math.sin(Math.PI * smooth(this.braking, 0, 0.82)) * 0.94
    pal.tuck = damp(pal.tuck, 0, 5, dt)
  }
  private pursuit(dt: number, input: Input, emit: Emit) {
    const held = input.grab
    const me = this.blue,
      sled = this.orange
    this.phaseTime += dt
    const oldX = sled.x
    switch (this.chasePhase) {
      case 'approach': {
        const t = this.elapsed
        const guide = smooth(t, 5.05, 7.78)
        sled.speed = damp(sled.speed, 18.46 + 1.35 * Math.sin(t * 0.62) - guide * 3.92, 1.21, dt)
        sled.s += sled.speed * dt
        sled.x = sledLine(sled.s)
        const cutCorner =
          smooth(Math.abs(me.x), 1.4, 3.1) * (me.x * Math.sin(((me.s - 18) * Math.PI) / 42) < 0 ? 1 : 0)
        me.speed = damp(me.speed, 18.52 + 2.45 * me.tuck + guide * 2.14 + cutCorner * 0.61, 1.36, dt)
        me.s += me.speed * dt
        for (let n = 0; n < banks.length; n++) {
          const bank = banks[n],
            mark = this.collisions[n]
          if (mark.at < 0 && sled.s >= bank.s) {
            mark.at = this.time
            emit('shatter')
          }
          if (!mark.cleared && mark.at >= 0 && me.s >= bank.s) {
            mark.cleared = true
            if (Math.abs(me.x - debrisCenter(bank.side, this.time - mark.at)) < 2.29) {
              this.impact = 1
              me.speed *= 0.73
              emit('brush')
            } else emit('dodge')
          }
        }
        me.x = mix(me.x, sled.x - 0.42, guide * dt * 9.5)
        me.lean *= 1 - guide * 0.75
        if (this.gap < 3.2 && Math.abs(me.x - sled.x) < 1.8) {
          this.chasePhase = 'grab_ready'
          this.phaseTime = 0
          emit('grab_ready')
        }
        break
      }
      case 'grab_ready': {
        // Let the player reach out, even if they need time to find the button.
        sled.speed = damp(sled.speed, 11, 1.68, dt)
        sled.s += sled.speed * dt
        me.s = damp(me.s + sled.speed * dt, sled.s - 2.48, 6, dt)
        me.x = damp(me.x, sled.x - 0.55, 7, dt)
        me.speed = sled.speed
        me.lean = damp(me.lean, 0, 8, dt)
        me.lateral = 0
        if (held && this.phaseTime >= 0.26) {
          this.obstacleTreeS = me.s + downhill.tree
          this.chasePhase = 'grabbing'
          this.phaseTime = 0
          emit('grabbing')
        }
        break
      }
      case 'grabbing': {
        this.grabTime += dt
        // He digs his edges in, then the weight of the sled takes over again.
        const brake = smooth(this.grabTime, 0.27, 1.36) * (1 - smooth(this.grabTime, 1.36, 2.34))
        me.speed = sled.speed = damp(sled.speed, 21.5 - 0.89 * brake, 9.8, dt)
        sled.s += sled.speed * dt
        me.s = damp(me.s + me.speed * dt, sled.s - 2.21, 12, dt)
        sled.x = damp(sled.x, 0.31 + 0.15 * Math.sin(this.grabTime * 6), 6, dt)
        me.x = damp(me.x, sled.x - 0.61, 11, dt)
        const remaining = this.obstacleTreeS - me.s
        const threat = clamp((94 - remaining) / (94 - downhill.tear), 0, 1)
        this.tension =
          0.12 * smooth(this.grabTime, 0, 1.82) + (0.88 * (Math.exp(threat * 2.3) - 1)) / Math.expm1(2.3)
        if (!held || remaining <= downhill.tear) {
          // A player who lets go earlier sees the fingers release immediately.
          // Never cut backwards to replay an action that already happened.
          this.slipAt =
            held || this.gripFrame < g.caught ? g.empty : clamp(this.gripFrame, g.unclasp, g.empty)
          this.torn = held
          this.releaseX = me.x
          this.releaseSledX = sled.x
          this.chasePhase = 'released'
          this.phaseTime = 0
          emit(held ? 'torn' : 'release')
        }
        break
      }
      case 'released':
      case 'white': {
        this.releaseTime += dt
        const u = Math.max(0, (this.gripFrame - g.empty) / g.fps)
        const distance = this.obstacleTreeS - me.s
        // A suspended instant on the open hand; resume real downhill
        // motion for the one-second pass, even if the tree is still far off.
        const clock = dt * (this.forkTime < 0 ? 0.13 : 0.63 + 0.37 * smooth(Math.abs(distance), 8, 24))
        me.speed = damp(me.speed, this.torn ? 18.6 : 22.5, 3.7, dt)
        sled.speed = damp(sled.speed, this.torn ? 23.2 : 23.04, 2.8, dt)
        me.s += me.speed * clock
        sled.s += sled.speed * clock
        const shift = 0.19 * clamp(u / 0.81, 0, 1) + 0.81 * smooth(u, 0, 0.81)
        const past = smooth(-distance, 0, 12)
        me.x = mix(this.releaseX, 4.21 + past * 0.63, shift)
        sled.x = mix(this.releaseSledX, -4.76 - past * 0.89, shift)
        me.lean = (this.torn ? 0.99 : 0.81) * smooth(u, 0, 0.17) * (1 - smooth(u, 0.21, 1.2))
        me.lateral = me.lean * 9.2
        this.tension = Math.max(0, this.tension - dt * 2.7)
        if (this.chasePhase === 'released' && me.s >= this.obstacleTreeS + 4.1) {
          this.chasePhase = 'white'
          this.phaseTime = 0
          emit('white')
        }
        if (this.chasePhase === 'white' && this.phaseTime + 1e-8 >= timing.white) {
          this.done = true
          emit('memory')
        }
        break
      }
    }
    sled.lateral = (sled.x - oldX) / dt
  }
}

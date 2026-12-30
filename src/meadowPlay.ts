import { clamp, damp, mix, smooth } from './course.ts'
import type { GhostTape } from './memories.ts'
import { gesture, TrailPartner, TrailRecorder } from './starlightTape.ts'
import { Run, type Change } from './race.ts'
import { StarlightDirector } from './starlightDirector.ts'
import { launchPelt, movePelt, type Pelt } from './snowball.ts'
import { FieldSkier } from './fieldSkier.ts'
import {
  actAt,
  auroraRings,
  ringOffset,
  ringRadius,
  starlightCliffs,
  iceCave,
  towerS,
  type StarlightCliff,
  snowBarrier,
  slingLead,
  slingTarget,
  buildScenicLamps,
  breakaway,
  bridgeTile,
  bridgeHalf,
  buildRollers,
  baseHeight,
  skyways,
  skyHeight,
  skyOffset,
  ramps,
  finishLine,
  groundY,
  lakeIceAt,
  scenicJumps,
  starGates,
  trackCenter,
  trackHalf,
  trackSlopeX,
  trainCrossing,
  villageStart,
  type ScenicLamp
} from './starlightCourse.ts'

export type MeadowCue =
  | Change
  | 'winter_wave'
  | 'winter_carve'
  | 'winter_arch'
  | 'winter_ice'
  | 'ice_fall'
  | 'ice_touch'
  | 'clock_toll'
  | 'big_stomp'
  | 'air_spin'
  | 'bell_ring'
  | 'ice_chime'
  | 'high_five'
  | 'zone_lit'
  | 'festival'
  | 'snowball_throw'
  | 'snowball_hit'
  | 'train'
  | 'aurora_burst'
  | 'slingshot_launch'
  | 'ice_bump'
  | 'rope_rescue'
  | 'snowball_save'
  | 'snowball_push'
  | 'wrap'
  | 'break_free'
  | 'tile_crack'
  | 'charge'
  | 'sky_ring'

export type MeadowAction = (event: MeadowCue, body: Run, pan?: number, weight?: number) => void

export interface PlayerInput {
  steer: number
  tuck: boolean
  pressed?: boolean
  released?: boolean
  action?: boolean
}

export interface DualInput {
  blue: PlayerInput
  orange: PlayerInput
}

export interface LampState extends ScenicLamp {
  lit: boolean
  litAt: number
  byRibbon: boolean
}

export interface HighFiveBurst {
  at: number
  x: number
  y: number
  z: number
}

function distPointToSegment2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax,
    dz = bz - az
  const lenSq = dx * dx + dz * dz
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az)
  const u = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1)
  return Math.hypot(px - (ax + dx * u), pz - (az + dz * u))
}

interface Pulse {
  press: boolean
  jump: boolean
  action: boolean
}
function latch(pulse: Pulse, input: PlayerInput) {
  pulse.press ||= !!input.pressed
  pulse.jump ||= !!input.released
  pulse.action ||= !!input.action
}
const gravity = 9.81
const ribbonReach = 15
const pullSpan = 10.5
const pullWindow = 1.2
const straightenWindow = 0.65
const tOfFlight = (vy: number, rise: number) => (vy + Math.sqrt(vy * vy + 2 * gravity * rise)) / gravity

export class MeadowPlay {
  readonly run = new Run(1)
  readonly chuan = new FieldSkier(1, this.run.blue, -villageStart.offset)
  readonly xiao = new FieldSkier(-1, this.run.orange, villageStart.offset)
  readonly pair = [this.chuan, this.xiao]
  readonly lamps: LampState[] = buildScenicLamps().map((l) => ({
    ...l,
    lit: false,
    litAt: -100,
    byRibbon: false
  }))
  readonly gatesLit = starGates.map(() => false)
  readonly pelts: Pelt[] = []
  readonly rollers = buildRollers()
  readonly crackedAt = new Float64Array(breakaway.count)
  readonly upperLights = skyways.map((way) => way.nodes.map(() => -100))
  readonly golden = skyways.flatMap((way) =>
    way.nodes.map(() => ({ s: -100, offset: 0, side: 0, at: -100, wide: false }))
  )
  readonly director = new StarlightDirector()
  readonly action: MeadowAction
  readonly highFive: HighFiveBurst = { at: -100, x: 0, y: 0, z: 0 }
  readonly replay?: TrailPartner
  private readonly recorder = new TrailRecorder()
  private completeRoute = true
  private covered = false
  private shieldUntil = -10
  get postcardTape() {
    return this.completeRoute ? this.recorder.tape : undefined
  }
  get recordingSkier() {
    return this.replay ? (this.replay.tape.orange ? this.xiao : this.chuan) : undefined
  }
  get player() {
    return this.recordingSkier === this.chuan ? this.xiao : this.chuan
  }
  get companion() {
    return this.player === this.chuan ? this.xiao : this.chuan
  }
  get fullView() {
    return this.soloAssist || !!this.replay
  }
  get approachingSkyway() {
    if (!this.ribbonActive || !this.chuan.skiing || !this.xiao.skiing) return false
    for (const way of skyways) {
      for (const f of this.pair) {
        const lead = way.start - f.s
        if (f !== this.recordingSkier && lead > 0 && lead <= slingLead) return true
      }
    }
    return false
  }
  soloAssist = false
  litCount = 0
  syncedJumps = 0
  get snowballHits() {
    return this.director.snowHits
  }
  ribbonActive = true
  ribbonSpan = 6.5
  ribbonStrength = 1
  charge = 0
  tension = 0
  banner = ''
  bannerUntil = -100
  finishedAt = -100
  trainAt = -100
  private currentActName = ''
  private remainder = 0
  private readonly pendingBlue = { press: false, jump: false, action: false }
  private readonly pendingOrange = { press: false, jump: false, action: false }
  private noteIndex = 0
  private nextRail = 0
  private closeAt = -10
  private straightenAt = -1
  private loaded = 0
  private lastSyncedAt = -10
  private lastLaunchBlue = -10
  private lastLaunchOrange = -10
  private lastCrack = -1
  private lastSling = -100
  private lastIce = -100
  private shownTurn = false
  private shownSling = false
  private trainBoost = false

  constructor(action: MeadowAction, tape?: GhostTape) {
    this.action = action
    if (tape) this.replay = new TrailPartner(tape)
    this.restart()
  }

  restart() {
    this.run.time = this.litCount = this.syncedJumps = this.noteIndex = 0
    this.pelts.length = 0
    this.gatesLit.fill(false)
    this.lamps.forEach((l) => {
      l.lit = l.byRibbon = false
      l.litAt = -100
    })
    this.rollers.forEach((ball) => {
      ball.s = ball.origin
      ball.active = ball.consumed = false
      ball.angle = 0
    })
    this.crackedAt.fill(Infinity)
    this.upperLights.forEach((row) => row.fill(-100))
    this.golden.forEach((g) => {
      g.s = g.at = -100
    })
    this.nextRail = 0
    this.finishedAt = this.highFive.at = this.trainAt = this.lastSling = this.lastIce = -100
    this.lastCrack = -1
    this.lastLaunchBlue = this.lastLaunchOrange = this.lastSyncedAt = -10
    this.currentActName = actAt(villageStart.s).name
    this.shownTurn = this.shownSling = this.trainBoost = false
    Object.assign(this.director, new StarlightDirector())
    this.remainder = 0
    this.bannerUntil = -1
    this.resetControls()
    this.place(this.chuan, villageStart.s, -villageStart.offset)
    this.place(this.xiao, villageStart.s, villageStart.offset)
    this.ribbonStrength = 1
    this.covered = false
    this.shieldUntil = -10
    this.completeRoute = true
    this.replay?.reset()
    this.recorder.reset(this.player)
    this.ribbon(0)
  }

  private place(f: FieldSkier, s: number, offset: number) {
    Object.assign(f, new FieldSkier(f.side, f.pose, offset))
    f.s = f.pose.s = s
    f.x = trackCenter(s) + offset
    f.z = -s
    f.y = f.ground = groundY(s, f.x)
    Object.assign(f.pose, {
      x: offset,
      speed: 19.5,
      lean: 0,
      lateral: 0,
      tuck: 0,
      landing: 0,
      stomp: 0,
      airTime: 0,
      airDuration: 0,
      launchS: 0,
      lift: 0,
      spin: 0,
      trick: 0,
      pitch: 0,
      pop: false
    })
  }

  get progressS() {
    return (this.chuan.s + this.xiao.s) / 2
  }
  get totalLamps() {
    return this.lamps.length
  }
  get finished() {
    return this.finishedAt >= 0
  }
  get rescued() {
    return this.run.time - this.director.ropeAt < 1.12
  }
  get saluting() {
    return this.run.time - this.director.finaleAt < 1.18
  }
  get mergedView() {
    return this.finished || this.rescued || this.saluting
  }
  get nearby() {
    return actAt(this.progressS).name
  }
  get wonder() {
    return this.director.wonder
  }
  get pushedPartnerBall() {
    return this.director.pushes
  }
  get engineS() {
    // Distance along the railway. The bend takes the locomotive across
    // the skier's line just before the pair reaches the middle of the gorge.
    return this.progressS + 24
  }
  private announce(text: string, seconds = 1.65) {
    this.banner = text
    this.bannerUntil = this.run.time + seconds
  }

  toggleSoloAssist() {
    this.soloAssist = !this.soloAssist
    this.resetControls()
    this.announce(this.soloAssist ? '小满，跟上！' : '一起滑！')
    return this.soloAssist
  }
  jumpToAct(i: number) {
    this.restart()
    this.completeRoute = i === 0
    // Enter on the approach so a chapter jump never skips its main leap.
    const s = i === 0 ? villageStart.s : starlightCliffs[i].s - 66
    this.place(this.chuan, s, -villageStart.offset)
    this.place(this.xiao, s, villageStart.offset)
    this.currentActName = actAt(s).name
    this.announce(this.currentActName)
  }

  resetControls() {
    this.chuan.slingUntil = this.xiao.slingUntil = -1
    this.chuan.charge = this.xiao.charge = this.charge = this.tension = this.loaded = 0
    this.closeAt = -100
    this.straightenAt = -1
    this.clearPulses()
  }

  private clearPulses() {
    const a = this.pendingBlue,
      b = this.pendingOrange
    a.press = a.jump = a.action = b.press = b.jump = b.action = false
  }

  private accompany(input: PlayerInput, guest: PlayerInput): PlayerInput {
    if (!this.soloAssist || guest.steer || guest.tuck || guest.released || guest.action) return guest
    const { chuan: a, xiao: b } = this
    const gap = a.s - b.s
    const side = b.offset > a.offset ? 1 : -1
    const jump = starlightCliffs.some((c) => a.s >= c.s - 39 && a.s < c.s + c.span)
    const staging = b.s > 1845 && b.s < 1922
    const aim = clamp(a.offset + side * (jump || staging ? 1.54 : 5.7), -13, 13)
    let steer = clamp((aim - b.offset) * 0.38, -1, 1)
    let tuck = input.tuck
    if (a.state === 'snowball') {
      steer = clamp((a.offset - b.offset - b.vx * 0.12) * 0.51, -1, 1)
      tuck = gap > 0
    } else if (b.state === 'snowball') {
      steer = Math.cos(this.run.time * 12) > 0 ? 1 : -1
    } else if (a.s > 290 && a.s < 427 && (a.upper === 0 || a.flyingTo === 0)) {
      steer = clamp((7.5 - b.offset) * 0.38, -1, 1)
    } else if (a.s > 560 && a.s < 790 && a.steeredS > 510) {
      // Keep the far gate open until Chuan has cleared his own. Aim
      // inside after the crossing so a real inward turn reunites them.
      const line = this.gatesLit[0] && this.gatesLit[1] ? 1.6 : 10
      steer = clamp((line - b.offset) * 0.35 - b.vx * 0.08, -1, 1)
    } else if (a.s > 1008 && b.s < 1215 && a.steeredS > 937) {
      steer = clamp((9.3 - b.offset) * 0.38, -1, 1)
    } else if (b.s > 1400 && b.s < 1837 && a.steeredS > 1365 && a.flyingTo < 0 && a.upper < 0) {
      steer = clamp((ringOffset - b.offset) * 0.38, -1, 1)
    } else if (a.slingUntil >= this.run.time && input.tuck) {
      // Keep the anchor on its edge when the guest releases steer first.
      steer = side * 0.58
      tuck = false
    } else if (Math.abs(input.steer) > 0.4 && this.ribbonActive) {
      // Match a held carve, or stay inside and give the faster outside ski an anchor.
      const outside = input.steer * side < -0.55 && input.tuck && !jump
      steer = outside ? side : input.steer
      if (outside) tuck = false
    } else if (this.charge > 0.4 || this.straightenAt >= 0) {
      steer = 0
    }
    if (gap > 5) tuck = true
    return {
      steer,
      tuck,
      pressed: input.pressed,
      released: input.released && Math.abs(gap) < 8 && this.tension < 0.75
    }
  }

  tick(dt: number, input: DualInput) {
    const b = this.player === this.chuan ? input.blue : input.orange
    const o = this.player === this.xiao ? input.blue : this.accompany(b, input.orange)
    latch(this.pendingBlue, b)
    latch(this.pendingOrange, o)
    this.remainder += dt
    const step = 1 / 120
    while (this.remainder + 1e-9 >= step) {
      this.advance(step, b, o)
      this.clearPulses()
      this.remainder -= step
    }
  }

  private ribbon(dt: number) {
    const { chuan: a, xiao: b } = this
    this.ribbonSpan = Math.hypot(a.x - b.x, a.s - b.s, a.y - b.y)
    const stretched = Math.max(a.slingUntil, b.slingUntil) >= this.run.time - dt - 1e-8
    this.ribbonActive = !this.finished && this.ribbonSpan <= (stretched ? 19 : ribbonReach)
    const tight = a.state === 'rescue' || b.state === 'rescue'
    const intensity = tight
      ? 1
      : this.ribbonActive
        ? stretched
          ? 1
          : 1 - 0.51 * smooth(this.ribbonSpan, 13, 15)
        : 0
    this.ribbonStrength = damp(this.ribbonStrength, intensity, 10, dt)
  }

  private teamwork(dt: number, first: PlayerInput, second: PlayerInput) {
    const { chuan: a, xiao: b } = this,
      t = this.run.time
    // The anchor may cross the low canyon kicker before the 1.2 s
    // release window closes. Honour the tension earned on the ground.
    const held =
      (a.skiing && a.slingUntil >= t - dt - 1e-8 && b.airborne) ||
      (b.skiing && b.slingUntil >= t - dt - 1e-8 && a.airborne)
    if (!this.ribbonActive || (!held && (!a.skiing || !b.skiing)) || this.progressS > finishLine - 30) {
      a.slingUntil = b.slingUntil = -1
      this.loaded = this.charge = this.tension = 0
      this.straightenAt = -1
      this.closeAt = -100
      return
    }
    const aa = Math.abs(a.pose.lean),
      bb = Math.abs(b.pose.lean)
    if (a.pose.lean * b.pose.lean > 0.36 && this.straightenAt < 0) {
      const wasReady = this.loaded >= 0.55
      this.loaded += dt
      if (!wasReady && this.loaded >= 0.55) this.action('charge', this.run)
    } else if (this.loaded >= 0.55) {
      if (this.straightenAt < 0 && Math.min(aa, bb) < 0.25) this.straightenAt = t
      if (
        (this.straightenAt >= 0 && t - this.straightenAt > straightenWindow + 1e-8) ||
        a.pose.lean * b.pose.lean < -0.1
      )
        this.loaded = 0
      else if (Math.max(aa, bb) < 0.25) {
        this.aurora()
        this.loaded = 0
      }
    } else this.loaded = 0
    if (this.loaded === 0) this.straightenAt = -1
    this.charge = Math.min(1, this.loaded / 0.55)
    // Remember who actually pulled. A player may let go of the direction
    // key before lifting their thumb off tuck, including on touch screens.
    if (this.ribbonSpan < pullSpan || t - this.lastSling < 1.6) {
      if (this.ribbonSpan < pullSpan) this.closeAt = t
      a.slingUntil = b.slingUntil = -1
      this.tension = 0
      return
    }
    if (!held && t - this.closeAt <= pullWindow) {
      this.primeSling(a, b, first, second)
      this.primeSling(b, a, second, first)
    }
    this.tension = +(Math.max(a.slingUntil, b.slingUntil) >= t)
    // Read input at the beginning of this step: a release on the last
    // visibly charged frame still belongs to that frame.
    if (a.skiing && a.slingUntil >= t - dt - 1e-8) this.trySling(a, b, first, this.pendingBlue)
    if (this.lastSling !== t && b.skiing && b.slingUntil >= t - dt - 1e-8)
      this.trySling(b, a, second, this.pendingOrange)
  }

  private aurora() {
    const { director: d, chuan: a, xiao: b } = this
    const t = this.run.time
    for (const skier of this.pair)
      if (skier !== this.recordingSkier) skier.pose.speed = Math.min(39, skier.pose.speed + 7.2)
    d.burst(t, this.progressS, (a.x + b.x) * 0.5)
    for (const l of this.lamps)
      if (!l.lit && Math.hypot(l.s - d.burstS, l.x - d.burstX) <= 18) this.lightLamp(l, t, true)
    this.action('aurora_burst', this.run)
  }

  private primeSling(f: FieldSkier, anchor: FieldSkier, input: PlayerInput, other: PlayerInput) {
    if (f === this.recordingSkier || f.slingUntil >= 0 || f.charge < 0.12) return
    const side = Math.sign(f.offset - anchor.offset)
    const outward = side * f.vx > 0.5 || side * input.steer > 0.18
    const faster = f.pose.speed - anchor.pose.speed >= 2.5
    const braced =
      anchor === this.recordingSkier ? this.replay!.anchor : Math.abs(anchor.pose.lean) > 0.5 && !other.tuck
    if (outward || faster || braced) f.slingUntil = this.run.time + pullWindow
  }

  private trySling(f: FieldSkier, anchor: FieldSkier, input: PlayerInput, pulse: Pulse) {
    const ramp =
      input.tuck &&
      scenicJumps.some(
        (j) =>
          f.s < j.s &&
          f.s + f.pose.speed / 120 >= j.s &&
          f.offset >= j.minOff &&
          f.offset <= j.maxOff &&
          (j.boostOnly === undefined || this.gatesLit[j.boostOnly])
      )
    if (pulse.jump || ramp) this.sling(f, anchor)
  }

  private sling(f: FieldSkier, anchor: FieldSkier) {
    const t = (this.lastSling = this.run.time)
    f.slingUntil = anchor.slingUntil = -1
    this.tension = 0
    f.slung = true
    f.flyingTo = slingTarget(f.s)
    if (f !== this.recordingSkier) {
      f.pose.speed = Math.min(39, f.pose.speed + 5.5)
      this.launch(f, 7.36 + 8.8, true)
    }
    if (anchor !== this.recordingSkier) {
      anchor.kick(3, t + 1.1)
      anchor.pose.speed = Math.min(39, anchor.pose.speed + 3)
      anchor.vx *= 0.2
    }
    anchor.lending = true
    anchor.reaching = Math.sign(f.offset - anchor.offset)
    this.director.soar(t, f.s)
    this.action('slingshot_launch', this.run, f.side > 0 ? -0.42 : 0.42)
  }

  private playback(f: FieldSkier, trail: TrailPartner, dt: number) {
    const oldS = f.s,
      heading = f.heading,
      oldState = f.state,
      air = f.airborne
    const t = this.run.time
    const flags = trail.place(t, f)
    if (Math.abs(f.pose.lean) > 0.25) f.steeredS = f.s
    f.heading = damp(heading, f.heading, 10, dt)
    f.powder = Math.max(0, f.powder - dt * 1.15)
    f.reaching = damp(f.reaching, 0, 3, dt)
    f.pushing = Math.max(0, f.pushing - 1.7 * dt)
    f.pose.landing = Math.max(0, f.pose.landing - 3 * dt)
    f.tap = f.side * Math.sin(Math.PI * clamp((t - f.thrownAt) / 0.48, 0, 1))
    if (f.wrapped) {
      if (!this.covered && f.state === 'snowball' && t < this.shieldUntil) {
        this.covered = true
        this.director.saves++
        f.freeAt = t
        this.action('snowball_save', this.run)
      }
      if (this.covered) f.state = 'ski'
      else if (f.state !== oldState) {
        this.director.tumbles++
        this.director.mishapAt = f.stateAt = t
        this.action('wrap', this.run, -0.5 * f.side)
        const drift = this.rollers.find(
          (r) => !r.consumed && Math.abs(r.s - f.s) < 8 && Math.abs(r.offset - f.offset) < 3
        )
        if (drift) drift.consumed = true
      }
    } else {
      this.covered = false
      if (oldState === 'snowball' || oldState === 'snowman') {
        f.freeAt = t
        this.action('break_free', this.run)
      }
    }
    if (f.state === 'rescue' && oldState !== 'rescue') {
      f.stateAt = this.director.ropeAt = t
      this.director.ropeSide = f.offset < this.player.offset ? -1 : 1
      this.director.caught = f.side
      this.director.rescues++
      this.director.add(0.1)
      this.action('rope_rescue', this.run)
    }
    if (f.state === 'rescue') this.reach(f, this.player)
    if (f.airborne && !air) {
      f.pose.launchS = f.s
      this.takeoff(f)
    } else if (air && !f.airborne) {
      f.pose.landing = 1
      f.pose.spin = f.spinSide = 0
      if (f.landedAt === t && f.pose.tuck > 0.5) {
        f.stompAt = t
        f.stompX = f.x
        f.stompS = f.s
      }
      f.slung = false
      f.flyingTo = -1
    }
    if (f.cliff) this.turn(f, f.pose.lean)
    if (flags & gesture.throw) this.throwSnowball(f, this.player, t)
    if (flags & gesture.sling) {
      if (this.ribbonActive) this.sling(f, this.player)
      else f.flyingTo = slingTarget(f.s)
    }
    if (flags & gesture.five && !f.cliff && this.ribbonSpan < 8 && t - this.highFive.at > 1.3) this.five()
    if (f.upper >= 0 || f.flyingTo >= 0) this.sweepSky(f, this.player, oldS)
  }

  private advance(dt: number, inBlue: PlayerInput, inOrange: PlayerInput) {
    const { chuan: a, xiao: b, run, director: d } = this
    const t = (run.time += dt)
    const ghost = this.recordingSkier
    if (this.replay && ghost) this.playback(ghost, this.replay, dt)
    this.ribbon(dt)
    if (a !== ghost && Math.abs(inBlue.steer) > 0.18) a.steeredS = a.s
    if (b !== ghost && Math.abs(inOrange.steer) > 0.18) b.steeredS = b.s
    this.teamwork(dt, inBlue, inOrange)
    if (a !== ghost) this.stepSkier(a, b, dt, inBlue, this.pendingBlue)
    if (b !== ghost) this.stepSkier(b, a, dt, inOrange, this.pendingOrange)
    this.contact()
    this.powderBalls(dt)
    this.thinIce()
    if (a !== ghost && this.pendingBlue.action && !this.finished) this.throwSnowball(a, b, t)
    if (b !== ghost && this.pendingOrange.action && !this.finished) this.throwSnowball(b, a, t)
    this.stepPelts(dt, t)
    this.ribbon(0)

    for (const lamp of this.lamps) {
      if (lamp.lit || Math.min(Math.abs(lamp.s - a.s), Math.abs(lamp.s - b.s)) > 17) continue
      const swept = this.ribbonActive && distPointToSegment2D(lamp.x, lamp.z, a.x, a.z, b.x, b.z) < 2.9
      if (
        swept ||
        Math.hypot(lamp.x - a.x, lamp.z - a.z) < 3.4 ||
        Math.hypot(lamp.x - b.x, lamp.z - b.z) < 3.4
      )
        this.lightLamp(lamp, t, swept)
    }
    for (const g of starGates) {
      if (this.gatesLit[g.id]) continue
      const rider = g.side > 0 ? a : b
      if (Math.abs(rider.s - g.s) < 3.8 && Math.abs(rider.offset - g.offset) <= g.half) {
        this.gatesLit[g.id] = true
        const partner = g.side > 0 ? b : a
        partner.boost = Math.max(partner.boost, 3.6)
        d.gateAt = t
        d.add(0.051)
        this.action('zone_lit', run, g.side > 0 ? -0.35 : 0.35, 0.85)
        if (g.id < 2 && this.gatesLit[0] && this.gatesLit[1]) this.announce('往中间靠，一起追鹿！', 2.3)
        else if (g.id >= 2) this.announce('搭档走金色雪道，一起飞！', 2.3)
        else this.announce(g.label)
      }
    }

    this.pairMoments()
    if (d.tollAt < 0 && this.progressS >= towerS - 19 && this.progressS < towerS + 15) {
      d.tollAt = t
      d.owlS = this.progressS
      this.action('clock_toll', run, -0.64)
    }
    if (this.trainAt < 0 && this.progressS >= trainCrossing.s - 36 && this.progressS < trainCrossing.s + 20) {
      this.trainAt = t
      this.action('train', run)
    }
    if (a.airborne && b.airborne && this.ribbonSpan < 15) {
      d.highestPair = Math.max(d.highestPair, Math.min(a.pose.lift, b.pose.lift))
      if (
        a.cliff &&
        a.cliff === b.cliff &&
        d.cliffFiveId !== a.cliff.id &&
        Math.abs(a.cliffAt - b.cliffAt) <= 0.95 &&
        this.ribbonSpan < 5.5 &&
        Math.min(a.pose.lift, b.pose.lift) > 7 &&
        Math.min(a.pose.airTime, b.pose.airTime) >= 0.42
      ) {
        d.cliffFiveAt = t
        d.cliffFiveId = a.cliff.id
        // There is no release bit on an old trail. Ordinary high fives
        // still play, but a photo of a deliberate duet needs two releases.
        if (
          a.cliff.id === 5 &&
          Math.min(a.releaseAt, b.releaseAt) > 0 &&
          Math.abs(a.releaseAt - b.releaseAt) <= 0.65
        ) {
          d.finaleAt = t
          d.gloveSide = b.x >= a.x ? 1 : -1
          this.announce('这一下，拍到了！')
          this.action('festival', run)
        }
        d.add(0.12)
        this.five()
      } else if (
        !a.cliff &&
        !b.cliff &&
        t - this.highFive.at > 2 &&
        this.ribbonSpan < 4.5 &&
        Math.min(a.pose.lift, b.pose.lift) > 1.2
      )
        this.five()
    }

    if (!this.shownSling && this.progressS > 224 && this.progressS < 282 && !d.throws) {
      this.shownSling = true
      this.announce('上屋顶！俯身往外拉，变金松手', 2.55)
    } else if (!this.shownTurn && this.progressS >= 502 && this.progressS < 530) {
      this.shownTurn = true
      this.announce('一起压弯，变金就回正！', 2.15)
    }
    const act = actAt(this.progressS)
    if (this.currentActName !== act.name) {
      this.currentActName = act.name
      if (!this.finished && t > this.bannerUntil) this.announce(act.name)
    }
    if (d.trainLitAt >= 0 && t - d.trainLitAt < 0.7 && !this.finished) {
      const lower = a.upper < 0 ? a : b
      if (lower.s < snowBarrier + 1) lower.powder = Math.max(lower.powder, 0.15)
    }
    if (!this.finished && a.s >= finishLine && b.s >= finishLine) {
      this.finishedAt = t
      this.bannerUntil = -1
      this.action('festival', run)
    }
    if (this.completeRoute) {
      const f = this.player
      const input = f === a ? inBlue : inOrange
      this.recorder.capture(
        t,
        f,
        f.skiing && Math.abs(f.pose.lean) > 0.5 && !input.tuck,
        d.slingAt,
        this.highFive.at
      )
    }
    run.ice = this.replay ? this.player.ice : Math.max(a.ice, b.ice)
    const waving = t - this.highFive.at < 1.3 ? 1 : 0
    run.salute.blue.side = b.offset >= a.offset ? 1 : -1
    run.salute.orange.side = -run.salute.blue.side
    run.salute.blue.pose(waving ? t - this.highFive.at : -1, 0, waving)
    run.salute.orange.pose(waving ? t - this.highFive.at : -1, 0, waving)
    if (t - d.cliffFiveAt < 1.3) {
      // Look at each other, but leave the inside gloves free to meet.
      run.salute.blue.lift = run.salute.orange.lift = 0
    }
  }

  private pairMoments() {
    const { chuan: a, xiao: b, director: d, run } = this
    const t = run.time
    const s = this.progressS
    if (
      d.herdAt < 0 &&
      this.gatesLit[0] &&
      this.gatesLit[1] &&
      s < 800 &&
      Math.abs(a.offset) < 4 &&
      Math.abs(b.offset) < 4 &&
      this.ribbonSpan < 8
    ) {
      d.herdAt = t
      this.announce('看，冰鹿跟上来了！')
      this.action('zone_lit', run)
    }
    if (s >= 1072 && s < 1340) {
      if (!this.trainBoost) {
        for (const f of this.pair) {
          if (f.skiing && f.steeredS > 937 && this.inBoostLane(f, true)) {
            this.trainBoost = true
            this.announce('接住了！飞过列车！')
            break
          }
        }
      } else if (d.relayAt < 0 && a.cliff?.id === 4 && a.cliff === b.cliff && Math.abs(a.s - b.s) < 30) {
        d.relayAt = t
        if (d.trainLitAt < 0) d.trainLitAt = t
        this.announce('整列车都为我们亮了！')
        this.action('zone_lit', run)
      }
    }
    if (s < 1390 || s > 1862 || d.auroraAt >= 0) return
    for (const f of this.pair) {
      if (
        f.side === d.lastSide ||
        f.steeredS < 1365 ||
        f.upper >= 0 ||
        f.pose.lift > 5 ||
        f.wrapped ||
        Math.abs(f.offset + ringOffset * f.side) > ringRadius
      )
        continue
      const index = auroraRings.findIndex((mark) => Math.abs(f.s - mark) < 1.4)
      if (index <= d.lastRing) continue
      d.lastRing = index
      d.lastSide = f.side
      d.lights++
      d.ringAt = t
      this.action('sky_ring', run, -0.38 * f.side)
      if (d.lights === 3) {
        d.auroraAt = t
        this.announce('我们的极光！')
        this.action('aurora_burst', run)
      } else this.announce(f.side > 0 ? '橙衣，接右边！' : '蓝衣，接左边！')
      break
    }
  }

  // A gate on one side lights only the other rider's marked track.
  private inBoostLane(f: FieldSkier, canyon = false) {
    return (
      Math.abs(f.offset + 9.2 * f.side) < 3.8 &&
      starGates.some(
        (g) =>
          (!canyon || g.id >= 2) &&
          g.boostSide === f.side &&
          this.gatesLit[g.id] &&
          f.s >= g.boostStart &&
          f.s <= g.boostEnd
      )
    )
  }

  get invitation() {
    const s = this.progressS
    if (s >= 567 && s < 670) return '分头穿星门，蓝左橙右'
    if (s >= 963 && s < 1069) return '穿过外侧星门，给搭档开路'
    if (s >= 1372 && s < 1453) return '轮流穿灯环，蓝左橙右'
    if (!this.replay && s >= 1820 && s < 1923) return '靠近俯身，出洞一起松手！'
    return ''
  }

  private five() {
    const { chuan: a, xiao: b, run } = this
    Object.assign(this.highFive, {
      at: run.time,
      x: (a.x + b.x) * 0.5,
      y: Math.max(a.y, b.y) + 1.9,
      z: (a.z + b.z) * 0.5
    })
    this.action('high_five', run)
  }

  private lightLamp(lamp: LampState, t: number, byRibbon: boolean) {
    lamp.lit = true
    lamp.litAt = t
    lamp.byRibbon = byRibbon
    this.litCount++
    this.director.add(0.012)
    this.action('ice_chime', this.run, clamp(lamp.offset / 16, -0.7, 0.7), this.noteIndex++ % 6)
  }

  private launch(f: FieldSkier, vy: number, pop: boolean) {
    const a = f.pose
    const next = starlightCliffs.find((c) => c.s >= f.s)
    const ahead = next ? (next.s - f.s) / a.speed : Infinity
    // The release can arrive before the actual crest. Solve a single
    // trajectory now instead of restarting gravity when we cross the lip.
    if (next && ahead <= 1.42) {
      this.leap(f, next, f.s, false)
      return
    }
    // A slingshot below the ice ceiling still gives forward speed.
    if (f.s < iceCave.end && f.s + ((2 * vy) / gravity) * a.speed >= iceCave.start) vy = Math.min(vy, 10.8)
    if (f.flyingTo < 0 && ahead < 3.5) vy = Math.min(vy, 0.5 * gravity * (ahead - 0.03))
    f.vy = vy
    f.charge = 0
    f.spins = f.spinSide = 0
    a.pop = pop
    a.airTime = 0
    a.airDuration = tOfFlight(vy, Math.max(0, f.y - baseHeight(f.s)))
    a.launchS = f.s
    a.stomp = 0
    this.action('launch', this.run, f.side > 0 ? -0.32 : 0.32)
    this.takeoff(f)
  }

  private leap(f: FieldSkier, cliff: StarlightCliff, from: number, pop: boolean) {
    const a = f.pose
    const continuing = f.airborne
    const approach = Math.max(0, (cliff.s - from) / a.speed)
    const flight = pop ? Math.min(cliff.maxFlight, cliff.flight * 1.15) : cliff.flight
    const duration = flight + approach
    const landing = (seconds: number) => cliff.s + Math.max(cliff.span + 4, a.speed * seconds)
    const target = (s: number) => {
      const edge = trackHalf(s) - 1.1
      return groundY(s, trackCenter(s) + clamp(f.offset, -edge, edge))
    }
    const landS = landing(flight)
    const dy = target(landS) - f.y
    f.flightGravity = gravity
    if (pop) {
      // Time and landing position already fix a normal arc. For a pop
      // also prescribe the apex and solve the single constant acceleration
      // from the ascent and descent times; never add a second kick in air.
      const normalTime = cliff.flight + approach
      const normalVy = (target(landing(cliff.flight)) - f.y) / normalTime + (gravity * normalTime) / 2
      const normalPeak = Math.max(0, normalVy) ** 2 / (2 * gravity)
      const peak = normalPeak + mix(2.6, 3.7, (cliff.drop - 22) / 13)
      f.flightGravity = 2 * ((Math.sqrt(peak) + Math.sqrt(peak - dy)) / duration) ** 2
    }
    // Carry slow skiers past the far lip; never add the terrain's
    // vertical displacement to the airborne pose.
    a.speed = (landS - from) / duration
    f.vy = dy / duration + 0.5 * f.flightGravity * duration
    f.cliff = cliff
    f.cliffAt = this.run.time
    f.charge = f.spins = f.spinSide = 0
    f.slung = false
    f.upper = f.flyingTo = -1
    a.pop = pop
    a.airDuration = duration
    a.airTime = a.stomp = a.spin = 0
    a.launchS = from
    if (!continuing) {
      this.action('launch', this.run, -f.side * 0.32)
      this.takeoff(f)
    }
  }

  private turn(f: FieldSkier, steer: number) {
    const a = f.pose
    // Commit to one complete turn at a time. Neutral skis for the last
    // quarter second, even if the button stays held throughout the flight.
    const period = Math.min(1.08, (a.airDuration - 0.32) * 0.5)
    if (!f.spinSide && f.spins < 2 && Math.abs(steer) > 0.32 && a.airDuration - a.airTime >= period + 0.25) {
      f.spinSide = Math.sign(steer)
      f.spinAt = a.airTime
    }
    if (!f.spinSide) return
    const u = (a.airTime - f.spinAt) / period
    a.spin = f.spinSide * Math.PI * 2 * smooth(u, 0, 1)
    if (u >= 1) {
      a.spin = f.spinSide = 0
      f.spins++
      f.turnAt = this.run.time
      this.action('air_spin', this.run, -0.5 * f.side, f.spins)
    }
  }

  private takeoff(f: FieldSkier) {
    const t = this.run.time
    if (f.side > 0) this.lastLaunchBlue = t
    else this.lastLaunchOrange = t
    const otherAt = f.side > 0 ? this.lastLaunchOrange : this.lastLaunchBlue
    if (t - otherAt <= 0.85 && t - this.lastSyncedAt > 1.5 && Math.abs(this.chuan.s - this.xiao.s) < 22) {
      this.lastSyncedAt = t
      this.syncedJumps++
      this.director.add(0.036)
      this.director.train(this.progressS)
      if (!f.cliff) this.five()
    }
  }

  private stepSkier(f: FieldSkier, mate: FieldSkier, dt: number, input: PlayerInput, pulse: Pulse) {
    const a = f.pose,
      t = this.run.time,
      d = this.director
    const oldS = f.s,
      axis = input.steer
    const brake = smooth(f.s, finishLine - 30, finishLine)
    a.landing = Math.max(0, a.landing - 3 * dt)
    a.stomp = Math.max(0, a.stomp - dt)
    f.boost = Math.max(0, f.boost - dt)
    f.powder = Math.max(0, f.powder - dt * 1.15)
    f.recovery = Math.max(0, f.recovery - dt)
    f.pushing = Math.max(0, f.pushing - 1.7 * dt)
    f.point = damp(f.point, 0, 6, dt)
    f.reaching = damp(f.reaching, 0, 3, dt)
    f.tap = (f.side > 0 ? 1 : -1) * Math.sin(Math.PI * clamp((t - f.thrownAt) / 0.48, 0, 1))
    f.ice = lakeIceAt(f.s, f.offset)
    if (f.state === 'rescue') {
      this.pull(f, mate)
      return
    }
    if (f.wrapped) {
      const dir = Math.abs(axis) > 0.52 ? Math.sign(axis) : 0
      if (dir && dir !== f.lastAxis) {
        f.shakes++
        f.lastAxis = dir
      }
      if (f.state === 'snowball' ? t - f.stateAt >= 3.2 || f.shakes >= 3 : t - f.stateAt >= 1.2 || input.tuck)
        this.free(f, false)
    }
    if (f.wrapped) {
      a.speed = 16 + (f.state === 'snowball' ? 12 * (1 - smooth(t - f.lastPush, 0.74, 1.23)) : 0)
      f.vx = damp(f.vx, 2.4 * axis, 4, dt)
      f.s += a.speed * dt
      const bank = trackHalf(f.s)
      f.offset = clamp(f.offset + f.vx * dt, -bank, bank)
    } else if (oldS >= finishLine) {
      // Cover the final 25 metres with a smooth braking arc. Both tracks
      // converge on the fire even if one player has stopped steering.
      const u = clamp((t - f.ended) / 2.3, 0, 1)
      f.s = finishLine + 25 * u * (2 - u)
      a.speed = (50 / 2.3) * (1 - u)
      f.rest = u >= 1
      f.vx = 0
      f.offset = damp(f.offset, -1.24 * f.side, 3.5, dt)
      a.tuck = damp(a.tuck, 0, 3, dt)
      a.lean = damp(a.lean, 0.46 * f.side * (1 - u), 6, dt)
    } else {
      const tuck = input.tuck
      const release =
        pulse.jump && starlightCliffs.find((c) => c.s >= oldS && c.s - oldS <= a.speed * 0.22 + 1e-8)
      const charge = f.charge
      if (
        pulse.jump &&
        charge >= 0.18 &&
        oldS >= starlightCliffs[4].s - a.speed * 1.42 &&
        oldS < starlightCliffs[4].s
      )
        f.releaseAt = t
      f.charge = tuck && !f.airborne ? f.charge + dt : 0
      a.tuck = damp(a.tuck, +tuck, f.airborne ? 6 : 9, dt)
      a.lean = damp(a.lean, axis * (f.airborne ? 0.5 : 1) * (1 - brake), 9, dt)
      const behind = mate.s - f.s
      // The wake keeps pulling until they can see each other. An
      // instantaneous proportional spring settles at an unplayable 33 m.
      if (behind > 24) f.towing = true
      if (behind < 7) f.towing = false
      const tow = f.towing ? 6.5 * smooth(behind, 7, 15) : 0
      const paired = this.ribbonActive ? 1.15 : 0
      const carveSpeed = 12.4 - 2.2 * a.tuck + 1.8 * f.ice
      const pad =
        f.skiing &&
        this.golden.some(
          (g) =>
            g.side === f.side &&
            f.s >= g.s &&
            f.s < g.s + 29 &&
            Math.abs(f.offset - g.offset) < (g.wide ? 7 : 3.6)
        )
      if (pad && f.s < skyways[0].end + 8 && d.roofAt < 0 && f.steeredS >= skyways[0].start - 68) {
        d.roofAt = t
        this.announce('风铃给咱们铺了条金路！')
        this.action('zone_lit', this.run)
      }
      const gate = this.inBoostLane(f)
      const gold = pad ? 5.5 : gate || f.boost > 0 ? 4.8 : 0
      const impulse = t < f.impulseUntil ? f.impulse : 0
      const burst = t - d.burstAt <= 1.8 ? 7.2 : 0
      // Carry the steep start across the cloud gap. Give the last pair
      // of pitches a second surge, then let the skis run out to the fire.
      const ridge = smooth(f.s, 8, 60) * (1 - smooth(f.s, 98, 218))
      const valley = smooth(f.s, 504, 565) * (1 - smooth(f.s, 1130, 1220))
      const plunge =
        smooth(f.s, 1374, 1520) * (1 - 0.5 * smooth(f.s, 1600, 1900)) * (1 - smooth(f.s, 1922, 2020))
      const runout = smooth(f.s, 1998, 2080)
      const approach = Math.max(
        smooth(f.s, 392, 420) * (1 - smooth(f.s, 432, 479)),
        smooth(f.s, 1213, 1243) * (1 - smooth(f.s, 1252, 1302))
      )
      const stomp =
        t - f.stompAt < 2
          ? f.stompPower * (1 - smooth(t - f.stompAt, 0, 2))
          : 2.1 * smooth(a.stomp, 0.31, 1.21)
      const base =
        19.9 + (5.5 - 5.2 * runout) * a.tuck + paired + 1.7 * f.ice + stomp +
        ridge * (11.8 - 1.5 * a.tuck) - 3.6 * valley + plunge * mix(1.65, 6, a.tuck)
      // Keep the slower skier in control: the tow adds speed, never position.
      const letThrough = mate.towing || mate.wrapped ? 3.5 * smooth(-behind, 12, 34) : 0
      // A recording cannot slow down for the guest. Leave the first
      // 2.5 metres free to cross sides, then balance the 5.5 m/s tuck
      // advantage before the pair reach the end of the ribbon.
      const follow = this.replay ? clamp((behind - clamp(behind, -2.5, 2.5)) * 2.45, -13, 14) : 0
      const target = Math.max(
        base + tow + gold + Math.max(impulse, burst) - letThrough + follow,
        30.2 * approach
      )
      if (!f.airborne) {
        a.speed = damp(a.speed, mix(target, 21.74, brake), 3.8, dt)
        if (this.soloAssist && f === this.xiao) a.speed += clamp(behind, -7, 7) * dt * 2.75
        a.speed = Math.min(39, a.speed)
        const slide = 1 - smooth(t - f.lastBump, 0.43, 1.05)
        const traction = 8.5 * (1 - 0.62 * f.ice) * (1 - 0.91 * slide)
        f.vx = damp(f.vx, axis * carveSpeed * (1 - brake), traction, dt)
        // Let the elastic absorb the outward motion. Without it two held
        // directions would break the ribbon ~0.2s after it turns gold.
        if (this.tension && f.vx * (f.offset - mate.offset) > 0) {
          f.vx *= 1 - smooth(this.ribbonSpan, pullSpan, 13.2)
        }
        if (f.upper >= 0) {
          const lane = skyOffset(f.upper, f.s)
          const bend = skyOffset(f.upper, f.s + a.speed * dt) - lane
          f.offset += bend
          f.vx += clamp((lane - f.offset) * 13, -20, 20) * dt
        }
        if (release) this.leap(f, release, oldS, true)
        else if (pulse.jump && charge >= 0.18 && brake === 0 && f.upper < 0) this.launch(f, 6.8, true)
      } else {
        const aim = f.flyingTo < 0 ? 0 : clamp((skyOffset(f.flyingTo, f.s + 8) - f.offset) * 2.7, -16, 16)
        f.vx = damp(f.vx, aim + axis * (f.flyingTo < 0 ? 3.6 : 1.65), 6, dt)
        if (pulse.press || Math.abs(axis) > 0.4) a.trick = damp(a.trick, 1, 7, dt)
        if (!f.cliff) a.spin += axis * 4.7 * dt
      }
      let limit =
        f.upper >= 0 || (f.flyingTo >= 0 && a.lift > 6) ? Math.max(21, trackHalf(f.s)) : trackHalf(f.s) - 1.1
      const holdLine = d.rescues || this.replay?.takesRope
      if (
        oldS >= breakaway.start &&
        oldS < breakaway.end &&
        (!f.airborne || holdLine) &&
        (behind < 4.5 || holdLine)
      )
        limit = Math.min(limit, bridgeHalf(f.s) - 0.76)
      // The glass deck can end several metres outside the lower lane.
      // Return across that shoulder at ski speed instead of snapping sideways
      // in one tick when leaving the upper road or landing on a narrow span.
      const bound = Math.max(limit, Math.abs(f.offset) - 15 * dt)
      f.offset += f.vx * dt
      if (brake) f.offset = damp(f.offset, -1.95 * f.side, brake * 3.4, dt)
      if (Math.abs(f.offset) > bound) {
        f.offset = Math.sign(f.offset) * bound
        f.vx = bound > limit ? -Math.sign(f.offset) * 15 : -f.vx * 0.1
      }
      f.s += a.speed * dt
      if (f.s >= finishLine) {
        f.ended = t - (f.s - finishLine) / a.speed
        f.s = finishLine
      }
    }

    f.x = trackCenter(f.s) + f.offset
    f.z = -f.s
    a.x = f.offset
    a.s = f.s
    a.lateral = f.vx
    f.heading = damp(
      f.heading,
      clamp(Math.atan(trackSlopeX(f.s) + f.vx / Math.max(8, a.speed)), -0.76, 0.76),
      10,
      dt
    )
    if (!f.cliff) {
      for (const c of starlightCliffs) {
        if (oldS > c.s || f.s < c.s) continue
        if (f.wrapped) this.free(f, false)
        this.leap(f, c, oldS, pulse.jump && !f.airborne)
        break
      }
    }
    if (f.skiing) {
      if (oldS < snowBarrier - 3 && f.s >= snowBarrier - 3 && Math.abs(f.offset) < 8 && d.trainLitAt < 0)
        this.launch(f, 5.3, false)
      for (const j of scenicJumps) {
        if (oldS >= j.s || f.s < j.s || f.offset < j.minOff || f.offset > j.maxOff) continue
        if (j.boostOnly !== undefined && !this.gatesLit[j.boostOnly]) continue
        this.launch(f, 7.25 + j.height * 0.7 + (input.tuck ? 0.8 : 0), true)
        break
      }
      if (t - f.lastBump < 2.2) {
        for (const ramp of ramps) {
          if (oldS < ramp.s && f.s >= ramp.s && Math.abs(f.offset - ramp.offset) <= 3.3) {
            this.launch(f, 13.6, true)
            d.starAt = t
            this.announce('正中星环！')
            d.deerS = f.s
            d.add(0.07)
            this.action('sky_ring', this.run)
          }
        }
        if (Math.abs(f.offset) > trackHalf(f.s) - 2 && !f.airborne) this.wrap(f, 'snowman')
      }
    }
    const gy = groundY(f.s, f.x)
    if (f.upper >= 0) {
      const way = skyways[f.upper]
      if (f.s > way.end || Math.abs(f.offset - skyOffset(f.upper, f.s)) > 3.42) {
        f.upper = -1
        this.launch(f, 2.85, false)
      }
    }
    if (f.airborne) {
      // A cliff arc is already solved in world space. Never add the
      // vertical step a second time when the ground falls away.
      const prevY = f.y
      const baseDelta = f.cliff ? 0 : baseHeight(f.s) - baseHeight(oldS)
      const acceleration = f.cliff ? f.flightGravity : gravity
      f.y += baseDelta + dt * (f.vy - 0.5 * acceleration * dt)
      f.vy -= acceleration * dt
      a.airTime += dt
      if (f.cliff) this.turn(f, axis)
      a.pitch = Math.atan2(f.vy + baseDelta / dt, Math.max(a.speed, 6))
      f.ground = gy
      if (f.flyingTo >= 0) {
        const i = f.flyingTo,
          way = skyways[i]
        if (f.s >= way.start && f.s <= way.end && Math.abs(f.offset - skyOffset(i, f.s)) <= 3.42) {
          const deck = skyHeight(i, f.s)
          if (f.vy <= 0 && prevY >= skyHeight(i, oldS) - 0.1 && f.y <= deck) {
            f.upper = i
            f.ground = deck
            if (i === 1) d.train(this.progressS)
          }
        }
      }
      const landed = f.cliff ? a.airTime + 1e-8 >= a.airDuration : f.y <= f.ground && f.vy <= 0
      f.y = Math.max(f.y, gy)
      a.lift = f.y - gy
      if (landed) {
        const big = f.cliff && a.airTime >= 1.6
        if (f.cliff) f.landedAt = t
        f.cliff = undefined
        f.slung = false
        f.flyingTo = -1
        f.y = f.ground
        f.vy = 0
        a.landing = 1
        a.airDuration = a.airTime = a.trick = a.spin = a.pitch = 0
        if (input.tuck && big) {
          f.stompAt = t
          f.stompX = f.x
          f.stompS = f.s
          f.stompPower = f.spins ? 8 : 6.5
          a.speed = Math.min(39, a.speed + f.stompPower)
          a.stomp = 2
          this.action('big_stomp', this.run, -f.side * 0.32, f.spins ? 1 : 0.8)
        } else if (input.tuck) {
          a.stomp = 1.4
          this.action('stomp', this.run, -f.side * 0.32)
        }
        this.action('land', this.run, -f.side * 0.32)
      }
    }
    if (!f.airborne) {
      f.y = f.ground = f.upper >= 0 ? skyHeight(f.upper, f.s) : gy
      a.lift = f.y - gy
      a.pitch = 0
    }
    if (f.upper >= 0 || f.flyingTo >= 0) this.sweepSky(f, mate, oldS)
  }

  private sweepSky(f: FieldSkier, partner: FieldSkier, oldS: number) {
    const i = f.upper >= 0 ? f.upper : f.flyingTo
    const way = skyways[i],
      t = this.run.time,
      d = this.director
    if (Math.abs(f.offset - skyOffset(i, f.s)) > 3.7 || f.y < skyHeight(i, f.s) - 0.4) return
    for (let n = 0; n < way.nodes.length; n++) {
      const s = way.nodes[n]
      if (oldS >= s || f.s < s || this.upperLights[i][n] >= 0) continue
      this.upperLights[i][n] = t
      d.add(0.037)
      const strip = this.golden[this.nextRail++]
      Object.assign(strip, {
        s: partner.s + 12,
        offset: i === 0 ? -7.5 * partner.side : partner.offset,
        wide: i === 2,
        side: partner.side,
        at: t
      })
      if (i === 0 && n === 0) this.announce('下面的，接住金光！', 2.1)
      if (i === 1) {
        d.train(this.progressS)
        if (this.upperLights[i].every((v) => v >= 0)) {
          d.trainLitAt = t
          this.action('train', this.run)
          partner.kick(5.5, t + 1.2)
        }
      } else if (i === 2) d.deerS = f.s
      this.action(i === 0 ? 'bell_ring' : 'sky_ring', this.run, -0.4 * f.side, 1)
    }
  }

  private contact() {
    const { chuan: a, xiao: b, director: d } = this,
      t = this.run.time
    if (a.state === 'rescue' || b.state === 'rescue' || Math.abs(a.y - b.y) > 2) return
    const dx = b.x - a.x,
      dz = b.s - a.s
    const dist = Math.hypot(dx, dz)
    if (dist < 2.65 && a.wrapped !== b.wrapped) {
      const f = a.wrapped ? a : b,
        mate = f === a ? b : a
      if (f.state === 'snowball' && mate.skiing && t - f.stateAt > 0.17 && t - f.lastPush > 0.72) {
        if (mate.s < f.s - 1.1 && Math.abs(dx) < 1.4 && f.lastPush < f.stateAt) {
          d.pushes++
          d.pushAt = d.mishapAt = f.lastPush = t
          this.announce('再推一把！')
          mate.pushing = 1
          this.action('snowball_push', this.run)
        } else {
          this.free(f, true)
          if (mate !== this.recordingSkier) {
            mate.kick(5, t + 1.2)
            mate.pose.speed = Math.min(39, mate.pose.speed + 5)
          }
        }
      }
      return
    }
    if (dist >= 1.38 || a.wrapped || b.wrapped || a.airborne || b.airborne) return
    const sign = dx === 0 ? 1 : Math.sign(dx)
    if (a.ice > 0.55 && b.ice > 0.55 && (a.vx - b.vx) * sign >= 4 && t - this.lastIce > 0.45) {
      const v = a.vx
      if (a !== this.recordingSkier) a.vx = b.vx
      if (b !== this.recordingSkier) b.vx = v
      a.lastBump = b.lastBump = this.lastIce = d.iceAt = t
      d.bumps++
      d.add(0.064)
      this.action('ice_bump', this.run, sign * 0.4)
    }
    const separation = Math.sqrt(1.38 ** 2 - dz * dz) - Math.abs(dx)
    const push = sign * separation * (this.replay ? 1 : 0.5)
    this.pushAside(a, -push)
    this.pushAside(b, push)
  }

  private pushAside(f: FieldSkier, dx: number) {
    if (f === this.recordingSkier) return
    const edge = f.upper < 0 ? trackHalf(f.s) : Math.max(21, trackHalf(f.s))
    f.pose.x = f.offset = clamp(f.offset + dx, -edge, edge)
    f.x = trackCenter(f.s) + f.offset
    // The bank rises under the outside ski. Sample again after separating
    // two riders, so the displaced rider and their trace stay on the snow.
    if (f.upper < 0) f.ground = f.y = groundY(f.s, f.x)
  }

  private powderBalls(dt: number) {
    const lead = Math.max(this.chuan.s, this.xiao.s)
    for (const ball of this.rollers) {
      if (ball.consumed || lead < ball.start - 24) continue
      ball.active = true
      ball.s += dt * ball.speed
      ball.angle += (dt * ball.speed) / 1.6
      if (ball.s > skyways[0].start - slingLead - 3) {
        ball.consumed = true
        continue
      }
      for (const f of this.pair) {
        if (
          f === this.recordingSkier ||
          !f.skiing ||
          this.run.time - f.freeAt < 1.1 ||
          Math.abs(ball.s - f.s) > 2.1
        )
          continue
        if (Math.hypot(ball.s - f.s, ball.offset - f.offset) < 2.02) {
          ball.consumed = true
          const echo = this.recordingSkier
          if (echo && echo.s < f.s && echo.s > f.s - 24 && Math.abs(echo.offset - ball.offset) < 3.1)
            this.shieldUntil = this.run.time + 1.5
          this.wrap(f, 'snowball')
          break
        }
      }
    }
  }

  private wrap(f: FieldSkier, type: 'snowball' | 'snowman') {
    const t = this.run.time
    f.state = type
    f.stateAt = this.director.mishapAt = t
    f.shakes = f.lastAxis = f.charge = f.vx = 0
    f.buriedAt = t
    f.pose.speed = 16
    this.director.tumbles++
    this.action('wrap', this.run, -0.5 * f.side)
  }
  private free(f: FieldSkier, help: boolean) {
    const t = this.run.time
    f.state = 'ski'
    f.freeAt = t
    f.lastBump = -100
    f.powder = 1
    if (f === this.recordingSkier) this.covered = true
    else {
      f.pose.speed = 21 + (help ? 5 : 4)
      f.kick(help ? 5 : 4, t + 1.25)
    }
    if (help) {
      this.director.saves++
      this.director.savedAt = t
      this.announce('撞开了！一起走！')
      this.director.add(0.08)
    }
    this.action(help ? 'snowball_save' : 'break_free', this.run, -0.5 * f.side)
  }

  private thinIce() {
    const { chuan: a, xiao: b } = this,
      t = this.run.time
    const lead = a.s > b.s ? a : b,
      behind = lead === a ? b : a
    // A trail cannot be moved onto a new line. If its skier falls, the
    // guest has to be the anchor. Don't drop a tile from under either
    // before their recorded crossing, or apply the tow impulse twice.
    const fixedLine = this.replay && (this.replay.takesRope || behind === this.recordingSkier)
    const first = bridgeTile(fixedLine ? behind.s : lead.s)
    if (first < 0 || behind.s > breakaway.end + 28) return
    for (let j = 0; j <= Math.min(first, breakaway.count - 1); j++) {
      if (this.crackedAt[j] === Infinity) this.crackedAt[j] = t + 1.4
      if (t >= this.crackedAt[j] && this.lastCrack < j) {
        this.lastCrack = j
        this.action('tile_crack', this.run, 0, (j % 4) / 3)
      }
    }
    if (fixedLine) return
    const slot = bridgeTile(behind.s)
    if (slot < 0 || slot >= breakaway.count || !behind.skiing || this.director.rescues) return
    const missed = lead.s - behind.s >= 4.5 && Math.abs(behind.offset) > bridgeHalf(behind.s)
    if (!missed && t < this.crackedAt[slot]) return
    const f = behind
    f.state = 'rescue'
    f.stateAt = this.director.ropeAt = t
    f.rescueS = f.s
    f.rescueX = f.offset
    this.director.caught = f.side
    this.director.ropeSide = f.offset < lead.offset ? -1 : 1
    this.director.rescues++
    this.director.add(0.1)
    this.action('rope_rescue', this.run, -f.side * 0.5)
  }

  private pull(f: FieldSkier, mate: FieldSkier) {
    const u = clamp((this.run.time - f.stateAt) / 0.69, 0, 1)
    const arc = smooth(u, 0.16, 1)
    const to = mate.offset + (f.rescueX < mate.offset ? -2.4 : 2.4)
    f.s = mix(f.rescueS + u * 11, mate.s - 0.9, arc)
    const safe = bridgeHalf(mate.s) - 0.8
    f.offset = mix(f.rescueX, clamp(to, -safe, safe), arc)
    f.z = -f.s
    f.x = trackCenter(f.s) + f.offset
    f.ground = groundY(f.s, f.x)
    const fall = -4.2 * smooth(u, 0, 0.32) * (1 - smooth(u, 0.32, 0.61))
    const lift = 5.8 * Math.sin(Math.PI * smooth(u, 0.38, 1))
    f.y = f.ground + fall + lift
    f.pose.lift = lift
    f.pose.s = f.s
    f.pose.x = f.offset
    this.reach(f, mate)
    if (u === 1) {
      f.state = 'ski'
      f.pose.speed = mate.pose.speed
      f.pose.landing = 1
      f.pose.lift = 0
      this.announce('拉住你了！', 2)
      this.action('land', this.run, -0.28 * f.side)
    }
  }
  private reach(f: FieldSkier, mate: FieldSkier) {
    f.reaching = -this.director.ropeSide
    f.lending = false
    mate.reaching = -f.reaching
    mate.lending = true
  }
  private throwSnowball(from: FieldSkier, partner: FieldSkier, t: number) {
    const last = from.thrownAt
    if (t - last < 0.42 || from.state !== 'ski') return
    from.thrownAt = t

    // The snowball carries the thrower's downhill momentum. Lead the
    // other skier once at release; a later change of edge really dodges it.
    const dx = partner.x - from.x,
      dz = partner.z - from.z
    const d = Math.hypot(dx, dz)
    const flight = clamp(d / 16, 0.19, 1.32)
    const goal = partner.s + partner.pose.speed * flight
    const aimX = trackCenter(goal) + partner.offset + partner.vx * flight * 0.64
    // Project the remaining arc at throw time. A skier who is still
    // rising will be above the current lift when the snow reaches them.
    const ground = groundY(goal, aimX)
    let aimY = ground + Math.max(0, partner.pose.lift)
    if (partner.airborne && partner !== this.recordingSkier) {
      const acceleration = partner.cliff ? partner.flightGravity : gravity
      const slope = partner.cliff ? 0 : baseHeight(goal) - baseHeight(partner.s)
      aimY = Math.max(ground, partner.y + slope + partner.vy * flight - 0.5 * acceleration * flight * flight)
    }
    const targeted = d < 36
    this.pelts.push(launchPelt(from, flight, aimX, aimY, -goal, targeted))
    if (this.pelts.length > 16) this.pelts.shift()
    this.action('snowball_throw', this.run, from.side > 0 ? -0.35 : 0.35, 1)
  }

  private stepPelts(dt: number, t: number) {
    for (const p of this.pelts) {
      if (p.hit) continue
      const target = p.owner > 0 ? this.xiao : this.chuan
      const contact = movePelt(p, target, dt, t)
      if (contact === 'expired') continue
      if (contact === 'hit') {
        if (target.state === 'snowball') this.free(target, true)
        target.powder = 1
        target.buriedAt = t
        this.director.snowHits++
        this.director.snowHitAt = target.hitAt = t
        if (target === this.recordingSkier) this.action('chuckle', this.run, -target.side * 0.5)
        this.action('snowball_hit', this.run, target.side > 0 ? -0.45 : 0.45, 1)
        continue
      }

      // Remote snowball can also light a scenic lamp!
      let litOne = false
      for (const lamp of this.lamps) {
        if (!lamp.lit && Math.hypot(p.x - lamp.x, p.z - lamp.z) < 2.2) {
          this.lightLamp(lamp, t, false)
          p.hit = true
          p.burstAt = t
          litOne = true
          break
        }
      }
      if (litOne) continue

      const gy = groundY(-p.z, p.x)
      if (p.y <= gy + 0.12) {
        p.hit = true
        p.burstAt = t
      }
    }
    while (this.pelts.length && this.pelts[0].hit && t - this.pelts[0].burstAt > 0.65) this.pelts.shift()
  }
}

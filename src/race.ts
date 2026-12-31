import {
  banks,
  canopyBridge,
  canopyHeight,
  bendSurface,
  centre,
  cliffs,
  diveAt,
  clamp,
  damp,
  debrisCenter,
  deepSnow,
  downhill,
  forkPines,
  halfWidth,
  iceLine,
  inRailMist,
  island,
  jumps,
  lipWeight,
  memoryJumps,
  nightJump,
  type Jump,
  mix,
  nightLine,
  nightPosts,
  onBranch,
  nightWater,
  sledLine,
  smooth,
  sunsetLine,
  surface,
  timber
} from './course.ts'
import { FlowState } from './flow.ts'
import { gripFrames as g, gripShot } from './grip.ts'
import { PoleSalute, SnowPrank } from './friendship.ts'
import { Wake } from './wake.ts'
import { Relay } from './relay.ts'
import { type GhostTape, type RunMemories, newMemories, followTape, recordedSpray } from './memories.ts'
import { timing } from './story.ts'

// The platform changes the tempo of competitive runs as a whole so it also
// scales turn windows, drafting and jumps. The memory sequence keeps its own clock.
export const paceScale = 1
export const runs = [
  { name: '白桦坡', age: 11, length: 654, pace: 23.1 },
  { name: '落日岭', age: 24, length: 1070, pace: 26.7 },
  { name: '暮松镇', age: 61, length: 668, pace: 25.75 },
  { name: '旧雪道', age: 74, length: 260, pace: 0 },
  { name: '白桦坡', age: 74, length: 752, pace: 24.66 * paceScale }
] as const
// Each look starts before the next attack. The same gesture lasts longer at 61.
const challenges = [
  [136, 327, 521],
  [122, 228, 428, 550, 690, 910],
  [140, 341]
]
const pursuitDelay = 0.48
const lookSeconds = [0.91, 0.77, 1.53]

export interface Input {
  steer: number
  target?: number
  tuck: boolean
  pressed?: boolean
  released?: boolean
  grab: boolean
  prank?: boolean
}
export const inserts = [
  { at: 0.25, duration: 1.4, event: 'cutin_old', art: 'rejuv_old' },
  { at: 'apex', duration: 1.5, event: 'cutin_youth', art: 'rejuv_youth' },
  { at: 0.73, duration: 1.6, event: 'cutin_kid', art: 'rejuv_kid' }
] as const
type Insert = (typeof inserts)[number]
type ChasePhase = 'approach' | 'grab_ready' | 'grabbing' | 'released' | 'white'
export type Change =
  | 'start'
  | 'pursue'
  | 'pass'
  | 'snow_edge'
  | 'spray'
  | 'echo_hit'
  | 'relay_blue'
  | 'relay_orange'
  | 'relay_flight'
  | 'train_mist'
  | 'water_sync'
  | 'salute_blue'
  | 'salute_orange'
  | 'chuckle'
  | 'ice'
  | 'block'
  | 'draft'
  | 'launch'
  | 'land'
  | 'pop'
  | 'trick'
  | 'stomp'
  | 'carve'
  | 'near'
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

export class Skier {
  s = 0
  x: number
  lift = 0
  pitch = 0
  landing = 0
  launchS = 0
  airTime = 0
  airDuration = 0
  pop = false
  spin = 0
  trick = 0
  stomp = 0
  private tail = 0
  get stompPulse() {
    // Stretch the trailing wash, not the peak impact. The first split
    // second, camera compression and the speed carried to a linked lip
    // remain in phase with the ordinary landing.
    const decay = this.pop || this.tail >= 0.4 ? 0.76 : 0.38
    return this.stomp > decay + this.tail
      ? this.stomp - this.tail
      : (this.stomp * decay) / (decay + this.tail)
  }
  extendStomp(seconds: number) {
    this.tail += seconds
    this.stomp += seconds
  }
  private flightCap = 0
  linked = false
  elevated: '' | 'canopy' = ''
  private overpass = false
  private takeoffY = 0
  private takeoffSpeed = 0
  private verticalSpeed = 0
  private styleAt = -1
  private direction = 1
  private thrust = 0
  private extra = 0
  speed = 0
  lateral = 0
  lean = 0
  tuck = 0
  finishTime = 0
  constructor(x: number) {
    this.x = x
  }
  // Keep transient kicks separate from the speed used for drag on the next frame.
  coast(dt: number) {
    this.speed -= this.extra
    this.extra = 0
    this.stomp = Math.max(0, this.stomp - dt)
    this.landing = Math.max(0, this.landing - 3.2 * dt)
  }
  boost(amount: number) {
    this.speed += amount
    this.extra += amount
  }
  private launch(index: number, lip: Jump, hit: number, pop: boolean) {
    const s = lip.s
    const cliff = cliffs[index].find((c) => c.s === s)
    // A landing push that reaches the next lip carries into its ballistic arc.
    this.linked = this.stomp > 0
    this.stomp = 0
    this.pop = pop
    this.launchS = s
    this.takeoffY = surface(s, this.x, index)
    this.takeoffSpeed = this.speed
    this.flightCap = cliff?.maxFlight ?? 0
    this.airDuration = cliff?.flight ?? ((lip.flight ?? 0.98) + (this.linked ? 0.12 : 0)) * Math.sqrt(hit)
    this.styleAt = -1
    this.setTrajectory(index)
  }
  private setTrajectory(index: number) {
    if (this.pop) {
      this.airDuration = Math.min(this.flightCap || 1.65, this.airDuration * 1.22)
    }
    // Solve the launch velocity for the expected downslope landing. After takeoff
    // gravity is constant and the actual ground intersection decides touchdown.
    const t = this.airDuration
    const drop = this.takeoffY - surface(this.launchS + this.takeoffSpeed * t, this.x, index)
    this.verticalSpeed = 4.905 * t - drop / t
  }
  // A spring off the left bank must clear the leading edge of the logs.
  // Only change vertical impulse. Gravity still decides where the skis land.
  reachCanopy() {
    const t = (294 - this.launchS) / this.takeoffSpeed
    this.overpass = true
    this.verticalSpeed = (canopyHeight(294) + 0.07 - this.takeoffY) / t + 4.905 * t
    this.airDuration = this.verticalSpeed / 4.905 - t
  }
  private leaveBridge(edge: number) {
    this.elevated = ''
    this.overpass = false
    this.launchS = edge
    this.takeoffY = canopyHeight(edge)
    this.takeoffSpeed = this.speed
    this.verticalSpeed = (canopyHeight(edge) - canopyHeight(edge - 0.01)) * 100 * this.speed
    this.airDuration = edge === 382 ? 1.16 : 0.7
    this.pop = this.linked = false
    this.styleAt = -1
    this.stomp = 0
  }
  release(index: number) {
    if (this.pop || !this.airDuration || this.airTime > 0.105) return false
    // A release straddling the lip still gets the spring impulse, once.
    this.pop = true
    this.setTrajectory(index)
    return true
  }
  style(direction: number, spin: boolean) {
    if (this.lift <= 1.6 || this.airDuration - this.airTime < 0.68 || this.styleAt >= 0) return false
    this.styleAt = this.airTime
    this.direction = spin ? Math.sign(direction || 1) : 0
    return true
  }
  advance(dt: number, elapsed: number, index: number, pop: boolean, tucked: boolean) {
    const before = this.s
    this.boost(this.thrust * smooth(this.stompPulse, 0, 1.53))
    if (this.airDuration && (this.flightCap || this.linked)) {
      this.speed = this.takeoffSpeed
      this.extra = 0
    }
    this.s += this.speed * dt
    let tookOff = false
    if (this.elevated) {
      if (this.s <= 382 && this.x <= -3.4 && this.x >= -8.8) {
        this.lift = canopyHeight(this.s) - surface(this.s, this.x, index)
        return false
      }
      this.leaveBridge(this.s > 382 ? 382 : before)
      tookOff = true
    }
    const length = runs[index].length
    if (!this.finishTime && this.s >= length) this.finishTime = elapsed - (this.s - length) / this.speed
    let airDt = tookOff ? (this.s - this.launchS) / this.speed : dt
    for (const lip of jumps(index)) {
      if (before >= lip.s || this.s < lip.s) continue
      const hit = lipWeight(lip, this.x)
      if (hit < 0.12) continue
      this.launch(index, lip, hit, pop)
      airDt = (this.s - lip.s) / this.speed
      tookOff = true
      break
    }
    if (!this.airDuration) return false
    this.airTime += airDt
    const t = this.airTime
    const y = this.takeoffY + t * (this.verticalSpeed - 4.905 * t)
    this.pitch = Math.atan2(this.verticalSpeed - 9.81 * t, this.speed)
    this.lift = Math.max(0, y - surface(this.s, this.x, index))
    if (this.styleAt >= 0) {
      const u = smooth(t, this.styleAt, this.airDuration - 0.36)
      this.trick = u === 1 ? 0 : Math.sin(Math.PI * u)
      this.spin = u === 1 ? 0 : 2 * Math.PI * u * this.direction
    }
    const deck = this.overpass ? canopyBridge(this.s, this.x) : undefined
    const onDeck =
      deck !== undefined &&
      y <= deck &&
      this.verticalSpeed - 9.81 * t < 0 &&
      this.lift > deck - surface(this.s, this.x, index) - 0.4
    if (onDeck || (this.lift === 0 && t > this.airDuration * 0.5)) {
      if (onDeck) {
        this.elevated = 'canopy'
        this.lift = deck - surface(this.s, this.x, index)
      }
      this.overpass = false
      if (tucked && this.airDuration >= 0.56) {
        this.thrust = this.speed * (this.styleAt >= 0 ? 0.4 : 0.32)
        this.stomp = 1.6
        this.tail = 0
        this.boost(this.thrust)
      }
      this.linked = false
      this.airTime = this.airDuration = this.pitch = this.trick = this.spin = 0
      this.landing = 1
    }
    return tookOff
  }
}

export class Run {
  readonly index: number
  readonly retries: number
  readonly flow = new FlowState()
  private alongsideAtFork = 0
  private forestPasses = 0
  private mistJump = false
  private canopyJump = false
  private trickLip = 0
  copiedLip = 0
  canopyAt = -10
  mistAt = -10
  waterAt = -10
  forestAt = -10
  forestS = -100
  forestSide = 0
  get remember() {
    return !this.memories.skipHabits && !this.mirror && !this.retries
  }
  get mistReady() {
    return this.index === 1 && !this.retries && (this.mistJump || this.flow.tier >= 2 || this.relay.linked)
  }
  get waterGlow() {
    const t = this.time - this.waterAt
    return smooth(t, 0, 0.09) * (1 - smooth(t, 0.57, 0.99))
  }
  get canopyLook() {
    if (!this.remember || !this.memories.canopy11) return 0
    if (this.last) return smooth(this.blue.s, 295, 310) * (1 - smooth(this.blue.s, 337, 357))
    if (this.index !== 0) return 0
    const t = this.time - this.canopyAt
    return smooth(t, 0, 0.22) * (1 - smooth(t, 1.22, 1.63))
  }
  get rememberedMove() {
    return this.remember ? this.memories.signature : undefined
  }
  get oldWave() {
    if (!this.last || !this.remember || !this.memories.airTrick11) return 0
    return smooth(this.orange.s, 349, 359) * (1 - smooth(this.orange.s, 372, 382))
  }
  rivalSide = 0
  playerSide = 0
  glance = 0
  glanceSide = 1
  charge = 0
  nearMiss = 0
  nearSide = 0
  carveBoost = 0
  carveLoad = 0
  dive = 0
  private held = false
  private releasedAt = -10
  private trickUntil = -10
  private nearAt = -10
  private carveSign = 0
  // An edge can bite on packed snow, on the inside of a bend or in the
  // leader's track. A sideways traverse through powder stores no thrust.
  get carvingLine() {
    if (this.last || this.ice > 0.42 || this.draft > 0.52) return true
    const { s, x } = this.blue
    const i = this.index
    // Settle on the axis of the next kicker before its uphill face.
    if (jumps(i).some((lip) => lip.s > s && lip.s - s < 2 * lip.runup && Math.abs(lip.x - x) < 2)) return true
    const turn = centre(s - 12, i) + centre(s + 12, i) - 2 * centre(s, i)
    return this.powder < 0.3 && this.carveSign * x > 1.6 && Math.sign(x) * turn > 0.4
  }
  calling = false
  private nextChallenge = 0
  private turnedAt = -10
  private lastCall = -10
  private slippedAt = -10
  private easingAt = -10
  private lookedAt = -10
  waited = false
  private rejoinedAt = -10
  readonly prank = new SnowPrank()
  readonly relay = new Relay()
  readonly memories: RunMemories
  readonly recording?: GhostTape
  get mirror() {
    return !!this.recording
  }
  readonly salute = new PoleSalute()
  private recognitionAt = -1
  private handSide = 0
  // The old snow-in-the-hat joke changes his pose, never his line.
  get recognition() {
    if (
      this.recognitionAt < 0 ||
      this.memories.skipHabits ||
      this.cutin ||
      this.prank.active ||
      this.orange.airDuration ||
      this.salute.orange.look
    )
      return 0
    const age = this.time - this.recognitionAt
    return this.handSide * smooth(age, 0, 0.18) * (1 - smooth(age, 0.76, 1.12))
  }
  private reserveUntil = 0
  private attack = 0
  private banked = 0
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
  finalCarve = 0
  private releaseDrive = 0
  private alongside = false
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
  private iceAnnounced = false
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
  brace = 0
  private gripSide = 0
  private brakingDelay = 0
  echo = 0
  echoFan?: { s: number; x: number; speed: number; side: number }
  answer?: 'hit' | 'dodge' | 'far' | 'together' | 'apart'
  get waveToFriend() {
    const move = this.recording?.move
    if (!move) return 0
    const since = this.elapsed - move.time
    return (move.side || 1) * smooth(since, -1.14, -0.91) * (1 - smooth(since, -0.62, -0.27))
  }
  private watchedCarves = 0
  private shadowCharge = 0
  private shadowAt = -10
  get slingshot() {
    const t = this.time - this.shadowAt
    return smooth(t, 0, 0.24) * (1 - smooth(t, 0.78, 1.52))
  }
  learnedAt = -10
  get lampPause() {
    const t = this.time - this.lookedAt
    return this.waited && this.index === 2 ? smooth(t, 0.6, 1.3) * (1 - smooth(t, 2.4, 3.4)) : 0
  }
  get lanterns() {
    if (this.index === 2) return this.lampPause
    const s = this.blue.s
    return this.last && this.remember && this.memories.waited
      ? smooth(s, 75, 106) * (1 - smooth(s, 145, 180))
      : 0
  }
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
    if (this.retries) return 0
    return this.last ? 0 : this.chase ? 0.24 : this.index === 0 ? 0.99 : 0.67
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
    return 1 - smooth(Math.abs(this.gap), 4, 18)
  }
  // Set the new outfits and the sprint framing behind the portrait. The
  // skiers only accelerate when the race clock resumes.
  private get revealingYouth() {
    return this.cutin?.event === 'cutin_old' && this.cutTime >= this.cutin.duration / 2
  }
  get winter() {
    if (!this.last) return this.stage.age
    if (!this.insertIndex) return this.revealingYouth ? 24 : 74
    const asBoy = this.cutin?.event === 'cutin_kid' && this.cutTime >= 0.09
    return this.insertIndex === inserts.length || asBoy ? 11 : 24
  }
  // Keep the same steering range. Younger knees can pick up the new edge
  // sooner, including when the skiers turn young again on the last run.
  private get edgeResponse() {
    const age = this.winter
    return age === 11 ? 12.5 : age === 24 ? 13 : age === 61 ? 10.5 : 9.5
  }
  get steeringLimit() {
    return halfWidth(this.blue.s, this.index) + (this.index === 2 ? 0.52 : 1.18)
  }
  get closeup() {
    if (this.cutin?.event === 'cutin_old') return true
    return (
      Math.abs(this.gap) < 5 &&
      Math.abs(this.orange.x - this.blue.x) < 5 &&
      (this.cutin?.event !== 'cutin_youth' || !!(this.pairSide && this.orange.airDuration))
    )
  }
  get treeVisibility() {
    if (!this.obstacleTreeS) return 0
    return 1 - smooth(this.obstacleTreeS - this.blue.s, 90, 107)
  }
  get kick() {
    if (this.revealingYouth) return 1
    return this.sprintAt < 0 ? 0 : 1 - smooth(this.time - this.sprintAt, 0.07, 0.68)
  }
  private slipAt = 0
  get gripFrame() {
    if (this.chasePhase === 'grabbing') {
      // Snow drag buys a little more time. The open palm belongs to release.
      return Math.min(g.empty - 1, g.first + (this.grabTime - this.brakingDelay - 0.3) * g.fps)
    }
    return this.slipAt + this.releaseTime * g.fps
  }
  get shot() {
    return this.chasePhase === 'white' ? 'white' : gripShot(this.gripFrame)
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
  // One short, smooth hold over each scenic crossing. The portrait in the
  // cloud jump already holds the image, so it keeps its own clock.
  get flightHold() {
    const f = this.blue
    if (!f.airDuration || this.cutin) return 0
    const crossing = cliffs[this.index].find((c) => c.s === f.launchS)
    if (!crossing || crossing.kind === 'cloud') return 0
    const t = f.airTime - f.airDuration * 0.4
    return smooth(t, -0.15, -0.055) * (1 - smooth(t, 0.065, 0.16))
  }
  get canWait() {
    return (
      this.index === 2 &&
      !this.retries &&
      !this.mirror &&
      !this.waited &&
      this.slippedAt >= 0 &&
      this.time - this.slippedAt < 2 &&
      !this.blue.airDuration &&
      this.gap < -0.3 &&
      this.gap >= -5
    )
  }
  get stumble() {
    const t = this.time - this.slippedAt
    return smooth(t, 0, 0.13) * (1 - smooth(t, 0.29, 0.84))
  }
  get teasing() {
    const t = this.time - this.lookedAt
    return t > 0.3 && t < (this.waited ? 1.41 : 2.45)
  }
  get answering() {
    const t = this.time - this.lookedAt
    return this.waited && t >= 1.53 && t < 2.73
  }
  get waitLook() {
    const t = this.time - this.lookedAt
    return smooth(t, 0, 0.24) * (1 - smooth(t, 0.99, 1.36)) * (1 - smooth(this.gap, 0, 1))
  }
  get beckon() {
    return this.index === 2 && this.calling && this.orange.s < nightJump.s && !this.prank.active
      ? this.glance * (1 - this.orange.tuck)
      : 0
  }
  get wave() {
    const t = this.time - this.lookedAt
    return smooth(t, 0.27, 0.45) * (1 - smooth(t, 0.67, 0.86))
  }
  get rejoin() {
    const t = this.time - this.rejoinedAt
    return smooth(t, 0, 0.17) * (1 - smooth(t, 0.53, 0.78))
  }
  get assisted() {
    return this.retries >= 2
  }
  get finalBend() {
    return this.stage.length - 6.9 * this.stage.pace
  }
  constructor(index: number, retries = 0, memories: RunMemories = newMemories(), recording?: GhostTape) {
    this.memories = memories
    this.recording = recording
    if (recording) {
      this.blue.x = 1.54
      this.orange.x = -1.54
    }
    this.index = index
    this.retries = retries
    this.stage = runs[index]
    if (this.last) {
      // Chuan passed the tree on the right, the sled on the left.
      this.blue.x = 1.54
      this.orange.x = -1.5
    }
    this.wake = new Wake(this.stage.length, this.orange.x)
    if (retries) {
      this.nextTimber = timber.length
      // A rolling restart. They take the last bend together, with 35 still in front.
      const me = this.blue,
        pal = this.orange
      me.s = this.finalBend
      pal.s = me.s + 3.1
      me.speed = pal.speed = this.stage.pace
      me.x = index === 2 ? 2.6 : index === 1 ? -1.8 : -1.2
      pal.x = index === 2 ? nightLine(pal.s) : 1.6
      this.nextChallenge = challenges[index].filter((s) => s <= pal.s + 28).length
      this.wake.record(me.s - 29, pal.x, pal.s + 1, pal.x)
    }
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
    if (this.last) {
      if (before === 0) emit('start')
      if (before < pursuitDelay && this.time >= pursuitDelay) emit('pursue')
    } else if (before < this.startAt) {
      if (this.racing && !this.mirror) pal.s = 0.51 * smooth(this.time / this.startAt, 0, 1)
      if (!this.playing) {
        if (this.index === 0) this.salute.tick(this, emit)
        return
      }
      emit('start')
      dt = this.elapsed
      if (dt < 1e-8) return
    }
    this.splash = Math.max(0, this.splash - 2.4 * dt)
    this.impact = Math.max(0, this.impact - (this.racing ? 1.25 : 2.15) * dt)
    let steer = input.target === undefined ? input.steer : clamp((input.target - me.x) * 0.64, -1, 1)
    if (this.assisted && input.tuck) {
      const s = me.s + 10
      const guide = this.index === 0 ? iceLine(s).x : this.index === 1 ? (s < 972 ? -3.85 : 3.4) : 0
      steer = clamp(0.55 * steer + clamp((guide - me.x) * 0.51, -0.87, 0.87), -1, 1)
    } else if (this.index === 1 && me.s > 961 && !steer && !me.airDuration) {
      // The receiving slope is banked toward the fast line. Letting go of
      // the arrows straightens the skis after a long airborne turn.
      const slope = smooth(me.s, 961, 997) * (1 - smooth(me.s, 1040, 1065))
      steer = clamp((3.4 - me.x) * 0.19, -0.53, 0.53) * slope
    } else if (this.index === 0 && !steer && this.ice > 0) {
      // The grooves hold the skier on the ice after a short key press.
      steer = clamp((iceLine(me.s + 4).x - me.x) * 0.34, -0.48, 0.48) * this.ice
    }
    me.tuck = damp(me.tuck, +input.tuck, input.tuck ? 12 : 9, dt)
    if (!this.chase || this.chasePhase === 'approach') {
      // On a cliff the arrows are primarily a pose input. A short turn
      // before takeoff cannot carry the skier all the way across the landing.
      const aloft = me.airDuration > 0
      const travel = steer * (aloft ? 3.65 : 11.65 - 2 * me.tuck)
      const response = this.edgeResponse
      me.lateral = damp(me.lateral, travel, aloft ? 5.1 : response, dt)
      const limit = this.steeringLimit
      me.x = clamp(me.x + me.lateral * dt, -limit, limit)
      // A bank absorbs the outward slide. Don't store a sideways impulse
      // that the next turn has to overcome, or spray while pinned to it.
      if (!aloft && Math.abs(me.x) === limit && me.x * me.lateral > 0) me.lateral = 0
      if (this.index === 1 && island(me.s) > 0) {
        if (!this.playerSide) this.playerSide = me.x > 0 ? 1 : -1
        me.x = onBranch(me.s, me.x, this.playerSide)
      }
      me.lean = damp(me.lean, me.lateral / 11.65, aloft ? 8.2 : response * 0.85, dt)
    }
    if (this.chase) {
      this.pursuit(dt, input, emit)
      return
    }
    const previousLift = me.lift
    this.technique(dt, input, steer, emit)
    this.race(dt, emit)
    if (this.remember && this.recognitionAt < 0) {
      if (this.index === 1 && this.memories.prankSide && this.prank.available(this))
        this.handSide = this.memories.prankSide
      if (
        this.last &&
        this.memories.prankSide &&
        me.s > 460 &&
        me.s < 524 &&
        !this.prank.active &&
        !me.airDuration &&
        !pal.airDuration &&
        Math.abs(this.gap) < 5.6
      )
        this.handSide = this.memories.prankSide
      if (this.handSide) this.recognitionAt = this.time
    }
    if (this.mirror) this.echoSpray(emit)
    else this.prank.tick(this, emit, input.prank)
    this.salute.tick(this, emit)
    if (this.last) {
      const insert = inserts[this.insertIndex]
      const atCrest = me.launchS === memoryJumps[1].s && me.airTime > 0.3 && me.lift <= previousLift
      if (insert && (insert.at === 'apex' ? atCrest : this.fraction >= insert.at)) {
        this.cutin = insert
        this.cutTime = 0
        emit(insert.event)
      }
    }
    // With no room for another pass, 35 skids to a halt short of the ribbon.
    const remaining = this.stage.length - pal.s
    const outOfReach = !me.finishTime && remaining < 7.4 && this.gap > 0.35 * remaining
    if (this.recording) {
      if (me.finishTime) {
        pal.finishTime = this.recording.finish
        this.done = true
        emit('line')
      }
    } else if (this.racing && (outOfReach || (pal.finishTime && this.delta < 0))) {
      pal.s = Math.min(pal.s, this.stage.length - 0.14)
      this.done = true
      this.retry = true
      emit('retry_taunt')
    } else if (me.finishTime && pal.finishTime) {
      this.done = true
      emit('line')
    }
  }
  private echoSpray(emit: Emit) {
    // Reproduce the recorded skier's cut in its original direction. Whether
    // the new opponent catches the snow depends on where they are now.
    const p = this.prank
    const move = this.recording!.move
    if (move && !this.answer && move.kind !== 'spray' && this.elapsed >= move.time) {
      const close = Math.abs(this.gap) < 5 && Math.abs(this.blue.x - this.orange.x) < 5
      const matched =
        move.kind === 'wait' ||
        (move.kind === 'jump' ? this.blue.lift > 0.46 : this.blue.lean * move.side > 0.32)
      this.answer = close && matched ? 'together' : 'apart'
    }
    if ((this.echo === 1 || this.echo === 4) && this.time - p.sprayedAt > 1) {
      // The recorded edge, including its sub-frame start, fixes the whole
      // spray. Chuan cannot swivel towards the new player in mid-flight.
      p.fanSide = p.side = this.echo === 4 ? -1 : 1
      const spray = recordedSpray(this.recording!, this.elapsed, p.side)
      this.echoFan = spray
      p.sprayedAt = this.startAt + spray.time
      p.result = undefined
      emit('spray')
    }
    if (!this.echoFan) return
    const age = this.time - p.sprayedAt
    const shot = this.echoFan
    if (!p.result && age >= 0.32) {
      const lane = (this.blue.x - shot.x) * shot.side
      p.result =
        Math.abs(this.blue.s - shot.s - shot.speed * age) > 3.8
          ? 'far'
          : lane > 0.26 && lane < 3.97 && this.blue.lift < 1.12
            ? 'hit'
            : 'dodge'
      if (p.result === 'hit') emit('echo_hit')
      if (move?.kind === 'spray' && Math.abs(p.sprayedAt - this.startAt - move.time) < 0.08)
        this.answer = p.result
    }
    p.since = age
    p.cut = p.dip = smooth(age, 0, 0.09) * (1 - smooth(age, 0.29, 0.52))
    p.fan = p.cut
    p.flinch = p.result === 'hit' ? smooth(age, 0.25, 0.43) * (1 - smooth(age, 0.72, 0.92)) : 0
  }

  private learn(move: RunMemories['signature']) {
    if (!this.remember || this.memories.signature || !this.racing) return
    this.memories.signature = move
    this.learnedAt = this.time
  }

  private technique(dt: number, input: Input, steer: number, emit: Emit) {
    const me = this.blue,
      pal = this.orange
    if ((input.released || (this.held && !input.tuck)) && me.tuck > 0.5) {
      this.releasedAt = this.time
      if (this.canWait) this.easingAt = this.time
      if (me.release(this.index)) {
        if (this.canopyJump) me.reachCanopy()
        if (this.index === 1 && me.launchS === cliffs[1][1].s) this.mistJump = true
        if (!this.retries) this.flow.hit('pop')
        this.learn('jump')
        emit('pop')
      }
    }
    if ((input.pressed || (!this.held && input.tuck)) && me.airDuration) this.trickUntil = this.time + 0.32
    this.held = input.tuck
    if ((Math.abs(steer) > 0.25 || this.time < this.trickUntil) && me.style(steer, this.winter === 24)) {
      if (!this.retries) this.flow.hit('trick')
      if (this.index === 0 && this.remember) {
        this.memories.airTrick11 = true
        this.trickLip = me.launchS
      }
      emit('trick')
    }
    const showOff = this.last
      ? pal.airTime > 0.26
      : me.trick > 0.08 || (this.winter === 24 && pal.airTime > 0.32)
    if (showOff && !this.mirror) pal.style(0, false)
    this.dive = diveAt(me.s, this.index)
    this.nearMiss = Math.max(0, this.nearMiss - dt)
    this.carveBoost = Math.max(0, this.carveBoost - dt)
    const edge = Math.abs(me.lean)
    if (me.airDuration || this.impact || Math.abs(me.x) > halfWidth(me.s, this.index)) {
      this.carveLoad = 0
    } else if (edge > 0.58 && Math.abs(me.lateral) > 6) {
      if (this.carveSign !== Math.sign(me.lean)) this.carveLoad = 0
      this.carveSign = Math.sign(me.lean)
      this.carveLoad = Math.min(1, this.carveLoad + dt / 0.45)
      if (this.carveLoad > 1 - 1e-9) this.carveLoad = 1
    } else if (edge < 0.24) {
      // Releasing the edge (including groove assist) lets the skis run.
      // Pushing straight into opposing pressure spends the stored energy.
      if (this.carveLoad >= 1 && (this.last || (Math.abs(steer) < 0.55 && this.carvingLine))) {
        if (!this.retries) this.flow.hit('carve')
        this.carveBoost = this.flow.tier === 3 ? 1.08 : 0.9
        if (++this.watchedCarves >= 2) this.learn('carve')
        emit('carve')
      }
      this.carveLoad = 0
    } else if (this.carveLoad < 1) this.carveLoad = 0
    if (me.speed <= 22 || me.airDuration || me.elevated || this.time - this.nearAt < 1.5) return

    const passes = (s: number) => me.s < s && me.s + me.speed * dt >= s
    const skim = (offset: number, min: number, max: number, forest = false) => {
      if (Math.abs(offset) < min || Math.abs(offset) > max) return
      this.nearSide = Math.sign(offset)
      this.nearMiss = 0.85
      this.nearAt = this.time
      if (!this.retries) {
        this.flow.hit('near')
        if (forest) {
          this.forestAt = this.time
          this.forestS = me.s
          this.forestSide = this.nearSide
          this.forestPasses++
        }
      }
      emit('near')
    }
    if (this.index === 1) {
      if (passes(147)) skim(Math.sign(me.x) * 8.25 - me.x, 0.68, 1.6)
      if (passes(314)) skim(-me.x, 2.65, 4.18)
      for (const pine of forkPines) if (passes(pine.s)) skim(pine.x - me.x, 1.19, 1.87)
    } else if (this.index === 2) {
      for (const post of nightPosts) if (passes(post)) skim(Math.sign(me.x) * 4.04 - me.x, 0.42, 1.2, true)
      for (const log of timber)
        if (passes(log.s - 1.1) && (me.x - log.tip) * log.side <= -0.4) skim(log.tip - me.x, 0.4, 1.4, true)
    }
    if (this.last && Math.abs(this.gap) > 2.4) this.alongside = false
    if (!this.nearMiss && !this.alongside && Math.abs(this.gap) < 0.54 && !pal.airDuration) {
      skim(pal.x - me.x, 1.1, 1.96)
      this.alongside = this.last && this.nearMiss > 0
    }
  }

  private challengeEffort() {
    const pal = this.orange,
      i = this.index
    const behind = this.gap > 7.5 && pal.s < this.stage.length - 107
    const marked = pal.s >= challenges[i][this.nextChallenge]
    // At the lamps he looks back only when the player actually fell behind.
    const recovered = this.slippedAt + 0.94
    const missed = this.slippedAt >= 0 && this.time >= recovered && this.lastCall < recovered
    if (
      marked ||
      (behind && (missed || (this.time - this.lastCall > 5 && this.time - this.turnedAt > 3.4)))
    ) {
      if (marked) this.nextChallenge++
      this.turnedAt = this.time
      this.glanceSide = pal.x >= this.blue.x ? 1 : -1
      this.attack = marked ? 1 - smooth(this.gap, -1.2, 6) : 0
      this.calling = behind
      if (behind) this.lastCall = this.time
    }
    const t = this.time - this.turnedAt
    const end = lookSeconds[i] + (this.calling ? 0.46 : 0)
    const setup = smooth(t, 0, 0.24) * (1 - smooth(t, end - 0.24, end))
    // Keep the approach speed on the first youth bend, but let the prank
    // supply the single, readable glance instead of turning his head twice.
    this.glance = i === 1 && this.nextChallenge === 1 && !this.calling ? 0 : setup
    if (t >= end + 0.25) this.calling = false
    const drag = setup * (this.calling ? (i === 0 ? 1.85 : 3.05) : 0.85)
    if (this.slippedAt >= 0) {
      // He misses the landing boost. The next pole strokes bring him back,
      // easing off when Chuan is already a long way behind.
      const age = this.time - this.slippedAt
      this.charge = smooth(age, 1, 1.68) * (1 - smooth(age, 2.4, 2.75)) * (1 - smooth(this.gap, 5, 9))
      return 6 * this.charge - drag - 1.6 * this.stumble
    }
    const sprint = i === 0 ? (pal.s < 300 ? 4.45 : 4.1) : i === 1 ? 3.85 : 2.15
    this.charge = this.attack * smooth(t, end - 0.2, end + 0.17) * (1 - smooth(t, end + 1.09, end + 1.68))
    return this.charge * sprint - drag
  }
  private race(dt: number, emit: Emit) {
    const { blue: me, orange: pal, index: i } = this
    me.coast(dt)
    pal.coast(dt)
    const t = this.elapsed,
      s = me.s,
      pace = this.stage.pace
    const edgeLoss = 3.4 * smooth(Math.abs(me.x) - halfWidth(s, i), i === 2 ? -0.58 : -0.16, 1.7)
    const slant = Math.abs(me.lean)
    const gap = this.gap
    const onTrail = i === 2 || (this.last && gap >= 1)
    const alignment = onTrail ? 1 - smooth(Math.abs(me.x - this.wake.at(s)), 0.73, i === 2 ? 3.24 : 1.44) : 0
    const pull =
      alignment *
      (this.last ? smooth(gap, 0.47, 1.75) : smooth(gap, 1.28, 3.32)) *
      (1 - smooth(gap, 11, 20)) *
      (1 - smooth(this.impact, 0, 0.14))
    this.draft = onTrail ? damp(this.draft, pull, i === 2 && pull < this.draft ? 3.1 : 9, dt) : 0
    if (this.draft > 0.57 && !this.inWake) {
      this.inWake = true
      emit('draft')
    }
    if (this.draft < 0.17) this.inWake = false

    let line: number
    if (this.last) {
      // Xiaoman starts half a beat late. He plants both poles before the
      // lanterns, then takes a wide line to give Chuan a clean inside pass.
      const p = pal.s
      const age = t - pursuitDelay
      const reach = smooth(age, 0, 0.78)
      const push = reach * (1 - smooth(p, 106, 151))
      const chase = smooth(-gap, 1.85, 6) * smooth(p, 128, 196)
      // Load the outside ski while carving, then release once. Xiaoman
      // commits harder when Chuan has charged a carve alongside him.
      const finish = smooth(p, 674, 691) * (1 - smooth(p, 718, 743))
      this.finalCarve = smooth(p, 649, 668) * (1 - smooth(p, 680, 700))
      const challenge = Math.abs(gap) < 8 && (this.carveLoad === 1 || this.carveBoost > 0) ? 1.64 : 0
      const effort = 3.23 + 4.32 * smooth(-gap, -1.4, 4.6) + challenge
      this.releaseDrive = Math.max(this.releaseDrive, this.finalCarve * paceScale * effort)
      this.charge = Math.max(push, chase, finish)
      this.glance = smooth(p, 72, 86) * (1 - smooth(p, 97, 113)) * (1 - smooth(Math.abs(gap), 3, 6))
      this.glanceSide = pal.x >= me.x ? 1 : -1
      if (age > 0) {
        const drive =
          pace +
          1.75 * diveAt(p, i) +
          2.35 * push +
          0.68 * smooth(p, 194, 205) * (1 - smooth(p, 277, 292)) +
          4.26 * chase +
          this.releaseDrive * finish
        pal.speed = damp(pal.speed, drive, 2.1, Math.min(dt, age))
      }

      // Draft on the actual track and take the inside of each bend. Both
      // skiers keep their normal landing and edge boosts through the finish.
      const curvature = centre(s - 12, i) + centre(s + 12, i) - 2 * centre(s, i)
      const inside = clamp(curvature * Math.sign(me.x) * Math.max(0, Math.abs(me.x) - 1.6) * 0.86, 0, 1)
      const youth = smooth(s, 188, 214) * (1 - smooth(s, 315, 358))
      const recovery = smooth(s, 428, 465) * (1 - smooth(s, 555, 600))
      const target =
        pace +
        1.75 * this.dive -
        1.65 * (1 - me.tuck) +
        me.tuck *
          (youth * (2.05 * this.draft + 1.6 * inside) +
            recovery * (0.14 + 1.18 * inside + 2.2 * smooth(gap, 0.7, 6))) -
        0.92 * slant -
        0.18 * edgeLoss
      me.speed = damp(me.speed, target, 1.3 + 2.35 * smooth(s, 15, 34), dt)
      line = -3.46 * Math.sin(p * 0.036 + 0.47)
      line = mix(line, 1.28, smooth(p, 323, 358) * (1 - smooth(p, 423, 455)))
      const meet = smooth(p, 500, 544) * (1 - smooth(p, 565, 590)) * (1 - smooth(Math.abs(gap), 4, 8))
      line = mix(line, me.x + (pal.x >= me.x ? 1.94 : -1.94), meet)
      const entry = mix(-2.95, 3.8, smooth(p, 650, 681))
      line = mix(line, mix(entry, 0.34, smooth(p, 697, 741)), smooth(p, 578, 609))
      if (this.remember && this.memories.sameFork24)
        line -= 1.4 * smooth(p, 630, 645) * (1 - smooth(p, 658, 675))
      // The last curve still belongs to Xiaoman. The way he enters it is Chuan's.
      if (this.rememberedMove === 'carve') {
        line -= 2.6 * smooth(p, 628, 646) * (1 - smooth(p, 656, 675))
      } else if (this.rememberedMove === 'draft' && gap < 0) {
        const wake = smooth(p, 575, 605) * (1 - smooth(p, 653, 679))
        line = mix(line, me.x, wake)
      }
      if (this.remember && this.memories.waited) {
        // The lanterns echo the pause made in the night race.
        const look = smooth(p, 113, 121) * (1 - smooth(p, 140, 147))
        this.glance = Math.max(this.glance, look)
        pal.speed -= 1.4 * look * dt
      }
    } else {
      const effort = this.mirror ? 0 : this.challengeEffort()
      const fall = this.dive * 3.2
      const chaseJump = i === 0 ? smooth(pal.s, 182, 210) * (1 - smooth(pal.s, 239, 254)) : 0
      const kidRush = i === 0 ? smooth(pal.s, 129, 147) * (1 - smooth(pal.s, 188, 210)) : 0
      const creekRunup = i === 0 ? smooth(pal.s, 348, 366) * (1 - smooth(pal.s, 415, 437)) : 0
      const kick =
        4.4 * kidRush + 2.62 * chaseJump + 1.68 * creekRunup + (i === 0 ? 1.35 : 2.6) * Math.exp(-pal.s / 40)
      const rhythm = 0.7 * Math.sin(t * 1.31) - 0.45 * Math.sin(t * 2.25)
      const finishPush = smooth(pal.s, this.stage.length - 103, this.stage.length - 46)
      let racePace =
        pace +
        kick +
        effort +
        rhythm +
        3.2 * diveAt(pal.s, i) +
        finishPush * (i === 1 ? 1.12 : i === 0 ? 0.88 : 0.29)
      if (i === 0) {
        // Carry the landing into a short burst beside Chuan. Adjust only the
        // rival's effort; nobody is repositioned to make the snow connect.
        const beside =
          smooth(pal.s, 118, 135) * (1 - smooth(pal.s, 190, 217)) * (1 - smooth(Math.abs(gap), 5, 7.5))
        const dart = me.speed + clamp((1.85 - gap) * 2.75, -4, 9.6)
        racePace = mix(racePace, dart, beside)
      }
      pal.speed = damp(pal.speed, racePace, 2.85, dt)
      let drive = pace * (0.84 + 0.16 * me.tuck) + fall - 0.21 * slant - 0.75 * edgeLoss
      if (i === 0) {
        const { ice, powder } = me.elevated ? { ice: 0, powder: 0 } : bendSurface(s, me.x)
        this.ice = ice
        this.powder = powder
        drive += ice * (1.86 + 0.87 * me.tuck) - powder * 1.38
        line = 1.05 + 1.86 * Math.sin(pal.s * 0.046)
      } else if (i === 1) {
        // He commits to the line you were taking. You can change it after his glance.
        const trap = pal.s < 120 ? 16 : pal.s < 460 ? 148 : pal.s < 815 ? 505 : 865
        if (pal.s >= trap && this.blockAt !== trap) {
          this.blockAt = trap
          this.blockTarget = clamp(me.x, -6.55, 6.55)
        }
        const cutting = smooth(pal.s, trap, trap + 14) * (1 - smooth(pal.s, trap + 47, trap + 65))
        line = mix(1.4 + 1.68 * Math.sin(pal.s * 0.045), this.blockTarget, cutting)
        if (!this.rivalSide && pal.s >= 268) this.rivalSide = me.x > 0 ? -1 : 1
        const fork = smooth(pal.s, 268, 319) * (1 - smooth(pal.s, 438, 490))
        line = mix(line, this.rivalSide * 8, fork)
        if (this.remember && this.playerSide === this.rivalSide && s >= 295 && s < 450) {
          this.alongsideAtFork = Math.abs(gap) < 5 ? this.alongsideAtFork + dt : 0
          if (this.alongsideAtFork >= 1.5) this.memories.sameFork24 = true
          if (this.memories.sameFork24) line += this.rivalSide * 1.2 * fork
        }
        const checked =
          (this.mirror ? 0 : cutting) *
          smooth(gap, 0.1, 1.85) *
          (1 - smooth(gap, 5, 11)) *
          (1 - smooth(Math.abs(me.x - pal.x), 0.74, 2.3))
        if (this.blocked < 0.48 && checked >= 0.48) emit('block')
        this.blocked = checked
        this.ice = sunsetLine(s, me.x)
        this.powder = deepSnow(s, me.x)
        if (s > 852 && s < 953) this.banked = Math.max(this.banked, smooth(-me.x, 0.4, 2.1) * me.tuck)
        const packed = s > 960 ? 3.18 + this.banked * 5.4 : s > 292 && s < 462 ? 3.54 : s < 790 ? 1.68 : 2.3
        drive += packed * this.ice - 0.33 - 3.18 * checked - 1.12 * this.powder
      } else {
        line = nightLine(pal.s + 5)
        if (this.remember && Math.abs(gap) < 5 && Math.abs(me.x) < 2.2) {
          const water = smooth(pal.s, 518, 534) * (1 - smooth(pal.s, 554, 576))
          line = mix(line, me.x < -0.65 ? 1.32 : -1.32, water)
        }
        if (this.draft > 0.33) this.reserveUntil = this.time + 1.25
        const relaxing = this.time < this.reserveUntil && this.momentum > this.draft * me.tuck
        if (!relaxing)
          this.momentum = damp(this.momentum, this.draft * me.tuck, this.draft > 0.27 ? 0.65 : 0.14, dt)
        // Through the trees only time in the moving wake builds reserve.
        if (s < 370) this.banked += dt * this.draft * me.tuck
        // A rolling restart skips the whole approach, so start it at full reserve.
        const reserve = this.retries ? 1 : smooth(this.banked, 6.5, 10)
        this.ice = nightWater(s, me.x)
        drive +=
          -0.82 -
          3.05 * this.impact +
          (2.26 * this.draft + 1.54 * this.momentum) * smooth(gap, 1.35, 5.85) +
          1.95 * reserve * smooth(s, 517, 566) * me.tuck +
          this.ice * (2.85 + 2.05 * reserve + 0.54 * this.momentum)
        const log = timber[this.nextTimber]
        if (log && s + me.speed * dt >= log.s - 1.1) {
          this.nextTimber++
          if ((me.x - log.tip) * log.side > -0.4) {
            this.branchHit = log.s
            this.momentum *= 0.82
            this.banked *= 0.82
            me.speed *= 0.91
            me.lateral = -log.side * 3.4
            this.impact = 1
            this.carveBoost = this.nearMiss = 0
            this.flow.hit('brush')
            emit('brush')
          }
        }
      }
      // Don't announce the lane underneath a jump. Use separate entry and
      // exit thresholds so skimming its edge only makes one contact sound.
      if (!me.airDuration) {
        if (this.ice > 0.56 && !this.iceAnnounced) {
          this.iceAnnounced = true
          emit('ice')
        }
        if (this.ice < 0.12) this.iceAnnounced = false
      }
      me.speed = damp(me.speed, drive, 2.33, dt)
    }
    if (!this.retries) {
      const onSnow = !me.airDuration && !me.elevated
      this.flow.tick(dt, onSnow ? this.ice : 0, onSnow ? this.powder : 0, edgeLoss, this.blocked)
      if (i === 2 && this.forestPasses >= 2 && this.branchHit < 0 && s < 340 && s + me.speed * dt >= 340)
        this.flow.hit('forest')
    }
    if (!this.mirror) this.steerRival(dt, line)
    if (i === 1 && !this.mirror)
      this.relay.tick(this, dt, (event) => {
        if (event !== 'relay_orange') this.flow.hit(event)
        emit(event)
      })
    const start = pal.s
    me.boost(2 * smooth(this.nearMiss, 0, 0.24) + 2.65 * smooth(this.carveBoost, 0, 0.34))
    if (me.elevated) me.boost(2.4)
    if (this.recording) {
      // The recorded time never changes. The challenger can stay in the
      // groove, then slingshot past, but has to earn each lift from scratch.
      const tuckedIn =
        gap >= 0.32 && gap <= 10 && !me.airDuration && me.tuck > 0.6 && Math.abs(me.x - this.wake.at(s)) < 1.7
      if (this.time - this.shadowAt > 3 && tuckedIn) {
        this.shadowCharge += dt
        if (this.shadowCharge >= 0.36) {
          this.shadowAt = this.time
          this.shadowCharge = 0
          this.flow.hit('relay_blue')
          emit('relay_blue')
        }
      } else this.shadowCharge = Math.max(0, this.shadowCharge - 2 * dt)
      me.boost(8.2 * this.slingshot)
      this.echo = followTape(this.recording, pal, t)
    } else {
      const jumped = pal.advance(
        dt,
        t,
        i,
        this.last && this.rememberedMove === 'jump' && pal.s >= memoryJumps[2].s - 2,
        i !== 2
      )
      if (jumped && this.remember && this.trickLip && pal.launchS > this.trickLip) {
        this.copiedLip = pal.launchS
        this.trickLip = 0
      }
    }
    if (!this.mirror && i === 2 && pal.landing === 1 && pal.launchS === nightJump.s)
      this.slippedAt = this.time
    this.wake.record(start, pal.x - pal.lateral * dt, pal.s, pal.x)
    if (me.advance(dt, t, i, this.time - this.releasedAt <= 0.21, this.held)) {
      if (!this.retries) {
        if (me.linked) this.flow.hit('linked')
        if (me.pop) this.flow.hit('pop')
        this.canopyJump =
          i === 0 &&
          me.launchS === jumps(0)[2].s &&
          me.x <= -2.2 &&
          me.x + (Math.min(0, me.lateral) * 9) / me.speed <= -3.6
        if (this.canopyJump && (me.linked || me.pop || this.flow.tier >= 2)) me.reachCanopy()
        this.mistJump =
          i === 1 && me.launchS === cliffs[1][1].s && (this.flow.tier >= 2 || this.relay.flight || me.pop)
      }
      emit('launch')
      if (me.pop) {
        this.learn('jump')
        emit('pop')
      }
      if (this.last && me.launchS !== memoryJumps[0].s && Math.abs(this.gap) < 5) {
        this.pairSide = pal.x >= me.x ? 1 : -1
        // The shared glance in the cloud has its own cue. The creek just echoes their pose.
        if (me.launchS === memoryJumps[1].s) emit('paired')
      }
    }
    if (this.mistJump && this.mistAt < 0 && inRailMist(me.s, me.x, me.lift)) {
      this.mistAt = this.time
      if (this.remember) this.memories.trainMist24 = true
      emit('train_mist')
    }
    if (
      i === 2 &&
      this.remember &&
      this.waterAt < 0 &&
      Math.abs(this.gap) < 3.8 &&
      nightWater(me.s, me.x) > 0 &&
      nightWater(pal.s, pal.x) > 0
    ) {
      this.waterAt = this.time
      this.memories.waterSync61 = true
      emit('water_sync')
    }
    if (me.landing === 1) {
      if (me.elevated) {
        this.canopyAt = this.time
        if (this.remember) this.memories.canopy11 = true
      }
      if (me.stomp > 0 && !this.retries) {
        this.flow.hit('stomp')
        if (this.flow.tier === 3) me.extendStomp(0.15)
        if (this.mistJump && this.mistAt >= 0) me.extendStomp(0.4)
      }
      this.mistJump = this.canopyJump = false
      this.pairSide = 0
      emit('land')
      if (me.stomp > 0) emit('stomp')
    }
    if (
      i === 1 &&
      this.rejoinedAt < 0 &&
      !this.retries &&
      Math.min(me.s, pal.s) >= 450 &&
      Math.hypot(this.gap, me.x - pal.x) < 5
    )
      this.rejoinedAt = this.time
    if (this.slippedAt >= 0 && this.gap < -0.36 && this.gap >= -5 && !me.airDuration) {
      const recovery = this.time - this.slippedAt
      if (this.lookedAt < 0 && recovery >= 0.83 && recovery < 1.65) this.lookedAt = this.time
    }
    if (this.index === 2 && !this.mirror) {
      // A release at the end of the invitation can finish as he draws
      // level. Scrubbing the tuck for a frame does not count as waiting.
      if (this.held) this.easingAt = -10
      if (this.time - this.easingAt < 0.3 && me.tuck < 0.24) this.waited = true
      if (this.waited && this.remember) this.memories.waited = true
      if (this.banked > 7 && this.draft > 0.55) this.learn('draft')
    }
    if (this.racing && this.gap > 1.1) this.overtaken = false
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
    if (this.last && this.time <= pursuitDelay) return
    let clearance = 1 - smooth(gap, this.last ? 1.02 : 0.65, this.index === 0 ? 6.7 : 1.98)
    if (this.last) {
      // Open a lane on the ramp, before either ski leaves the snow.
      const lip = me.s < memoryJumps[1].s ? memoryJumps[1] : memoryJumps[2]
      if (this.pairSide) clearance = 1
      else if (me.s <= lip.s)
        clearance = Math.max(clearance, smooth(me.s, lip.s - 9, lip.s - 1) * (1 - smooth(gap, 5, 6)))
    }
    const side = this.pairSide || (pal.x >= me.x ? 1 : -1)
    const room = this.pairSide ? 1.6 : clearance * 1.86
    const old = pal.x
    if (this.index === 0) {
      line = mix(line, me.x + side * 1.83, smooth(me.s, 54, 96) * (1 - smooth(gap, 2.5, 7)))
      if (me.elevated) line = mix(line, 0.62, smooth(me.lift, 2, 6))
      const flank = smooth(pal.s, 122, 145) * (1 - smooth(pal.s, 217, 242))
      line = mix(line, me.x + side * 2.7 + me.lateral * 0.17, flank)
    }
    if (this.overtaken && this.index === 1 && this.gap < 0 && (pal.s < 175 || pal.s > 465)) {
      line = mix(line, me.x + this.passingSide * 2.48, 1 - smooth(gap, 3.1, 6.4))
    }
    if (this.index === 1 && pal.s > 135 && pal.s < 192) {
      // See the incoming edge and ski out of its way, leaving the player in control.
      const toward = Math.max(0, me.lateral * side)
      const yieldLane = smooth(toward, 0, 2) * (1 - smooth(gap, 1, 3)) * (1 - smooth(pal.s, 178, 192))
      line = mix(line, me.x + side * (2.32 + 0.18 * toward), yieldLane)
    }
    const aim = room > 0 && (line - me.x) * side < room ? me.x + side * room : line
    const bound = halfWidth(pal.s, this.index) - 0.29
    pal.x = old + clamp(damp(old, clamp(aim, -bound, bound), 5.53, dt) - old, -dt * 9.76, dt * 9.76)
    const split = this.index === 1 && island(pal.s) > 0
    if (split) {
      // A late block can leave him on the same side at the fork. Never cross the trees.
      if (old * this.rivalSide < -0.3) this.rivalSide *= -1
      pal.x = onBranch(pal.s, pal.x, this.rivalSide)
    }
    if (this.last) {
      // Xiaoman gives way first. Only at a bank can Chuan be boxed in.
      const space = 1.13 * clearance
      if (space && (pal.x - me.x) * side < space) {
        const shoulder = halfWidth(pal.s, this.index) + 1.18
        pal.x = clamp(me.x + side * space, -shoulder, shoulder)
        if ((pal.x - me.x) * side < space) me.x = pal.x - side * space
      }
    } else if ((pal.x - me.x) * side < 1.13 * clearance && clearance > 0) {
      pal.x = clamp(me.x + side * 1.13 * clearance, -bound - 0.46, bound + 0.46)
      if (split) pal.x = onBranch(pal.s, pal.x, this.rivalSide)
      me.x = pal.x - side * 1.13 * clearance
      if (this.playerSide && island(me.s) > 0) me.x = onBranch(me.s, me.x, this.playerSide)
    }
    pal.lateral = (pal.x - old) / dt
    pal.lean = damp(pal.lean, clamp(pal.lateral / 10, -1, 1), 6, dt)
    const tuck = mix(0.57 + 0.36 * Math.sin(this.elapsed * 1.94), 1, this.charge)
    pal.tuck = damp(pal.tuck, tuck * (1 - this.glance), 4, dt)
  }
  brake(dt: number) {
    this.braking += dt
    const pal = this.orange
    pal.speed = Math.min(damp(pal.speed, 0, 6.7, dt), 3.1 * (this.stage.length - pal.s))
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
        // Lean a loaded edge into the snow. The resistance fades as his boots skid.
        const effort = input.target === undefined ? input.steer : clamp((input.target - me.x) / 3, -1, 1)
        const force = smooth(this.grabTime, 0.28, 0.79) * (1 - smooth(this.grabTime, 3, 5.3))
        this.gripSide = damp(this.gripSide, effort * force, 6, dt)
        this.brace = Math.abs(this.gripSide)
        me.lean = this.gripSide * 0.54
        const resistance = 3.9 * this.brace
        this.brakingDelay += (resistance / 21.5) * dt
        me.speed = sled.speed = damp(sled.speed, 21.5 - 0.89 * brake - resistance, 9.8, dt)
        sled.s += sled.speed * dt
        me.s = damp(me.s + me.speed * dt, sled.s - 2.21, 12, dt)
        sled.x = damp(sled.x, 0.31 + 0.15 * Math.sin(this.grabTime * 6) + 1.68 * this.gripSide, 6, dt)
        me.x = damp(me.x, sled.x - 0.61, 11, dt)
        const remaining = this.obstacleTreeS - me.s
        const threat = clamp((94 - remaining) / (94 - downhill.tear), 0, 1)
        this.tension =
          0.12 * smooth(this.grabTime, 0, 1.82) + (0.88 * (Math.exp(threat * 2.3) - 1)) / Math.expm1(2.3)
        if (!held || remaining <= downhill.tear) {
          this.brace = 0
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

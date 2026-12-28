import { clamp, damp, smooth } from './course.ts'
import { Run, type Change, type Input } from './race.ts'
import { Park, angleDelta, distance, rail, pipeStrength } from './snowPark.ts'
import { Chairlift } from './chairlift.ts'
import { LowBranches } from './lowBranches.ts'
import { Snowball } from './snowball.ts'
import { across, ahead, FieldSkier, tau } from './fieldSkier.ts'
import { SnowDuel } from './snowDuel.ts'
import { Playmate } from './playmate.ts'
import { Tow } from './tow.ts'
import { Toboggan } from './toboggan.ts'
import { Avalanche } from './avalanche.ts'
import { Rockers } from './rocker.ts'
import { FieldHabits } from './fieldHabits.ts'

export type MeadowCue =
  | Change
  | 'hat_lift'
  | 'hat_pass'
  | 'hat_land'
  | 'powder_sweep'
  | 'powder_hit'
  | 'train'
  | 'board'
  | 'roller'
  | 'arrive'
  | 'twig'
  | 'branch_hit'
  | 'branch_land'
  | 'roll'
  | 'crack'
  | 'burst'
  | 'sling'
  | 'grip_pole'
  | 'runner_land'
  | 'slab'
  | 'slide'
  | 'rocker'
  | 'springboard'
export type MeadowAction = (event: MeadowCue, body: Run, pan?: number, weight?: number) => void

export class MeadowPlay {
  readonly run = new Run(1)
  readonly park = new Park()
  gladeAt = -100
  readonly chuan = new FieldSkier(1, this.run.blue, 1.54)
  readonly xiao = new FieldSkier(-1, this.run.orange, -1.5)
  readonly friend = new Playmate(this.chuan, this.xiao, this.park)
  readonly lift = new Chairlift()
  readonly trees = new LowBranches()
  readonly ball = new Snowball()
  readonly tow = new Tow()
  readonly sled = new Toboggan()
  readonly slide = new Avalanche()
  readonly rockers = new Rockers()
  readonly habits = new FieldHabits()
  readonly options = { pole: true, sled: true, rescue: true, habits: true }
  readonly duel: SnowDuel
  private charge = 0
  private turnArc = 0
  private saluteAt = -10
  private deckAt = -100
  private crossedAt = -100
  private remainder = 0
  private pendingThrow = false
  private pendingJump = false
  private pendingPress = false
  private freeTime = 0
  private tipAt = Infinity
  private crossingTime = -100
  private whistle = false
  private sounded = false
  get trainX() {
    return 18 * (this.run.time - this.crossingTime) - 6
  }
  private discovered = false
  circle = 0
  radius = 0
  cameraHeading = 0

  readonly action: MeadowAction
  constructor(action: MeadowAction) {
    this.action = action

    this.duel = new SnowDuel(this.run, this.chuan, this.xiao, this.friend, this.park, action)
  }
  get marks() {
    return this.park.marks
  }
  get hat() {
    return this.duel.hat
  }
  get canSpray() {
    return (
      !this.slide.busy &&
      !this.rockers.loading &&
      !this.sled.riding &&
      !this.tow.joined &&
      !this.ball.rolling &&
      !this.lift.riding &&
      !this.chuan.rest &&
      this.duel.canThrow
    )
  }
  get hint() {
    const t = this.run.time
    if (this.rockers.active) return this.rockers.hint
    if (this.slide.busy) return this.slide.invitation(t) || this.slide.hint
    if (this.lift.riding) return this.lift.phase > 0.8 && this.lift.phase < 3.5 ? '俯身直接到山顶' : ''
    if (this.sled.riding || this.sled.waiting) return this.sled.hint
    if (this.chuan.rest || this.ball.rolling || this.chuan.recovery) return ''
    if (t < this.duel.until) return this.duel.notice
    if (this.tow.active) return this.tow.hint
    const a = this.run.blue
    if (
      a.landing ||
      a.airDuration ||
      Math.abs(a.lean) > 0.29 ||
      this.friend.intent === 'quiet' ||
      this.friend.intent === 'find'
    )
      return ''
    if (this.duel.warning) return this.charge > 0.27 ? '松开俯身　跳过他的反击' : '小满要还手了　按住俯身'
    if (this.canSpray && this.hat === -1 && !this.discovered && t - this.tipAt < 1.86)
      return '贴近他，扬雪抢帽'
    return this.friend.guide.hint(t)
  }
  get nearby() {
    if (this.rockers.active)
      return '和小满分站木板两边。第一块你踩他飞，下一块他踩你飞。俯身冲上去，能弹得更高。'
    if (this.slide.busy) return '看清谁在前面。靠近横过来的雪杖再按俯身，也能从两旁滑出去。'
    if (this.sled.riding) return '左右掌舵，小满举杖时按住俯身。想提前下车，点「下车」。'
    if (this.sled.waiting) return '停在木雪橇边，等小满拍座位，再点一下俯身上车。'
    if (this.tow.active) return '贴近伸来的雪杖，按住俯身。一起压弯，再松手把外侧的人送出去。'
    if (this.lift.riding) return '坐到山顶，或者点一下俯身直接到站。'
    if (this.chuan.s > 562) return '红白线间松手等缆车。左侧去清晨，右侧看极光，中间随时间换景。'
    if (this.chuan.s < 51 && this.chuan.x < -7) return '往左穿过灯串，有两块木跷板。小满踩橙板，你踩蓝板。'
    if (this.park.light === 'dawn' && this.chuan.s < 155) return '晨光里，冰湖左岸有一条结冰的小溪。'
    return this.friend.guide.nearby(this.chuan)
  }
  resetControls() {
    this.cancelTuck()
    this.pendingThrow = false
  }
  cancelTuck() {
    this.charge = 0
    this.pendingJump = this.pendingPress = false
  }
  tick(dt: number, input: Input) {
    this.pendingPress ||= !!input.pressed
    this.pendingJump ||= !!input.released
    this.pendingThrow ||= !!input.prank
    this.remainder += dt
    const step = 1 / 120
    while (this.remainder + 1e-9 >= step) {
      this.advance(step, input)
      this.pendingJump = this.pendingThrow = this.pendingPress = false
      this.remainder -= step
    }
  }

  private advance(dt: number, input: Input) {
    const { chuan: me, xiao: pal, run: r, duel, lift } = this
    r.time += dt
    const t = r.time
    const axis = input.target === undefined ? input.steer : clamp(input.target / 5.6, -1, 1)
    const a = r.blue,
      b = r.orange
    if (lift.riding) {
      if (lift.ride(t, this.pendingPress, me, pal)) this.action('roller', r)
      if (!lift.riding) {
        this.cameraHeading = me.heading
        this.friend.release(t)
        if (this.options.habits) this.habits.nextLap()
        this.action('arrive', r)
      }
      return
    }
    if (this.sled.riding) {
      this.sled.tick(this, dt, axis, this.pendingPress, input.tuck, this.pendingThrow)
      return
    }
    const consumed =
      lift.consume(input.tuck, this.pendingJump) || this.sled.consumeTuck(input.tuck, this.pendingJump)
    const tuck = input.tuck && !consumed
    lift.dwell(me, dt, !duel.busy && !this.ball.rolling, !tuck, axis)
    if (lift.canBoard(me, pal)) {
      this.resetControls()
      this.friend.release(t)
      r.salute.blue.pose(-1, 0, 0)
      r.salute.orange.pose(-1, 0, 0)
      this.action('board', r)
      this.circle = this.turnArc = 0
      this.park.nextLap(me.x)
      lift.board(t, me, pal)
      this.friend.guide.arrived(this.options.habits && this.habits.flight === 'wall')
      return
    }
    if (this.sled.approach(this, dt, axis, tuck, this.pendingPress)) {
      this.circle = this.turnArc = 0
      r.salute.blue.pose(-1, 0, 0)
      r.salute.orange.pose(-1, 0, 0)
      return
    }
    const flying = me.airborne
    const flick = this.tow.tick(
      this,
      dt,
      tuck,
      !consumed && this.pendingJump,
      this.options.pole &&
        !duel.busy &&
        !this.pendingThrow &&
        !this.ball.rolling &&
        !this.friend.pursuing &&
        this.friend.intent !== 'quiet',
      axis
    )
    if (!consumed && !flick && !this.slide.pole.active && this.pendingJump && (this.charge > 0.27 || flying))
      me.release()
    if (flying) me.style(axis, !consumed && this.pendingPress)
    this.charge = tuck ? this.charge + dt : 0
    const oldS = me.s
    me.glide(dt, axis, me.rest ? 0 : 8.2 + 12.2 * a.tuck + this.slide.boost, tuck, this.park)
    if (!flying && me.airborne) {
      if (me.jump === 'flat') this.friend.mirrorJump(t)
      if (me.jump === 'wall' && t - this.crossedAt < 6) {
        this.saluteAt = t
        this.crossedAt = -100
      }
      this.action('launch', r)
    }
    if (a.landing === 1 && flying) {
      if (me.jump === 'seesaw' && this.rockers.completed) {
        this.saluteAt = t
        this.rockers.completed = false
      }
      if (me.jump === 'kicker' && me.onRoof) this.deckAt = t
      if (me.jump === 'roof' && t - this.deckAt < 7) this.crossedAt = t
      this.action('land', r)
      if (a.stomp) this.action('stomp', r)
    }
    // One physical train per pass, moving independently even if we turn back.
    if (me.s > rail.s - 92 && me.s < rail.s + 6 && this.trainX > 155 && !this.whistle) {
      this.crossingTime = t + Math.max(0, rail.s - me.s) / clamp(-me.dz * a.speed, 11, 24)
      this.whistle = true
      this.sounded = false
    }
    if (this.whistle && this.trainX > -43 && this.trainX < 120 && !this.sounded) {
      this.action('train', r)
      this.sounded = true
    }
    if (Math.abs(me.s - rail.s) > 126) this.whistle = false
    const d = distance(me, pal)
    const fromX = pal.x,
      fromZ = pal.z
    this.ball.tick(dt, r, me, pal, !duel.busy, this.action)
    if (this.slide.busy) this.slide.ski(this, dt, tuck, oldS)
    else if (this.sled.waiting) this.sled.comeOver(this, dt)
    else if (this.tow.active) this.tow.follow(dt, me, pal, this.park)
    else if (!this.rockers.ski(this, dt)) {
      const oldPal = pal.s
      this.friend.tick(
        t,
        dt,
        this.hat === -1,
        this.circle,
        duel.busy,
        this.ball,
        this.options.pole,
        this.options.habits ? this.habits : undefined
      )
      if (me.s < 30 && me.x > 18) this.slide.enter(this, oldS, oldPal)
    }
    if (d < 1.65 && Math.abs(pal.y - me.y) < 2 && pal.onRoof === me.onRoof) {
      // Let shoulders brush during a paired jump. If the separation is
      // postponed until both bindings land, the first ground frame has
      // to correct up to a full metre in a single step.
      const reach = distance(me, pal)
      const width = 1.07 * (1 - smooth(Math.abs(me.y - pal.y), 0.83, 2))
      if (reach < width && reach > 0) {
        const scale = (width - reach) / reach
        pal.x += (pal.x - me.x) * scale
        pal.z += (pal.z - me.z) * scale
        // A steep wall or a landing can consume the vertical clearance
        // faster than the partners can move sideways in one substep.
        const travel = Math.hypot(pal.x - fromX, pal.z - fromZ)
        if (travel > 36 * dt) {
          pal.x = fromX + ((pal.x - fromX) * 36 * dt) / travel
          pal.z = fromZ + ((pal.z - fromZ) * 36 * dt) / travel
        }
        if (!pal.airborne) pal.y = pal.ground = pal.surface(pal.x, pal.z)
      }
    }
    this.rockers.contact(this, dt)
    const offset = across(me, pal)
    a.x = 0
    b.x = offset
    b.s = a.s + ahead(me, pal)
    r.ice = me.ice
    if (duel.canThrow && this.hat === -1) this.freeTime += dt
    if (this.freeTime > 1.32 && this.tipAt === Infinity) this.tipAt = t
    if (this.pendingThrow && this.canSpray) this.discovered = true
    duel.tick(
      t,
      this.pendingThrow,
      !tuck,
      this.ball.rolling || this.tow.joined || this.sled.waiting || this.slide.busy || this.rockers.loading
    )
    if (this.canSpray) this.friend.offer(dt)
    me.guard = damp(
      me.guard,
      +(this.hat === 1 && !duel.busy && !me.airborne && t - duel.landed < 0.95),
      9,
      dt
    )
    this.trees.tick(r, this.park, me, pal, duel.busy || this.ball.rolling, this.action)
    this.trackCircle(dt)
    if (lift.atStop === 'view' && me.rest && !duel.busy && !this.ball.rolling && t - this.gladeAt > 48)
      this.gladeAt = t
    if (this.options.habits) {
      this.habits.watch(me, pal, dt)
      if (this.slide.result === 'saved' || this.slide.result === 'pulled') this.habits.held = true
    }
    r.salute.blue.side = offset > 0 ? 1 : -1
    r.salute.orange.side = -r.salute.blue.side
    const hello = t - this.saluteAt
    const wave = duel.busy || duel.warning ? 0 : 1
    if (r.salute.orange.pose(hello, 0, wave)) this.action('salute_orange', r)
    if (r.salute.blue.pose(hello, 0.4, wave)) this.action('salute_blue', r)
    if (pal.waving > 0 && !duel.busy) {
      r.salute.orange.look = Math.max(r.salute.orange.look, pal.waving)
      r.salute.orange.lift = Math.max(r.salute.orange.lift, pal.waving * (0.59 + 0.23 * Math.sin(t * 6)))
    }
  }

  private trackCircle(dt: number) {
    const { chuan: me, run: r } = this
    if (
      me.airborne ||
      pipeStrength(me.s) > 0.1 ||
      me.onRoof ||
      r.blue.lean * this.turnArc < 0 ||
      Math.abs(r.blue.lean) < 0.49
    )
      this.turnArc = 0
    else this.turnArc += me.yaw * dt
    if (Math.abs(this.turnArc) >= tau && Math.abs(this.turnArc - me.yaw * dt) < tau) {
      this.duel.say('嘿！再画一个！')
      this.saluteAt = r.time
    }
    this.circle = damp(this.circle, smooth(Math.abs(this.turnArc), 1.3, 4), 3.2, dt)
    this.cameraHeading += damp(0, angleDelta(me.heading, this.cameraHeading), 7 * (1 - this.circle), dt)
    this.radius = damp(
      this.radius,
      Math.sign(me.yaw) * Math.min(18, r.blue.speed / Math.max(0.67, Math.abs(me.yaw))),
      3,
      dt
    )
  }
}

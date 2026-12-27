import { clamp, damp, random, smooth } from './course.ts'
import { Run, type Change, type Input, type Skier } from './race.ts'

const turn = Math.PI * 2
export const width = 288
export const wrap = (d: number) => d - width * Math.round(d / width)
export const floorY = (x: number, z: number) =>
  0.74 * Math.sin(((x + z * 3) * turn) / width) +
  0.35 * Math.cos(((x * 4 - z * 2) * turn) / width) +
  0.19 * Math.sin(((x * 5 + z * 6) * turn) / width)

type Action = (cue: Change, body: Run) => void
type Mark = { x: number; z: number; size: number; hit: number; snowman: boolean }

// The meadow repeats beyond the haze. The same snowman stays in the same
// place when you carve back around to it.
function clearings() {
  const rnd = random(655)
  const marks: Mark[] = []
  const plant = (x: number, z: number, size: number, snowman = false) =>
    marks.push({ x, z, size, hit: -10, snowman })
  plant(-3, -26, 1, true)
  plant(3.55, -59, 9.4)
  plant(-13, -15, 11)
  plant(14, -31, 17)
  plant(-16, -36, 13)
  for (let i = 0; i < 46; i++) {
    const x = (rnd() - 0.5) * width
    const z = (rnd() - 0.5) * width
    if (Math.abs(x) < 20 && Math.abs(z + 23) < 64) continue
    const count = 3 + rnd() * 4
    for (let j = 0; j < count; j++) {
      const a = x + (rnd() - 0.5) * 21
      const b = z + (rnd() - 0.5) * 21
      if (marks.some((m) => Math.hypot(wrap(m.x - a), wrap(m.z - b)) < 5)) continue
      if (!j && i % 3 === 0) plant(a, b, 0.94 + rnd() * 0.3, true)
      else plant(a, b, 6.4 + rnd() * 10)
    }
  }
  return marks
}

export class MeadowPlay {
  // The same two rigs and foley as Sunset Ridge, with free XZ motion.
  readonly run = new Run(1)
  readonly marks = clearings()
  readonly chuan = { x: 1.54, z: 0, heading: 0 }
  readonly xiao = { x: -1.5, z: 0, heading: 0 }
  private readonly action: Action
  private charge = 0
  private liftOff = -10
  private turnArc = 0
  private slide = 0
  private lastSpray = -10
  private answer = false
  private message = ''
  private until = 0
  hatAt = -10
  hatSource?: Mark
  private hatSide = 0
  dustAt = -10
  dustOn = 0
  private saluteAt = -10
  circle = 0
  radius = 0
  cameraHeading = 0
  readonly side = -1
  get hat() {
    return this.run.time - this.hatAt < 6 ? this.hatSide : 0
  }
  private get free() {
    const t = this.run.time
    return t - this.liftOff > 1.5 && t - this.lastSpray > 1.1
  }
  get canSpray() {
    return this.free && !this.answer
  }
  get hint() {
    if (this.answer && this.free)
      return this.charge > 0.27 ? '松开俯身　跳过他的反击' : '小满要还手了　按住俯身'
    if (this.run.time < this.until) return this.message
    if (this.run.time < 4) return '按住俯身加速　松开一起跳'
    if (this.run.time < 10 && this.circle < 0.01) return '持续转向　一起画个圈'
    return ''
  }
  constructor(action: Action) {
    this.action = action
    this.run.blue.speed = this.run.orange.speed = 15
    this.run.salute.orange.side = 1
    this.run.salute.blue.side = -1
  }

  private say(text: string, seconds = 1.6) {
    this.message = text
    this.until = this.run.time + seconds
  }

  private bounce(rider: Skier, dt: number, landing: boolean) {
    const t = this.run.time - this.liftOff - (rider === this.run.blue ? 0 : 0.16)
    const duration = 1.31
    rider.landing = Math.max(0, rider.landing - dt * 3)
    rider.stomp = Math.max(0, rider.stomp - dt)
    if (t < 0) return
    if (t < duration) {
      rider.airDuration = duration
      rider.airTime = t
      rider.lift = 4.905 * t * (duration - t)
      rider.trick = smooth(t, 0.16, 0.51) * (1 - smooth(t, 0.79, 1.12))
    } else if (rider.airDuration) {
      rider.landing = 1
      rider.airDuration = rider.airTime = rider.lift = rider.trick = 0
      if (landing) rider.stomp = 1.6
      if (rider === this.run.blue) {
        this.action('land', this.run)
        if (landing) this.action('stomp', this.run)
      }
    }
  }

  private spray(player: boolean) {
    const { prank, time } = this.run
    this.lastSpray = time
    this.answer = player
    prank.result = player ? 'counter' : 'hit'
    prank.sprayedAt = time
    prank.side = -this.side
    prank.fanSide = player ? this.side : -this.side
    this.action('snow_edge', this.run)
    this.action('spray', this.run)
  }

  private play(dt: number, input: Input) {
    const r = this.run
    const p = r.prank
    const t = r.time
    const since = t - this.lastSpray
    if (input.released && this.charge > 0.27 && this.free) {
      if (this.answer) {
        // Catch the return swing before the snow leaves his blade.
        this.answer = false
        this.say('躲开了！')
      }
      this.liftOff = t
      this.charge = 0
      r.blue.airDuration = 1.31
      this.action('launch', r)
    } else if (this.answer && since > 2.4) this.spray(false)
    else if (input.prank && this.canSpray) this.spray(true)
    this.charge = input.tuck ? this.charge + dt : 0
    this.bounce(r.blue, dt, input.tuck)
    this.bounce(r.orange, dt, input.tuck)
    const age = t - this.lastSpray
    p.since = age
    p.cut = smooth(age, 0, 0.12) * (1 - smooth(age, 0.35, 0.66))
    p.dip = p.cut * 0.76
    p.flinch = smooth(age, 0.31, 0.51) * (1 - smooth(age, 0.86, 1.17))
    p.laugh = smooth(age, 0.82, 1.06) * (1 - smooth(age, 1.39, 1.68))
    p.look = this.answer ? smooth(age, 1.67, 2.05) : 0
    if (age >= 0.5 && age - dt < 0.5 && this.hat === (this.answer ? -1 : 1)) {
      this.hatAt = t
      this.hatSide = -this.hatSide
      this.hatSource = undefined
      this.say(this.hatSide > 0 ? '帽子归我啦！' : '还给我！')
    }
    if (age >= 0.91 && age - dt < 0.91) this.action('chuckle', r)
  }

  private interact(dt: number, sin: number, cos: number) {
    const r = this.run
    for (const mark of this.marks) {
      const dx = wrap(mark.x - this.chuan.x)
      const dz = wrap(mark.z - this.chuan.z)
      if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue
      const px = dx + this.chuan.x - this.xiao.x,
        pz = dz + this.chuan.z - this.xiao.z
      const a = Math.hypot(dx, dz)
      const b = Math.hypot(px, pz)
      const closer = b < a
      const dist = closer ? b : a
      if (mark.snowman && (closer ? r.orange : r.blue).lift > 2) continue
      // Keep the pair to one side of a trunk. Spring off the shoulder of
      // the drift in the final metres, before the tips would reach the bark.
      const x = closer ? px : dx,
        z = closer ? pz : dz
      const forward = x * sin - z * cos,
        side = x * cos + z * sin
      if (forward < 4 && forward > -0.5 && Math.abs(side) < 1.25) {
        const cut = Math.min(1.25 - Math.abs(side), dt * r.blue.speed * 0.58) * (side > 0 ? -1 : 1)
        this.chuan.x += cos * cut
        this.chuan.z += sin * cut
        this.xiao.x += cos * cut
        this.xiao.z += sin * cut
      }
      const bough = !mark.snowman && forward > 0 && forward < 4 && Math.abs(side) < 2.6
      if ((!bough && dist > 2.7) || r.time - mark.hit < 6) continue
      mark.hit = r.time
      if (mark.snowman) {
        this.hatSide = closer ? -1 : 1
        this.hatAt = r.time
        this.hatSource = mark
        this.say(closer ? '朝小满扬雪，抢走礼帽！' : '哈！还挺合适！', 2.65)
      } else {
        if (r.time - this.dustAt < 3 || this.answer || r.time - this.lastSpray < 1.7) continue
        this.dustAt = r.time
        this.dustOn = closer ? -1 : 1
        if (r.time > this.until) this.say(closer ? '嘿，树上还有雪！' : '谁把树摇了？', 1.25)
      }
      this.action('chuckle', r)
    }
  }

  tick(dt: number, input: Input) {
    const r = this.run
    r.time += dt
    const t = r.time
    const { chuan: me, xiao: pal } = this
    this.play(dt, input)
    const axis = input.target === undefined ? input.steer : clamp(input.target / 5.6, -1, 1)
    const a = r.blue,
      b = r.orange
    a.tuck = damp(a.tuck, +input.tuck, 8, dt)
    a.lean = damp(a.lean, axis, a.lift ? 4 : 8.5, dt)
    const yaw = a.lean * (1.87 - 0.7 * a.tuck) * (1 - smooth(a.lift, 0, 1) * 0.63)
    me.heading += yaw * dt
    if (a.lean * this.turnArc < 0 || Math.abs(a.lean) < 0.49) this.turnArc = 0
    else this.turnArc += yaw * dt
    if (Math.abs(this.turnArc) >= turn && Math.abs(this.turnArc - yaw * dt) < turn) {
      this.say('嘿！再画一个！')
      this.saluteAt = t
    }
    const hello = t - this.saluteAt
    const waving = this.free && !this.answer ? 1 : 0
    if (r.salute.orange.pose(hello, 0, waving)) this.action('salute_orange', r)
    if (r.salute.blue.pose(hello, 0.4, waving)) this.action('salute_blue', r)
    this.circle = damp(this.circle, smooth(Math.abs(this.turnArc), 1.3, 4), 3.2, dt)
    const angle = me.heading - this.cameraHeading
    const delta = angle - turn * Math.round(angle / turn)
    this.cameraHeading += damp(0, delta, 7 * (1 - this.circle), dt)
    const speed = 8.2 + 12.2 * a.tuck + 5 * smooth(a.stomp, 0.55, 1.55)
    if (!a.airDuration) a.speed = damp(a.speed, speed - 1.1 * Math.abs(axis), 3.6, dt)
    const sin = Math.sin(me.heading),
      cos = Math.cos(me.heading)
    this.radius = damp(
      this.radius,
      Math.sign(yaw) * Math.min(18, a.speed / Math.max(0.67, Math.abs(yaw))),
      3,
      dt
    )
    me.x += sin * a.speed * dt
    me.z -= cos * a.speed * dt
    a.lateral = 7 * a.lean
    // Xiaoman carves a second arc a few metres beside Chuan, drifting from
    // the tail of the skis up to the shoulder and then gliding on ahead.
    const ahead = (2.4 * Math.sin(t * 1.51) + 0.72 * Math.sin(4.9 * t)) * (1 - this.circle)
    this.slide = damp(this.slide, ahead, 4, dt)
    const aheadSpeed = 4 * (ahead - this.slide)
    const offset = (2.54 + 0.51 * Math.cos(t * 2)) * this.side
    const forward = a.speed - offset * yaw + aheadSpeed
    const lateral = yaw * this.slide - this.side * 1.02 * Math.sin(t * 2)
    pal.heading = me.heading + Math.atan2(lateral, forward)
    pal.x = me.x + cos * offset + sin * this.slide
    pal.z = me.z + sin * offset - cos * this.slide
    b.speed = Math.hypot(forward, lateral)
    b.tuck = damp(b.tuck, a.tuck, 5, dt)
    b.lean = damp(b.lean, axis, 4.8, dt)
    b.lateral = b.lean * 7
    // The rigs use slope-relative coordinates to pan footsteps and glances.
    a.x = 0
    a.s += dt * a.speed
    b.x = offset
    b.s = a.s + this.slide
    this.interact(dt, sin, cos)
  }
}

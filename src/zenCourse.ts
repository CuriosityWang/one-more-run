import { clamp, damp, mix, random, smooth } from './course.ts'
import { FieldSkier } from './fieldSkier.ts'
import type { DualInput, MeadowAction, PlayerInput } from './meadowPlay.ts'
import { Run } from './race.ts'

export const sectionLength = 400
export const originSpacing = 4000
export const range = { behind: 80, ahead: 360 }
export const zenNames = ['晨雾白桦林', '落日金云岭', '星夜蓝冰湖', '极光破晓谷'] as const
export const season = (index: number) => ((index % 4) + 4) % 4
export const sector = (s: number) => Math.floor(s / sectionLength)
export const originAt = (s: number) => Math.floor(s / originSpacing) * originSpacing
export const ease = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * t * (10 + t * (-15 + t * 6))
}
const ridge = 196
export const cliffAt = (idx: number) => idx * sectionLength + ridge
// The slowest skier in a split view must clear the chimney as well.
export const winterRail = { beyondLip: 24, deck: 4.4 }
const grade = 0.151
export const lakeGrade = 0.014
const tau = Math.PI * 2

// The day turns before a boundary, and only the landscape changes. The
// random contribution and its first two derivatives vanish at both ends.
export function lightAt(s: number, kind: number) {
  const i = sector(s + 56)
  const u = ease(s, i * sectionLength - 56, i * sectionLength + 56)
  if (season(i) === kind) return u
  if (season(i - 1) === kind) return 1 - u
  return 0
}

interface Shape {
  index: number
  amplitude: number
  phase: number
  hill: number
}
export class ZenCourse {
  readonly seed: number
  private readonly cache: (Shape | undefined)[] = new Array(4)
  constructor(seed = 351962) {
    this.seed = seed
  }
  shape(index: number) {
    const slot = index & 3
    const cached = this.cache[slot]
    if (cached?.index === index) return cached
    const rng = random(this.seed + Math.imul(57413, index))
    const chunk = {
      index,
      amplitude: 7 + rng() * 5,
      phase: rng() * tau,
      hill: 1.25 + 1.6 * rng()
    }
    this.cache[slot] = chunk
    return chunk
  }
  center(s: number) {
    const i = sector(s),
      p = this.shape(i),
      u = s / sectionLength - i
    const wave = Math.sin(Math.PI * u) ** 4
    return (
      8.3 * Math.sin(s * 0.014) + 4.1 * Math.sin(s * 0.025) + p.amplitude * wave * Math.sin(tau * u + p.phase)
    )
  }
  heading(s: number) {
    return this.center(s + 0.5) - this.center(s - 0.5)
  }
  height(s: number) {
    const i = sector(s),
      d = s - i * sectionLength,
      kind = season(i),
      p = this.shape(i)
    const envelope = Math.sin((Math.PI * d) / sectionLength) ** 4
    const base = -grade * s + 0.59 * Math.cos(s * 0.022)
    if (kind === 2) {
      const shelf = ease(d, 0, 102) * (1 - ease(d, 298, 400))
      return mix(base, -grade * (i * sectionLength + 200) - lakeGrade * (d - 200), shelf)
    }
    if (kind === 1) {
      // A rounded lip, a real fourteen-metre step, then a long gentle receiving slope.
      const lip = ease(d, ridge - 34, ridge) * (1 - ease(d, ridge, ridge + 10))
      const descent = ease(d, ridge, ridge + 13) * (1 - ease(d, ridge + 21, 400))
      return base + 2.46 * lip - 14 * descent + envelope * Math.sin(d * 0.027 + p.phase) * 0.54
    }
    const ripple =
      kind === 0 ? 0.92 * Math.cos(((d - 132) * Math.PI) / 38) : 0.52 * Math.sin(d * 0.03 + p.phase)
    return base + envelope * (p.hill * Math.cos(d * 0.033 + p.phase) + ripple)
  }
  width(s: number) {
    return 13 + 11 * lightAt(s, 2) + 4 * lightAt(s, 3)
  }
  ice(s: number, x: number) {
    const lane = 5.1 * Math.sin(s * 0.039)
    return (
      lightAt(s, 2) * (1 - smooth(Math.abs(x), 15, 21)) +
      lightAt(s, 0) * (1 - smooth(Math.abs(x - lane), 1.9, 4.2)) * smooth(Math.sin(0.024 * s), -0.85, -0.15)
    )
  }
  surface(s: number, x: number) {
    const off = Math.max(0, Math.abs(x) - this.width(s))
    const bank = smooth(off, 0, 12) * 2.9 + smooth(off, 7, 36) * 3.22
    const abyss = lightAt(s, 1) * smooth(Math.abs(x), 12, 57) * 32
    return this.height(s) + bank - abyss
  }
  get cacheSize() {
    return this.cache.filter(Boolean).length
  }
}

const gravity = 9.81
const step = 1 / 120
const shortJump = 1.39
const motion = () => ({ steer: 0, tuck: false, pressed: false, released: false, action: false })
const capture = (out: PlayerInput, input: PlayerInput) => {
  out.steer = input.steer
  out.tuck = input.tuck
  out.pressed ||= !!input.pressed
  out.released ||= !!input.released
  out.action ||= !!input.action
}
const clear = (out: PlayerInput) => {
  out.pressed = out.released = out.action = false
}

export class ZenPlay {
  readonly course: ZenCourse
  readonly run = new Run(1)
  readonly chuan = new FieldSkier(1, this.run.blue, -1.85)
  readonly xiao = new FieldSkier(-1, this.run.orange, 1.85)
  readonly pair = [this.chuan, this.xiao]
  soloAssist = true
  origin = 0
  originY = 0
  ribbonStrength = 1
  charge = 0
  private remainder = 0
  private carve = 0
  private sign = 0
  private waveAt = -10
  private initiator = 1
  private linkedAt = -10
  private action: MeadowAction
  private left = motion()
  private right = motion()
  constructor(action: MeadowAction, seed?: number) {
    this.course = new ZenCourse(seed)
    this.action = action
    this.originY = this.course.height(0)
    for (const f of this.pair) {
      f.pose.speed = 20
      f.s = f.pose.s = 8
      f.x = this.course.center(f.s) + f.offset
      f.z = this.origin - f.s
      f.y = f.ground = this.course.surface(f.s, f.offset) - this.originY
    }
  }
  get progressS() {
    return (this.chuan.s + this.xiao.s) * 0.5
  }
  get nearby() {
    const minutes = Math.floor((this.run.time + step / 2) / 60)
    return minutes ? '这一趟，陪你滑了 ' + minutes + ' 分钟' : '这一趟，陪你滑了不到一分钟'
  }
  toggleSoloAssist() {
    this.resetControls()
    return (this.soloAssist = !this.soloAssist)
  }
  resetControls() {
    clear(this.left)
    clear(this.right)
    this.carve = this.chuan.charge = this.xiao.charge = 0
  }
  tick(dt: number, input: DualInput) {
    this.remainder += dt
    capture(this.left, input.blue)
    capture(this.right, input.orange)
    while (this.remainder + 1e-9 >= step) {
      this.advance(step)
      this.remainder -= step
      clear(this.left)
      clear(this.right)
    }
  }
  private advance(dt: number) {
    const { chuan: a, xiao: b, run, course } = this
    run.time += dt
    const t = run.time
    if (this.soloAssist) {
      const side = b.offset >= a.offset ? 1 : -1
      const edge = course.width(b.s) - 1.6
      const target = clamp(a.offset + side * 3.64, -edge, edge)
      this.right.steer = clamp(this.left.steer * 0.91 + (target - b.offset) * 0.29, -1, 1)
      this.right.tuck = this.left.tuck
      this.right.pressed = this.left.pressed
      this.right.released = this.left.released
    }
    if ((this.left.action || this.right.action) && t - this.waveAt > 1.5) {
      this.waveAt = t
      this.initiator = this.left.action ? 1 : -1
    }
    this.ski(a, b, this.left, dt)
    this.ski(b, a, this.right, dt)
    const delta = b.offset - a.offset
    if (Math.abs(a.s - b.s) < 1.24 && Math.abs(delta) < 1.36) {
      const push = (1.36 - Math.abs(delta)) * 0.5 * Math.sign(delta || 1)
      a.offset -= push
      b.offset += push
    }
    // Both people, geometry, the snow and the camera use the same origin.
    // Simulation distances and animation clocks remain continuous.
    const origin = originAt(this.progressS)
    if (origin !== this.origin) {
      const y = course.height(origin)
      for (const f of this.pair) {
        f.y += this.originY - y
        f.ground += this.originY - y
      }
      this.originY = y
      this.origin = origin
    }
    for (const f of this.pair) {
      f.x = course.center(f.s) + f.offset
      f.z = this.origin - f.s
      f.pose.x = f.offset
    }
    const span = Math.hypot(b.x - a.x, b.y - a.y, a.s - b.s)
    this.ribbonStrength = damp(this.ribbonStrength, (1 - smooth(span, 10, 17)) * 0.86, 5, dt)
    const together = a.pose.lean * b.pose.lean > 0.21 && span < 13
    this.charge = damp(this.charge, +together, 3, dt)
    if (together && this.charge > 0.9 && t - this.linkedAt > 3.8) {
      this.linkedAt = t
      run.flow.hit('near')
    }
    const lean = a.pose.lean
    if (Math.abs(lean) > 0.44 && !a.airborne) {
      if (this.sign !== Math.sign(lean)) {
        this.carve = 0
        this.sign = Math.sign(lean)
      }
      this.carve += dt
    } else if (Math.abs(lean) < 0.24) {
      if (this.carve >= 0.41) run.flow.hit('carve')
      this.carve = 0
    }
    run.ice = a.ice
    run.flow.tick(dt, a.airborne ? 0 : a.ice, 0, 0, 0)
    run.salute.blue.side = delta > 0 ? 1 : -1
    run.salute.orange.side = -run.salute.blue.side
    run.salute.blue.pose(t - this.waveAt, this.initiator === 1 ? 0 : 0.42, 1)
    run.salute.orange.pose(t - this.waveAt, this.initiator === -1 ? 0 : 0.42, 1)
  }

  private ski(f: FieldSkier, partner: FieldSkier, input: PlayerInput, dt: number) {
    const { run: r, course: c } = this
    const a = f.pose,
      prev = f.s
    const angle = c.heading(f.s)
    const gap = partner.s - f.s
    a.tuck = damp(a.tuck, +input.tuck, 6, dt)
    f.ice = c.ice(f.s, f.offset)
    const wind = r.flow.tier * 0.46
    const together = this.soloAssist && f === this.xiao
    const speed = together
      ? partner.pose.speed + clamp((gap + 0.48) * 1.86, -5, 5)
      : 20 +
        6.7 * a.tuck +
        wind +
        2.15 * f.ice +
        clamp(gap * 0.76, -3.4, 5.6) +
        0.64 * Math.sin(r.time * 0.7 + f.side * 0.43)
    if (!f.airborne) a.speed = damp(a.speed, speed, together ? 6.2 : 2.94, dt)
    a.lean = damp(a.lean, input.steer, 7.9, dt)
    f.vx = damp(f.vx, input.steer * (f.airborne ? 4.7 : 10.6), f.airborne ? 4.8 : 9.1 - 3.2 * f.ice, dt)
    const edge = c.width(f.s) - 0.92
    f.offset = clamp(f.offset + f.vx * dt, -edge, edge)
    if (Math.abs(f.offset) >= edge && f.vx * f.offset > 0) f.vx = 0
    a.lateral = f.vx
    f.heading = damp(f.heading, Math.atan(angle + f.vx / a.speed), 10, dt)
    f.s = a.s = prev + a.speed * dt
    const ground = c.surface(f.s, f.offset) - this.originY
    const i = sector(prev)
    const lip = cliffAt(i)
    const cliff = season(i) === 1 && prev < lip && f.s >= lip
    const freeJump = input.released && f.charge > 0.17 && !f.airborne
    a.landing = Math.max(0, a.landing - dt * 3.5)
    const start = i * sectionLength
    const springs =
      season(i) === 0 &&
      ((prev < start + 135 && f.s >= start + 135) || (prev < start + 219 && f.s >= start + 219))
    f.charge = input.tuck && !f.airborne ? f.charge + dt : 0
    if (cliff && f === this.chuan) this.action('launch', r)
    if (!f.airborne && (cliff || freeJump || springs)) {
      // When the lip is within a normal jump, use the far landing slope
      // for one continuous flight. A short arc aimed into the void would
      // fire the rider down through the approach, then launch them twice.
      const approach = (lip - prev) / a.speed
      // Count the contact tick: a jump landing on the very same tick as
      // the lip crossing can't make a second takeoff from the crest.
      const overValley = season(i) === 1 && approach >= 0 && approach <= shortJump + dt
      const duration = overValley ? 2.53 + approach : freeJump ? shortJump : 0.89
      const next = c.height(prev + a.speed * duration) - this.originY
      f.vy = (next - f.y) / duration + 0.5 * gravity * duration
      a.airDuration = duration
      a.airTime = 0
      a.launchS = f.s
      a.pop = !!freeJump
      if (f === this.chuan && freeJump) r.flow.hit('pop')
    }
    if (f.airborne) {
      a.airTime += dt
      f.y += dt * (f.vy - 0.5 * gravity * dt)
      f.vy -= gravity * dt
      a.lift = Math.max(0, f.y - ground)
      a.pitch = Math.atan2(f.vy, a.speed)
      a.trick = Math.sin(Math.PI * clamp(a.airTime / a.airDuration, 0, 1)) * 0.49
      if (f.y <= ground) {
        a.airTime = a.airDuration = a.lift = a.pitch = a.trick = f.vy = 0
        a.landing = 1
        if (f === this.chuan && input.tuck) r.flow.hit('stomp')
      }
    }
    f.ground = ground
    if (!f.airborne) f.y = ground
  }
}

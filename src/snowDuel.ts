import type { FieldSkier, RiderSide } from './fieldSkier.ts'
import { across, ahead } from './fieldSkier.ts'
import type { Park, Spot, Mark } from './snowPark.ts'
import { distance } from './snowPark.ts'
import type { MeadowAction } from './meadowPlay.ts'
import type { Run } from './race.ts'
import { clamp, smooth } from './course.ts'
import type { Playmate } from './playmate.ts'

type Head = FieldSkier | Mark
export interface HatFlight {
  from: Head
  to: Head
  at: number
  duration: number
  side: number
}

export const travelTime = 0.35
export interface Throw {
  at: number
  from: FieldSkier
  to: FieldSkier
  side: number
  origin: Spot
  goal: Spot
  y: number
  endY: number
  vx: number
  vz: number
  heading: number
  started: boolean
  obstructed: boolean
  outcome?: 'hit' | 'miss' | 'clash'
}

// Same travelling centre as the leading grains in fieldFans. Two
// simultaneous keypresses only count as a clash if the sprays meet.
function centre(q: Throw, t: number) {
  const age = t - q.at
  const u = clamp(age / travelTime, 0, 1)
  return {
    x: q.origin.x + (q.goal.x - q.origin.x) * u + q.vx * (1 - u) * age,
    z: q.origin.z + (q.goal.z - q.origin.z) * u + q.vz * (1 - u) * age,
    y: q.y + (q.endY - q.y) * u + 1.8 * u * (1 - u)
  }
}

export function range(from: FieldSkier, to: FieldSkier, park: Park) {
  if (
    from.onRoof !== to.onRoof ||
    from.airborne ||
    to.airborne ||
    from.rest ||
    to.rest ||
    Math.abs(from.y - to.y) > 1.5
  )
    return false
  const along = ahead(from, to),
    side = Math.abs(across(from, to))
  return along >= -1.5 && along <= 4 && side >= 0.8 && side <= 4.5 && !park.separated(from, to, from.onRoof)
}

export class SnowDuel {
  owner: Head
  hatFlight?: HatFlight
  landed = -10
  private returned = false
  private protectedUntil = 0
  private lastShot = -10
  private lastReply = -10
  private returns = 0
  private laughAt = Infinity
  private lastChance = -10
  private returnTo?: Mark
  private close = false
  throws: Throw[] = []
  notice = ''
  until = 0
  private readonly run: Run
  private readonly me: FieldSkier
  private readonly pal: FieldSkier
  private readonly friend: Playmate
  private readonly park: Park
  private readonly sound: MeadowAction
  constructor(run: Run, me: FieldSkier, pal: FieldSkier, friend: Playmate, park: Park, sound: MeadowAction) {
    this.run = run
    this.me = me
    this.pal = pal
    this.friend = friend
    this.park = park
    this.sound = sound

    this.owner = park.snowmen[0]
  }
  get hat() {
    return 'side' in this.owner ? this.owner.side : 0
  }
  get busy() {
    return this.hatFlight !== undefined || this.throws.some((q) => this.run.time - q.at < 0.87)
  }
  get warning() {
    return this.throws.some((q) => q.from === this.pal && !q.started)
  }
  get canThrow() {
    if (
      this.run.time - this.lastShot < 1.12 ||
      this.hatFlight ||
      this.run.time < this.protectedUntil - 0.5 ||
      this.run.time < 1.5 ||
      this.friend.intent === 'meet'
    )
      return false
    if (
      this.throws.some(
        (q) => q.from === this.pal && this.run.time > q.at + 0.14 && this.run.time < q.at + 0.78
      )
    )
      return false
    return (
      this.close ||
      (this.run.time - this.lastChance < 0.25 &&
        this.me.onRoof === this.pal.onRoof &&
        !this.me.airborne &&
        !this.pal.airborne &&
        !this.me.rest &&
        !this.pal.rest &&
        Math.abs(this.me.y - this.pal.y) < 1.5 &&
        distance(this.me, this.pal) < 6.1 &&
        !this.park.separated(this.me, this.pal, this.me.onRoof))
    )
  }
  say(text: string, seconds = 1.55) {
    this.notice = text
    this.until = this.run.time + seconds
  }
  private transfer(to: Head, duration: number, side = 0) {
    const t = this.run.time
    this.hatFlight = { from: this.owner, to, at: t, duration, side }
    const pan = (head: Head) => clamp(across(this.me, head) / 4.2, -0.84, 0.84)
    this.sound('hat_lift', this.run, pan(this.owner))
    this.sound('hat_pass', this.run, pan(to))
  }
  private hats(t: number, allowReturn: boolean) {
    if (this.hatFlight) {
      const { at, duration, to, from, side } = this.hatFlight
      if (t - at < duration) return
      this.owner = to
      this.landed = t
      this.protectedUntil = t + ('snowman' in from ? 0.6 : 2)
      this.hatFlight = undefined
      this.sound('hat_land', this.run, to === this.pal ? Math.sign(across(this.me, this.pal)) * 0.48 : 0)
      if ('side' in to) {
        if ('snowman' in from) this.friend.picked(t, to.side)
        else this.friend.touch(t, to.side, side, true)
        if (to === this.me) this.say('帽子归我啦！')
      } else {
        this.returned = true
        this.friend.release(t)
      }
      return
    }
    if ('snowman' in this.owner) {
      const a = distance(this.owner, this.me),
        b = distance(this.owner, this.pal)
      if (this.returned) {
        if (Math.min(a, b) > 5) this.returned = false
        return
      }
      const blue = a <= 2.7 && this.me.pose.lift < 2
      const orange = b <= 2.7 && this.pal.pose.lift < 2
      if (!blue && !orange) return
      this.owner.hit = t
      this.transfer(blue && (!orange || a <= b) ? this.me : this.pal, 0.41)
    } else if (this.owner === this.me) {
      const stand = this.park.snowmen.find((m) => distance(m, this.me) < 2.7)
      if (
        stand &&
        stand !== this.returnTo &&
        allowReturn &&
        t - this.landed >= 2 &&
        !this.busy &&
        !this.me.airborne &&
        this.me.pose.speed <= 9
      ) {
        this.transfer(stand, 0.44)
      }
      this.returnTo = stand
    }
  }

  private prepare(from: FieldSkier, to: FieldSkier, delay: number) {
    const at = this.run.time + delay
    // Aim down the lane the other skier is in *now*. Turning after this
    // warning, or hopping as the fan arrives, can actually beat the snow.
    this.throws.push({
      from,
      to,
      at,
      side: Math.sign(across(from, to)) || 1,
      origin: { x: 0, z: 0 },
      goal: {
        x: to.x + to.dx * to.pose.speed * (delay + travelTime),
        z: to.z + to.dz * to.pose.speed * (delay + travelTime)
      },
      y: 0,
      endY: to.ground + 1.34,
      vx: 0,
      vz: 0,
      started: false,
      heading: from.travel,
      obstructed: false
    })
  }
  private edge(q: Throw) {
    const { from } = q
    q.started = true
    q.origin.x = from.x + Math.cos(from.heading) * q.side * 0.3
    q.origin.z = from.z + Math.sin(from.heading) * q.side * 0.3
    q.y = from.y + 0.1
    q.vx = from.dx * from.pose.speed
    q.vz = from.dz * from.pose.speed
    // The target was picked when the shoulder dipped. Bound the stroke
    // by the thrower's actual reach without ever reading the dodger again.
    const sx = Math.sin(q.heading),
      cz = Math.cos(q.heading)
    const x = q.goal.x - from.x,
      z = q.goal.z - from.z
    const lead = from.pose.speed * travelTime
    const forward = clamp(x * sx - z * cz, lead - 1.7, lead + 4.25)
    const side = q.side * clamp(q.side * (x * cz + z * sx), 0.68, 4.6)
    q.goal.x = from.x + forward * sx + side * cz
    q.goal.z = from.z - forward * cz + side * sx
    q.endY = from.surface(q.goal.x, q.goal.z) + 1.34
    q.obstructed = this.park.separated(q.origin, q.goal, from.onRoof) || from.airborne
    this.sound('powder_sweep', this.run, from === this.me ? q.side * 0.38 : -q.side * 0.58)
  }

  private land(q: Throw, t: number) {
    const { from, to, goal } = q
    // The first and last grains reach the coat about 90 ms apart at
    // speed. Only the length of this footprint grows, not its width.
    const dx = to.x - goal.x,
      dz = to.z - goal.z
    const sx = Math.sin(q.heading),
      cz = Math.cos(q.heading)
    const width = Math.abs(cz * dx + sx * dz)
    const along = Math.max(0, Math.abs(sx * dx - cz * dz) - Math.hypot(q.vx, q.vz) * 0.045)
    const miss =
      q.obstructed ||
      Math.hypot(width, along) > 1.55 ||
      Math.abs(to.y + 1.32 - q.endY) > 1.23 ||
      this.park.separated(from, to, from.onRoof) ||
      from.onRoof !== to.onRoof
    q.outcome = miss ? 'miss' : 'hit'
    if (miss) {
      this.friend.missed(t, from.side)
      if (to === this.me) this.say('躲开了！', 0.9)
      return
    }
    this.sound('powder_hit', this.run, to === this.pal ? 0.54 * q.side : 0)
    this.laughAt = t + 0.52
    if (!this.hatFlight && this.owner === to && t >= this.protectedUntil) this.transfer(from, 0.43, q.side)
    else this.friend.touch(t, from.side, q.side, false)
  }

  private pose(rider: FieldSkier) {
    const p = rider.gesture
    const t = this.run.time
    // A clash has two slightly offset strokes. Keep each skier on their
    // own clock and side through the whole recoil and snow shake-off.
    let q = this.throws.at(-1)
    for (const shot of this.throws) {
      if (shot.from === rider && (shot.outcome === 'clash' || t - shot.at < 0.4)) q = shot
    }
    const blue = rider === this.me
    const elapsed = q ? t - q.at : 10
    const throwing = q?.from === rider
    const hit = q?.outcome === 'hit' && !throwing
    const clash = q?.outcome === 'clash'
    const startled = q?.outcome === 'miss' && throwing
    p.result = q ? ((throwing && !clash) === blue ? 'counter' : 'hit') : undefined
    p.since = elapsed
    p.fanSide = q?.side ?? 1
    p.side = throwing ? p.fanSide : -p.fanSide
    p.dip = throwing ? smooth(elapsed, -0.21, 0.01) * (1 - smooth(elapsed, 0.16, 0.43)) : 0
    p.cut = throwing ? smooth(elapsed, -0.16, 0.05) * (1 - smooth(elapsed, 0.24, 0.48)) : 0
    p.flinch = hit || clash ? smooth(elapsed, 0.31, 0.49) * (1 - smooth(elapsed, 0.72, 1.04)) : 0
    p.look = !blue && throwing ? smooth(elapsed, -1, -0.55) * (1 - smooth(elapsed, -0.26, 0.1)) : 0
    p.surprise = startled ? smooth(elapsed, 0.38, 0.54) * (1 - smooth(elapsed, 0.8, 1.1)) : 0
    p.laugh =
      throwing && q?.outcome === 'hit' ? smooth(elapsed, 0.73, 0.93) * (1 - smooth(elapsed, 1.2, 1.45)) : 0
  }

  tick(t: number, pressed: boolean, allowReturn: boolean, rolling: boolean) {
    const { me, pal } = this
    if (!rolling) this.hats(t, allowReturn)
    this.close = !rolling && range(me, pal, this.park)
    if (this.close) this.lastChance = t
    if (!rolling && pressed && this.canThrow) {
      this.prepare(me, pal, 0.17)
      this.lastShot = t
    }
    if (
      !rolling &&
      t - this.lastReply > 2.4 &&
      !this.busy &&
      range(pal, me, this.park) &&
      this.friend.counter(t)
    ) {
      this.prepare(pal, me, this.returns++ ? 0.86 : 1.1)
      this.lastReply = t
    }
    for (const q of this.throws) if (!q.started && t >= q.at) this.edge(q)
    const a = this.throws.at(-2),
      b = this.throws.at(-1)
    if (
      a &&
      b &&
      a.from !== b.from &&
      a.started &&
      b.started &&
      !a.outcome &&
      !b.outcome &&
      !a.obstructed &&
      !b.obstructed &&
      Math.abs(a.at - b.at) <= 0.15 + 1e-6
    ) {
      const first = centre(a, t),
        second = centre(b, t)
      if (distance(first, second) < 0.73 && Math.abs(first.y - second.y) < 0.88) {
        a.outcome = b.outcome = 'clash'
        this.friend.release(t)
        this.laughAt = t + 0.44
        this.sound('powder_hit', this.run, 0)
      }
    }
    for (const q of this.throws) if (!q.outcome && t - q.at >= travelTime) this.land(q, t)
    if (t >= this.laughAt) {
      this.run.prank.result = this.hat === 1 ? 'counter' : 'hit'
      this.sound('chuckle', this.run)
      this.laughAt = Infinity
    }
    while (this.throws.length && t - this.throws[0].at > 1.48) this.throws.shift()
    this.pose(me)
    this.pose(pal)
  }
}

import { clamp, damp, smooth } from './course.ts'
import { ahead, across, type FieldSkier } from './fieldSkier.ts'
import { angleDelta, distance, type Park } from './snowPark.ts'
import type { MeadowPlay } from './meadowPlay.ts'

// Left of the village there is a wide, treeless approach to the lake.
// Upstream and downstream skiers can play the same turn.
export const lakeBend = (x: number, s: number) =>
  (x < -10 && x > -29 && s > 49 && s < 95) || (x < -19 && x > -36 && s >= 95 && s < 194)

// The rear skier must actually reach the offered side. Changing lanes,
// taking flight or getting separated by a tree lets go immediately.
export class Tow {
  leader?: FieldSkier
  rear?: FieldSkier
  hand = 0
  clasp = 0
  joined = false
  private held = 0
  private until = 0
  private again = 0
  private reachAt = 0
  private working = 0
  private releasedAt = -10
  lastFlight = 0

  get active() {
    return !!this.leader
  }
  get turn() {
    return -this.hand
  }
  get charged() {
    return this.working > 0.13 && this.held > 0.23
  }
  get hint() {
    if (!this.active) return ''
    if (this.charged) return '松开俯身，借力飞出去'
    if (this.joined) return this.turn > 0 ? '向右压弯，松开俯身' : '向左压弯，松开俯身'
    return this.leader!.side === 1 ? '按住俯身，带小满一起转弯' : '靠近雪杖，按住俯身'
  }
  strength(t: number) {
    const age = t - this.releasedAt
    return smooth(age, 0, 0.38) * (1 - smooth(age, 1.02, 1.69))
  }
  offer(lead: FieldSkier, follower: FieldSkier, t: number) {
    this.hand = Math.sign(across(lead, follower)) || 1
    this.leader = lead
    this.rear = follower
    this.reachAt = t
    this.until = t + 3.6
  }
  letGo(t: number) {
    if (this.leader && this.rear) {
      this.leader.reaching = this.rear.reaching = 0
      this.leader.lending = this.rear.lending = false
    }
    this.again = t + (this.joined ? 6 : 1.25)
    this.leader = this.rear = undefined
    this.working = this.held = this.clasp = 0
    this.joined = false
  }

  inReach(park: Park) {
    const a = this.leader!,
      b = this.rear!
    const dx = across(a, b) * this.hand
    const ds = -ahead(a, b)
    return (
      dx >= 0.88 &&
      dx < 2.62 &&
      ds > 0.12 &&
      ds < 2.38 &&
      distance(a, b) < 2.85 &&
      Math.abs(a.y - b.y) < 0.72 &&
      Math.abs(angleDelta(a.travel, b.travel)) < 0.59 &&
      !a.airborne &&
      !b.airborne &&
      !park.separated(a, b)
    )
  }
  pose(dt: number, holding: boolean) {
    const a = this.leader!,
      b = this.rear!
    // Both the lake and the rescue use this contact time to seat the
    // basket in the second glove. Keep it seated until the bond breaks.
    if (!this.joined) this.clasp = holding ? this.clasp + dt : 0
    a.lending = true
    a.reaching = damp(a.reaching, this.hand, 12, dt)
    b.reaching = damp(b.reaching, holding ? -this.hand : 0, 14, dt)
    a.waving = b.waving = a.guard = b.guard = 0
  }

  // Predict a point on the offset ski track. The outside rider needs
  // more speed than the inside rider to cover the longer arc.
  follow(dt: number, me: FieldSkier, pal: FieldSkier, park: Park) {
    const side = me === this.leader ? 1 : -1
    const desiredSide = 1.68 * this.hand * side
    const err = across(me, pal) - desiredSide
    // Chuan has already advanced by one step here.
    const gap = ahead(me, pal) + me.pose.speed * dt + 1.4 * side
    const speed = me.pose.speed - gap * 2.2 - desiredSide * me.yaw
    const slip = pal.ice * 0.41 * Math.sin(angleDelta(pal.travel, me.travel)) * pal.pose.speed
    const heading = me.heading - Math.atan2(2.5 * (err + slip), Math.max(8, speed)) + 0.15 * me.yaw
    const steer = clamp(2.85 * angleDelta(heading, pal.heading) + me.yaw * 0.65, -1, 1)
    pal.rest = false
    pal.glide(dt, steer, clamp(speed - 4.55 * pal.ice, 5, 30), me.pose.tuck > 0.3, park)
    if (!this.joined || pal.impact || pal.airborne || me.airborne || park.separated(me, pal)) return
    // Each arm absorbs half of the load. Resolve a small, bounded
    // correction, never a snap to a prescribed position on the turn.
    const x = across(me, pal) - desiredSide
    const z = ahead(me, pal) + 1.4 * side
    const load = Math.min(7, 3 / Math.max(0.01, Math.hypot(x, z))) * dt
    const dx = load * (x * Math.cos(me.heading) + z * Math.sin(me.heading))
    const dz = load * (x * Math.sin(me.heading) - z * Math.cos(me.heading))
    me.x += dx
    me.z += dz
    pal.x -= dx
    pal.z -= dz
    me.y = me.ground = me.surface(me.x, me.z)
    pal.y = pal.ground = pal.surface(pal.x, pal.z)
  }

  // Called before the ordinary hop. A release is only spent when a
  // real, loaded link is present, so a miss still gives the usual jump.
  tick(f: MeadowPlay, dt: number, tuck: boolean, released: boolean, free: boolean, steer: number) {
    const { chuan: me, xiao: pal, park, run } = f
    const t = run.time
    const viable =
      free && !me.airborne && !pal.airborne && !me.rest && !pal.rest && !me.recovery && !pal.recovery
    if (
      !this.active &&
      t >= this.again &&
      viable &&
      me.pose.speed > 6 &&
      lakeBend(me.x, me.s) &&
      distance(me, pal) < 5.6 &&
      Math.abs(across(me, pal)) > 0.93 &&
      Math.abs(angleDelta(me.travel, pal.travel)) < 0.34 &&
      Math.abs(steer) < 0.38 &&
      !park.separated(me, pal)
    ) {
      if (ahead(me, pal) > 0.14) this.offer(pal, me, t)
      else if (tuck) this.offer(me, pal, t)
      if (this.active) f.friend.release(t)
    }
    if (!this.active) return false
    const a = this.leader!,
      b = this.rear!
    const close = this.inReach(park)
    if (
      !viable ||
      t >= this.until ||
      distance(me, pal) > 6.6 ||
      Math.abs(me.y - pal.y) > 0.8 ||
      Math.abs(angleDelta(me.heading, pal.heading)) > 0.92 ||
      across(a, b) * this.hand < 0.56 ||
      me.impact > 0.25 ||
      pal.impact > 0.25 ||
      park.separated(me, pal) ||
      (this.joined && !close)
    ) {
      this.letGo(t)
      return false
    }
    this.pose(dt, tuck && close)
    if (released) {
      const launch = this.joined && this.charged && close
      if (launch) {
        b.pose.speed = Math.min(31, b.pose.speed + 5.8)
        b.liftOff('tow', true)
        this.lastFlight = b.side
        this.releasedAt = t
        f.action('sling', run, this.hand * 0.55)
      }
      this.letGo(t)
      return launch
    }
    if (!this.joined) {
      if (this.clasp > 0.2 && t - this.reachAt > 0.27) {
        this.joined = true
        this.until = t + 2.65
        f.action('grip_pole', run, this.hand * 0.35)
      }
    } else if (!tuck || steer * this.turn < -0.46) {
      this.letGo(t)
    } else {
      this.held += dt
      this.working = clamp(this.working + this.turn * me.yaw * dt, 0, 0.5)
    }
    return false
  }
}

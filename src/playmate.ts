import { clamp, damp, smooth } from './course.ts'
import { across, ahead, type FieldSkier, type RiderSide } from './fieldSkier.ts'
import {
  angleDelta,
  buildings,
  chute,
  toboggan,
  distance,
  lookout,
  pineLine,
  pipe,
  pipeStrength,
  rail,
  roof,
  type Bough,
  type Park,
  type Spot
} from './snowPark.ts'
import type { Snowball } from './snowball.ts'
import type { FieldHabits } from './fieldHabits.ts'
import { FieldGuide } from './fieldGuide.ts'

type Intent = 'meet' | 'invite' | 'lead' | 'hunt' | 'find' | 'wait' | 'quiet' | 'coast' | 'ambush' | 'roll'
const swap = (side: RiderSide): RiderSide => (side === 1 ? -1 : 1)

// This controller only sees the two bodies, the ground and what has already
// happened. In particular it has no access to the player's next input.
export class Playmate {
  intent: Intent = 'meet'
  lane: RiderSide = -1
  private focus = 0
  private started = 0
  private nextInvite = 0
  private away = 0
  private ignored = 0
  private quietUntil = 0
  private invitationHeading = 0
  private invitationGap = 0
  private startSpeed = 0
  private fork = false
  private crossing: 'roof' | 'bridge' | undefined
  private yields = false
  private lost = false
  private changeAt = 7
  private following = false
  private alignAt = -10
  private attemptAt = Infinity
  private sideSeen = 0
  private sameSide = 0
  private trap?: Bough
  private learned = false
  private escape?: number
  private lastClaim = -10
  private misses = 0
  private exchange = 0
  private reply = false
  private jumpAt = Infinity
  private copyAt = Infinity
  private copying = false
  private gaveRoom = -10
  private opening = 0
  readonly goal: Spot = { x: 0, z: 0 }
  readonly guide = new FieldGuide()

  private readonly me: FieldSkier
  private readonly pal: FieldSkier
  private readonly park: Park
  constructor(me: FieldSkier, pal: FieldSkier, park: Park) {
    this.me = me
    this.pal = pal
    this.park = park
  }

  private set(intent: Intent, t: number) {
    if (this.intent === intent) return
    this.intent = intent
    this.started = t
    this.away = 0
  }
  private settle(t: number) {
    this.trap = undefined
    this.reply = false
    this.attemptAt = Infinity
    this.exchange = 0
    this.nextInvite = Math.max(this.nextInvite, t + 3)
    this.set(this.ignored >= 2 ? 'quiet' : 'coast', t)
  }

  private invite(t: number) {
    this.set('invite', t)
    this.invitationHeading = this.me.travel
    this.invitationGap = 0
    this.startSpeed = this.me.pose.speed
    this.nextInvite = t + 12
  }
  picked(t: number, owner: RiderSide) {
    this.lastClaim = t
    if (owner < 0) {
      if (t >= this.quietUntil) this.invite(t)
      else this.settle(t)
    } else this.chase(t)
  }
  private chase(t: number) {
    // A volley on the apron takes precedence over choosing a lane.
    // Once on the lip, finish the crossing before trying to cut back.
    if (this.pal.s < roof.lip - 10 && !this.pal.airborne) this.crossing = undefined
    this.set('hunt', t)
    this.reply = true
    this.attemptAt = Math.max(t + 0.8, this.lastClaim + 1.5)
    this.lane = across(this.me, this.pal) < 0 ? -1 : 1
  }
  touch(t: number, by: RiderSide, side: number, won: boolean) {
    if (by > 0) {
      this.ignored = 0
      this.misses = 0
      this.opening = 0
      if (won) {
        this.sameSide = side === this.sideSeen ? this.sameSide + 1 : 1
        this.sideSeen = side
        this.learned = this.defending
      }
    }
    if (won) {
      this.lastClaim = t
      this.exchange++
    }
    if (this.exchange >= 2 || by < 0) this.settle(t)
    else this.chase(t)
  }
  missed(t: number, by: RiderSide) {
    if (by < 0) this.settle(t)
    else if (++this.misses >= 2) {
      this.misses = 0
      this.opening = 1.5
      this.following = false
      this.lane = across(this.me, this.pal) < 0 ? -1 : 1
      this.settle(t)
    }
  }
  release(t: number) {
    this.settle(t)
    this.nextInvite = t + 12
    this.following = this.lost = false
    this.fork = false
    this.focus = 0
    this.crossing = undefined
    this.copyAt = this.jumpAt = Infinity
    this.copying = false
    this.opening = 0
  }
  offer(dt: number) {
    // Count only time that the novice can actually use the button.
    this.opening = Math.max(0, this.opening - dt)
  }
  get offering() {
    return this.intent === 'invite'
  }
  get pursuing() {
    return this.reply
  }
  get defending() {
    return this.sameSide >= 2
  }
  get active() {
    return this.offering || this.intent === 'lead' || this.intent === 'hunt' || this.intent === 'ambush'
  }
  counter(t: number) {
    if (!this.reply || this.intent !== 'hunt' || t < this.attemptAt) return false
    this.attemptAt = Infinity
    return true
  }
  mirrorJump(t: number) {
    if (distance(this.me, this.pal) < 6 && !this.reply && !this.pal.airborne) this.jumpAt = t + 0.16
  }

  private showOff(t: number, busy: boolean, d: number) {
    const { me, pal } = this
    if (d < 12 && !busy && Math.abs(me.pose.spin) > Math.PI && this.copyAt === Infinity && !this.copying)
      this.copyAt = t + 1.65
    if (t - this.copyAt > 6) this.copyAt = Infinity
    if (this.copying && pal.airborne) {
      pal.style(pal.pose.airTime < 0.09 ? 0 : this.lane, false)
    } else if (this.copying) {
      this.copying = false
      if (pal.impact > 0.18 || Math.abs(angleDelta(me.travel, pal.travel)) > 0.88) {
        pal.recovery = 0.6
        pal.buriedAt = t
      } else pal.waving = 1
    }
    if (
      t < this.copyAt ||
      busy ||
      this.active ||
      this.lost ||
      d > 6 ||
      me.rest ||
      pal.rest ||
      pal.airborne ||
      me.airborne ||
      pal.onRoof ||
      (pal.s > 260 && pal.s < 565) ||
      Math.abs(pal.pose.lean) > 0.31
    )
      return
    const landing = { x: pal.x + pal.dx * pal.pose.speed * 1.32, z: pal.z + pal.dz * pal.pose.speed * 1.32 }
    if (this.park.marks.some((m) => distance(m, landing) < 3.45)) return
    pal.liftOff()
    this.copyAt = Infinity
    this.copying = true
  }

  private avoid(axis: number) {
    const pal = this.pal
    const searching = this.intent === 'find'
    const beyond = 3.4 + pal.pose.speed * (searching ? 0.43 : 0.3)
    let steer = 0
    function skirt(m: Spot, r: number) {
      const f = ahead(pal, m)
      const view = beyond + (searching && r > 3 ? 8 : 0)
      if (f < 0 || f > view + r) return
      const x = across(pal, m)
      if (Math.abs(x) > r + 1.4) return
      const urgency =
        (1 - smooth(Math.abs(x), r, r + 1.4)) * (1 - smooth(f, r + (searching ? 4 : 0), view + r))
      if (urgency > Math.abs(steer)) steer = (x >= 0 ? -1 : 1) * urgency
    }
    for (const m of this.park.near(pal.z)) {
      if (m.snowman && this.intent === 'meet') continue
      skirt(m, m.snowman ? 1.15 : 1.42)
    }
    for (const b of buildings) skirt(b, Math.max(b.rx, b.rz) + 1.2)
    if (ahead(pal, this.me) > 0 && Math.abs(angleDelta(pal.heading, this.me.heading)) > 0.48)
      skirt(this.me, 1.15)
    return clamp(axis * (1 - Math.abs(steer)) + 1.48 * steer, -1, 1)
  }

  private followBall(t: number, dt: number, ball: Snowball) {
    const { pal, me } = this
    if (this.intent !== 'roll') {
      this.release(t)
      this.escape = undefined
      this.set('roll', t)
      this.lane = pal.x < ball.x ? -1 : 1
    }
    const push = !ball.cracked
    const reaction = t - ball.crackedAt
    if (!push && this.escape === undefined && ball.s > chute.turn + 12) {
      // If Chuan already took the outer exit, Xiaoman may choose the
      // exposed middle. Don't read the next turn and change his mind.
      this.escape = chute.x + (Math.abs(me.x - chute.x) > 2.8 ? 0.3 : 4.15 * this.lane)
    }
    const x = push ? ball.x + 0.68 * this.lane : (this.escape ?? chute.x + 2.55 * this.lane)
    const z = push ? Math.min(pal.z - 3, ball.z) : pal.z - 10
    const err = angleDelta(Math.atan2(x - pal.x, pal.z - z), pal.heading)
    const pace = push
      ? clamp(ball.speed + 1.95 * (ball.s - pal.s - 1.3), 4, 24)
      : clamp(9.45 + 0.17 * (me.s - pal.s), 8, 19)
    pal.rest = false
    pal.waving = push ? 0 : smooth(reaction, 0.07, 0.31) * (1 - smooth(reaction, 0.48, 0.95))
    pal.tap = pal.guard = 0
    pal.pushing = damp(pal.pushing, +(push && distance(pal, ball) < 3.6), 9, dt)
    const turn = clamp(2.48 * err, -1, 1)
    pal.glide(dt, push ? turn : this.avoid(turn), pace, !push && reaction > 0.63, this.park)
  }

  tick(
    t: number,
    dt: number,
    holding: boolean,
    turns: number,
    busy: boolean,
    ball: Snowball,
    bend: boolean,
    habits?: FieldHabits
  ) {
    const me = this.me,
      pal = this.pal
    this.guide.step(
      t,
      dt,
      me,
      pal,
      ball,
      !busy && !this.reply && !me.rest && !ball.rolling && !this.trap,
      this.intent === 'quiet' || t < this.quietUntil,
      this.park.sled?.x === toboggan.x
    )
    if (ball.rolling) return this.followBall(t, dt, ball)
    if (this.intent === 'roll') this.release(t)
    if (
      habits &&
      !busy &&
      !this.reply &&
      this.intent !== 'quiet' &&
      !pal.airborne &&
      !me.rest &&
      -me.dz > 0.67
    ) {
      if (me.s > 47 && me.s < 78 && habits.route)
        pal.point = habits.route * smooth(me.s, 47, 56) * (1 - smooth(me.s, 66, 78))
      if (habits.waited && me.s > 108 && me.s < 137 && me.x < -16)
        pal.point = -smooth(me.s, 108, 115) * (1 - smooth(me.s, 126, 137))
    }
    const d = distance(me, pal)
    const longitudinal = ahead(me, pal)
    const acrossNow = across(me, pal)
    const left = acrossNow < 0 ? -1 : 1
    const pace = me.pose.speed
    const goingDown = -me.dz > 0.71
    const west = bend && me.s < 112 && me.x < -4 && (me.x < -18 || (me.s < 70 && me.x + me.dx * 14 < -17))
    if (west && this.fork && !busy && !this.reply) this.release(t)
    const age = t - this.started
    if (
      this.trap &&
      (busy ||
        d > 14 ||
        me.rest ||
        turns > 0.2 ||
        age > 4.3 ||
        ahead(me, this.trap) < -4 ||
        (this.trap.tree.bare && t - this.trap.tree.hit > 0.8))
    )
      this.settle(t)
    if (
      this.learned &&
      !busy &&
      !this.crossing &&
      !this.fork &&
      this.ignored < 2 &&
      d < 7 &&
      !me.rest &&
      !me.airborne &&
      turns < 0.12
    ) {
      this.trap = this.park.branches.find(
        (p) => !p.tree.bare && ahead(me, p) > 10 && ahead(me, p) < 34 && Math.abs(across(me, p)) < 6
      )
      if (this.trap) {
        this.learned = this.reply = false
        this.set('ambush', t)
      }
    }
    // Commit at the clock. The route on the other level is an actual
    // alternative: its own takeoff, travel time and landing surface.
    if (
      this.crossing &&
      (me.s < 249 ||
        me.s > rail.s + 56 ||
        pal.s > rail.s + 57 ||
        -me.dz < 0.12 ||
        ((me.x < roof.x - roof.half - 5 || me.x > chute.x - 3) && !pal.onRoof && !pal.airborne) ||
        Math.abs(me.s - pal.s) > 40)
    ) {
      this.crossing = undefined
      this.lane = left
      this.changeAt = t + 5
      if (this.intent === 'hunt') this.started = t
    }
    if (
      !this.crossing &&
      !busy &&
      !this.reply &&
      this.intent !== 'quiet' &&
      goingDown &&
      me.s > 265 &&
      me.s < 286 &&
      d < 14 &&
      me.x > -23 &&
      me.x < 13
    ) {
      this.crossing =
        habits?.flight === 'roof' && pace > 14
          ? 'roof'
          : pace < 13 || me.x + me.dx * 14 < -4
            ? 'bridge'
            : 'roof'
    }
    const returningAcrossLake = me.s > 156 && me.x < 0 && me.dx > 0 && me.dz < 0
    const onCourse = -me.dz > 0.38 || returningAcrossLake
    const split =
      this.crossing !== undefined ||
      (onCourse && me.s > 47 && me.s < 255 && this.fork && Math.abs(me.s - pal.s) < 24)
    if (this.intent === 'meet' && (me.s > 32 || pal.s > 32 || t > 5 || d > 13 || turns > 0.15))
      this.set('coast', t)
    if (this.offering) {
      this.invitationGap = Math.max(this.invitationGap, d)
      const away = Math.abs(angleDelta(this.invitationHeading, me.heading)) > Math.PI / 3
      this.away = away ? this.away + dt : 0
      const closing = d + 1.8 < this.invitationGap && pace > 12 && pace > this.startSpeed + 1.2
      const turn = angleDelta(me.travel, this.invitationHeading)
      const following = turn * acrossNow > 0.3 && this.invitationGap - d > 1.72 && longitudinal > 0
      if (this.away > 0.8 || age > 4) {
        this.ignored++
        if (this.ignored >= 2) this.quietUntil = t + 30
        this.settle(t)
      } else if (age > 0.72 && !away && (closing || following)) {
        this.ignored = 0
        this.set('lead', t)
      }
    }
    if (!busy) {
      if (me.rest) {
        if (this.intent !== 'wait') {
          this.release(t)
          this.set('wait', t)
        }
      } else if (this.intent === 'wait') this.settle(t)
      else if (
        !split &&
        (d > 16 || (!this.lost && d > 7.5 && Math.abs(angleDelta(me.travel, pal.travel)) > 0.93))
      ) {
        this.lost = true
        this.set('find', t)
      } else if (this.intent === 'find' && d < 5.6) {
        this.lost = false
        if (this.reply) this.chase(t)
        else this.settle(t)
        this.lane = left
      } else if (
        this.intent === 'coast' &&
        !this.opening &&
        t >= Math.max(this.quietUntil, this.nextInvite) &&
        d < 5.5 &&
        t - this.started > 7 &&
        turns < 0.15 &&
        !me.airborne &&
        goingDown
      ) {
        this.invite(t)
      }
    }
    if (me.s < 47 || me.s > 255 || !onCourse || this.intent !== 'lead') this.fork = false
    if (
      holding &&
      !busy &&
      goingDown &&
      me.s > 48 &&
      me.s < 91 &&
      pal.s > 41 &&
      d < 14 &&
      Math.abs(me.x) < 20 &&
      (this.offering || (this.intent === 'coast' && this.ignored === 0)) &&
      Math.abs(me.dx) > 0.18
    ) {
      this.ignored = 0
      this.set('lead', t)
    }
    if (
      this.intent === 'lead' &&
      goingDown &&
      me.s > 48 &&
      me.s < 102 &&
      pal.s > 41 &&
      d < 15 &&
      (Math.abs(me.x) > 3.2 || Math.abs(me.dx) > 0.18)
    )
      this.fork = !west
    // When Chuan drifts wide, finish the bend to the clock rather than
    // skating sideways away from the shortcut just to stay beside him.
    if (this.fork && (pal.s >= 248 || (pal.s > 226 && Math.abs(me.x - pal.x) < 9 && -me.dz > 0.86))) {
      this.changeAt = t + 4.7
      this.gaveRoom = t + 0.9
      this.lane = acrossNow >= 0 ? 1 : -1
      this.fork = false
      this.settle(t)
    }
    if (this.intent === 'lead' && age > 8 && !this.fork) this.settle(t)
    if (this.intent === 'hunt' && !this.crossing && t - this.started > 9 && !busy) this.settle(t)

    const chase = this.intent === 'hunt'
    const waiting = this.intent === 'wait'
    if (
      !busy &&
      !this.opening &&
      !this.active &&
      t > this.changeAt &&
      !waiting &&
      turns < 0.05 &&
      d < 7.5 &&
      Math.abs(me.pose.lean) < 0.32
    ) {
      // Get enough clear air in front before moving across his path.
      if (!this.following) {
        this.following = true
        this.alignAt = t
      }
      if (longitudinal > 4 || t - this.alignAt > 3) {
        if (longitudinal > 3.3) this.lane = swap(left)
        this.following = false
        this.changeAt = t + 8
      }
    } else if (busy || this.active || waiting || turns > 0.1) this.following = false
    let lead = this.following ? 5.8 : 1.65 + 1.7 * Math.sin(0.92 * t)
    if (this.offering) lead = age < 1.1 ? 3.65 : 1.2
    if (this.intent === 'lead') lead = holding ? 6 : 3
    if (chase) lead = 1.1
    if (this.intent === 'quiet') lead = 1.8
    if (busy || this.opening || t - this.gaveRoom < 1.65) lead = 0.63
    if (turns > 0.1) lead *= 1 - turns
    const dest = this.goal
    const gap = lead - longitudinal
    let speed = clamp(pace + gap * 1.9, 3, 26.5)
    const offset = (2.75 + 0.35 * Math.sin(t * 1.2)) * this.lane
    const sight = Math.max(3.8, pace * 0.41)
    const aim = me.travel + me.yaw * 0.18
    const range = sight + Math.max(0, gap) * 0.35
    dest.x = me.x + Math.sin(aim) * (longitudinal + range) + Math.cos(aim) * offset
    dest.z = me.z - Math.cos(aim) * (longitudinal + range) + Math.sin(aim) * offset
    if (this.trap) {
      const target = this.trap
      const gap = ahead(pal, target)
      const off = Math.sign(target.x - target.tree.x)
      dest.x = target.x + off * (gap > 4 ? 1.24 : 3.78)
      dest.z = gap > 8 ? target.z : target.z - 9
      speed = clamp(pace + 1.62 * (4 - longitudinal), 6.5, 25)
    } else if (this.intent === 'meet') {
      // When Chuan cuts in early, give him the inside instead of
      // running through his legs to collect the first hat.
      if (me.s > 3 && me.s < 19 && me.x < 0.42 && (me.dx < -0.1 || me.x < -0.6)) this.yields = true
      dest.x = this.yields ? 2.4 : -1.55
      dest.z = -33
      speed = clamp(pace + (this.yields ? -3 : 1.55) - 1.5 * longitudinal, 5, 22)
    } else if (this.fork) {
      const next = pal.s + Math.max(7, pace * 0.56)
      const lake = habits?.route === -1
      dest.x = lake ? -14 * smooth(next, 60, 114) * (1 - smooth(next, 168, 220)) : pineLine(next)
      dest.z = -next
      speed = clamp(pace + (me.s + 9 - pal.s) * 0.55, 8.5, 24.2)
      this.lane = lake ? -1 : 1
    } else if (this.crossing && pal.s < rail.s + 50) {
      const upper = this.crossing === 'roof'
      const center = upper ? roof.x + 4.1 + 1.8 * smooth(pal.s, roof.eave - 15, roof.eave) : 7
      const exit = smooth(pal.s, rail.s + 4, rail.s + 48)
      dest.x = center + (me.x + 3 * this.lane - center) * exit
      dest.z = pal.z - Math.max(8, pace * 0.54)
      const margin = upper ? 23 : 2.5
      speed = clamp(
        pace + 0.6 * (me.s + margin - pal.s),
        upper && pal.s > 291 && pal.s < rail.s ? 17 : 5,
        26.5
      )
    } else if (waiting || me.rest) {
      const dx = me.x < lookout.x - 1.5 ? 1 : this.lane
      dest.x = me.x + 2.52 * dx
      dest.z = me.z - 1.28
      const gap = distance(pal, dest)
      speed = d < 3.7 || gap < 1.1 ? 0 : clamp(gap * 1.72, 2.6, 17)
    } else if (this.intent === 'find' || longitudinal > lead + 6) {
      const pursuit = this.intent === 'find'
      speed = pursuit ? clamp(pace + 10 + (d - 18) * 0.25, 10, 32) : Math.max(1, pace * 0.42)
      if (pursuit && longitudinal > 6 && goingDown && -pal.dz > 0.75 && Math.abs(acrossNow) < 15) {
        // After flying over the train, let him catch us by coasting in
        // front instead of turning straight back into the oncoming skis.
        speed = Math.max(3, pace * 0.56)
        dest.x = me.x + offset
        dest.z = pal.z - 14
      } else if (pursuit) {
        const next = Math.min(0.68 * d, 0.65 * pace)
        dest.x = me.x + Math.sin(aim) * next - me.dz * offset
        dest.z = me.z - Math.cos(aim) * next + me.dx * offset
      }
    }
    // Brake across the lake before reaching his shoulder. Pointing straight
    // at a moving skier on the ice carries us clear across his line before
    // the rear hand has time to close around the basket.
    if (
      bend &&
      !busy &&
      !split &&
      !this.reply &&
      !this.trap &&
      goingDown &&
      !me.rest &&
      me.x < -18 &&
      me.x > -36 &&
      me.s > 91 &&
      me.s < 193 &&
      !pal.airborne &&
      -pal.dz > 0.25
    ) {
      const side = pal.x > me.x ? 1 : -1
      const drift = pal.ice * 0.44
      const line = me.x + 1.85 * side + pace * me.dx * 0.52
      dest.x = line - pal.dx * pal.pose.speed * drift
      dest.z = pal.z - 12
      const goal = longitudinal >= 0 ? 1.55 : -1.55
      speed = clamp(pace + 1.65 * (goal - longitudinal) - pal.ice * 4.55, 6, 29)
    }
    // When the two routes diverge, finish the roof traverse instead of
    // trying to cut sideways through its snow net to reach a skier below.
    if (pal.onRoof && !me.onRoof && !pal.airborne) {
      const back = pal.dz > 0.2 && pal.s < roof.eave - 8
      dest.x = this.crossing === 'roof' ? roof.x + 4 + 2.7 * smooth(pal.s, roof.eave - 17, roof.eave) : roof.x
      dest.z = pal.z + (back ? 14 : -14)
      speed = back ? 16 : this.crossing === 'roof' ? 26 : 22
    }
    const error = angleDelta(Math.atan2(dest.x - pal.x, pal.z - dest.z), pal.heading)
    if (!this.fork && !this.crossing && Math.abs(error) > 0.75)
      speed = Math.min(speed, Math.max(this.lost && d > 20 ? 5.7 : 4.2, 27 - 19 * Math.abs(error)))
    let steer = clamp(error * 2, -1, 1)
    // For a sustained turn aim tangentially around the same centre. Advance
    // under our own edges, including the longer distance on the outside arc.
    if (turns > 0.12 && Math.abs(me.yaw) > 0.75 && !pal.airborne && !me.airborne && d < 15) {
      const dir = Math.sign(me.yaw)
      const radius = pace / me.yaw
      const cx = me.x + Math.cos(me.heading) * radius
      const cz = me.z + Math.sin(me.heading) * radius
      const dx = cx - pal.x,
        dz = cz - pal.z
      const arc = Math.hypot(dx, dz)
      const parallel = Math.abs(radius) + 2.65
      const tangent = Math.atan2(dir * dz, dir * dx)
      const bank = clamp((arc - parallel) * 0.18, -0.51, 0.72)
      steer = clamp(me.yaw * 0.43 + 1.6 * angleDelta(tangent + dir * bank, pal.heading), -1, 1)
      speed = clamp(Math.abs(me.yaw) * parallel + dir * angleDelta(me.heading, tangent) * 3.4 + 1.06, 4, 26)
    }
    // Once Chuan has left the halfpipe, coast across the rim below
    // launch speed. Charging after him at full tilt repeatedly throws
    // the skis back into the same wall.
    if (
      this.lost &&
      pipeStrength(pal.s) > 0.24 &&
      Math.abs(me.x - pipe.x) > pipe.wall + 1.6 &&
      Math.abs(pal.x - pipe.x) < pipe.wall &&
      (me.x - pipe.x) * pal.dx > 0
    )
      speed = Math.min(speed, 8.7)
    const circleBack = this.lost && pal.pose.speed < 6 && d > 16
    const axis =
      Math.abs(error) > (this.lost && !circleBack ? 0.66 : 1.75) || pal.onRoof || pal.airborne
        ? steer
        : this.avoid(steer)
    const still = waiting && speed < 0.5
    pal.rest = still
    if (this.crossing === 'roof' && pal.onRoof && !pal.airborne && pal.s > roof.eave - 1) pal.release()
    const face = angleDelta(Math.atan2(me.x - pal.x, pal.z - me.z), pal.heading)
    pal.glide(
      dt,
      this.guide.showing ? this.guide.steering : still ? clamp(face * 1.13, -1, 1) : axis,
      this.guide.showing ? this.guide.pace(pace) : speed,
      this.guide.showing || (speed > 15 && Math.abs(error) < 0.58 && Math.abs(axis) < 0.7),
      this.park
    )
    if (pal.airborne && pal.jump === 'roof' && pal.pose.airTime > 0.28) pal.style(0, true)
    if (t >= this.jumpAt) {
      if (t - this.jumpAt < 0.08 && !pal.airborne && d < 8 && !this.reply) pal.liftOff()
      this.jumpAt = Infinity
    }
    pal.guard = damp(pal.guard, +(holding && (this.offering || (this.defending && d < 5))), 10, dt)
    pal.guardSide = this.defending ? -this.sideSeen : 0
    const tap = this.trap && distance(pal, this.trap) < 13 ? Math.sign(across(pal, this.trap.tree)) : 0
    pal.tap = damp(pal.tap, tap, 8, dt)
    this.focus = damp(
      this.focus,
      +(
        (this.offering || (this.intent === 'lead' && longitudinal > 3 && d < 10 && t - this.started < 1.4)) &&
        !busy
      ),
      7,
      dt
    )
    pal.waving = this.focus
    this.showOff(t, busy, d)
  }
}

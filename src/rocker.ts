import { clamp, damp, smooth } from './course.ts'
import { angleDelta, distance, onSwing, swings } from './snowPark.ts'
import type { FieldSkier } from './fieldSkier.ts'
import type { MeadowPlay } from './meadowPlay.ts'

const X = swings.x
const pairWindow = 16
const lane = (r: FieldSkier) => X + swings.lane * r.side

// The two levers pivot along the run, not across it. On the first one
// Chuan pushes Xiaoman into the air; their ends trade jobs at the next.
export class Rockers {
  readonly decks = swings.at.map((s, i) => ({ s, angle: 0, push: i ? -1 : 1, at: -10, launched: 0 }))
  active = false
  loading = false
  private last = -100
  private approach = 0
  private firstJump = -100
  completed = false
  get hint() {
    if (!this.active || this.approach < 0 || this.approach > 2.18) return ''
    if (this.first) return '踩蓝板，把小满弹起来'
    return this.firstJump > 0 ? '换你了，滑上蓝板' : '站上蓝板，等小满踩下去'
  }
  private first = true
  get view() {
    return this.last
  }
  ski(f: MeadowPlay, dt: number) {
    const { chuan: a, xiao: b, run: r } = f
    // Use the same approach cone on entry and exit. Otherwise a skier
    // traversing the run would recall and dismiss Xiaoman every other step.
    const inside =
      a.x > -72 &&
      a.s > 51 &&
      a.s < 219 &&
      (a.s <= 94 ? a.x < -38 && a.dz < 0.14 : a.x <= -47 && a.dz <= -0.4)
    const free = inside && !a.rest && !f.duel.busy && !f.tow.active && !f.friend.pursuing && !a.recovery
    if (!free) {
      if (this.active) {
        b.rest = false
        b.point = 0
        f.friend.release(r.time)
      }
      this.active = false
      return false
    }
    const first = a.s < swings.at[0] + 10
    if (!this.active) {
      if (distance(a, b) > 39) return false
      if (first || r.time - this.firstJump >= pairWindow) this.firstJump = -100
      f.friend.release(r.time)
      this.active = true
      this.approach = -1
    }
    const at = swings.at[first ? 0 : 1],
      left = at - a.s
    if (this.first !== first) this.approach = -1
    if (left < 29 && this.approach < 0) this.approach = 0
    if (this.approach >= 0) this.approach += dt
    this.first = first
    const ready = first && b.s > at - 2 && b.s < at + 3.8 && Math.abs(b.x - lane(b)) < 2.3 && a.s < at + 2
    const lookAhead = clamp(b.pose.speed * 0.48, 5, 14)
    const theta = angleDelta(Math.atan2(lane(b) - b.x, lookAhead), b.heading)
    const turn = clamp(2.18 * theta, -1, 1)
    const catchUp = a.pose.speed + 1.8 * (a.s - b.s - (first ? -6 : 1.1))
    const pace = first
      ? Math.min(30, Math.max(catchUp, 6), Math.max(4, (at + 2 - b.s) * 3.1))
      : clamp(catchUp, 5, 30)
    b.rest = ready && !b.airborne
    b.guard = b.tap = 0
    b.point = damp(b.point, ready ? 1 : 0, 12, dt)
    b.waving = damp(b.waving, ready ? 1 : 0, 8, dt)
    b.glide(
      dt,
      turn,
      Math.min(pace, Math.max(7, 32 - 13 * Math.abs(theta))),
      Math.abs(theta) < 0.56 && pace > 15,
      f.park
    )
    if (b.airborne && b.jump === 'seesaw') b.style(0, true)
    return true
  }
  contact(f: MeadowPlay, dt: number) {
    const t = f.run.time,
      a = f.chuan,
      b = f.xiao
    this.loading = false
    a.plank = b.plank = undefined
    if (a.x > -25 && b.x > -25 && t - this.last > 2.5) return
    for (const deck of this.decks) {
      const pushing = deck.push > 0 ? a : b,
        flying = deck.push > 0 ? b : a
      const on = (r: FieldSkier) => !r.airborne && onSwing(r.x, r.s, deck.s)
      const onA = on(a),
        onB = on(b)
      this.loading ||= this.active && Math.abs(a.s - deck.s) < 14
      const together = this.active && onA && onB && a.x > X + 0.78 && b.x < X - 0.78
      if (Math.abs(deck.s - a.s) > 19 && Math.abs(deck.s - b.s) > 19) deck.launched = 0
      if (
        together &&
        !deck.launched &&
        t - deck.at > 2.5 &&
        pushing.s > deck.s - 4.75 &&
        pushing.pose.speed > 5.5 &&
        -pushing.dz > 0.61 &&
        !pushing.pose.landing
      ) {
        deck.at = t
        f.action('rocker', f.run, deck.push * 0.41)
      }
      const age = t - deck.at
      const torque = ((onA ? a.x - X : 0) + (onB ? b.x - X : 0)) * -0.008
      const kick = smooth(age, 0, 0.19) * (1 - smooth(age, 0.27, 0.72))
      deck.angle = damp(
        deck.angle,
        clamp(torque - deck.push * kick * 0.174, -0.16, 0.16),
        age < 0.22 ? 32 : 9,
        dt
      )
      for (const r of [a, b])
        if (on(r)) {
          r.plank = deck
          r.y = r.ground = r.surface(r.x, r.z)
        }
      if (together && !deck.launched && age >= 0.167 && age < 0.19) {
        this.approach = 3
        if (deck.push > 0) this.firstJump = t
        else this.completed = t - this.firstJump < pairWindow
        deck.launched = flying.side
        flying.rest = false
        flying.pose.speed = clamp(Math.max(flying.pose.speed + 4.4, pushing.pose.speed), 14.8, 29)
        flying.liftOff('seesaw', pushing.pose.tuck > 0.42)
        this.last = t
        f.action('springboard', f.run, -deck.push * 0.57)
      }
    }
  }
}

import { clamp, damp, smooth } from './course.ts'
import { ahead, across, type FieldSkier } from './fieldSkier.ts'
import { angleDelta, distance, ravine } from './snowPark.ts'
import type { MeadowPlay } from './meadowPlay.ts'
import { Tow } from './tow.ts'

type Outcome = 'pulled' | 'saved' | 'safe' | 'powder'
const inside = (r: FieldSkier) => Math.abs(r.x - ravine.x) < ravine.half
export const snowLine = (age: number) =>
  Math.min(ravine.end, ravine.crest + Math.max(0, age - 0.64) * (8.55 + 0.89 * age))

export class Avalanche {
  front = ravine.crest
  started = -100
  leadIn = false
  running = false
  result?: Outcome
  readonly pole = new Tow()
  private together = 0
  private passedAt = -100
  private armed = false
  private contact = 0
  private lastShake = 0
  private finish = -100
  private side = 1
  private entered = false
  private helped = false
  private wasHit = false
  private invitedAt = 0
  get busy() {
    return this.running || this.leadIn
  }
  get warning() {
    return this.running && this.front === ravine.crest
  }
  get ready() {
    return this.pole.active && !this.pole.joined
  }
  get hint() {
    if (!this.running) return ''
    if (this.ready) {
      if (!this.armed) return '松开，再按住俯身接杖'
      return this.pole.leader!.side > 0 ? '按住俯身，拉小满一把' : '按住俯身，抓住小满的杖'
    }
    return !this.helped && !this.wasHit ? '雪浪来了，往两边躲！' : ''
  }
  invitation(t: number) {
    return this.leadIn && t - this.invitedAt < 2.6 ? '跟小满穿过裂雪口' : ''
  }
  get boost() {
    return this.helped && this.running && this.together < 3.25 ? 8 : 0
  }
  level(t: number) {
    return smooth(t - this.started, 0.13, 0.84) * (this.running ? 1 : 1 - smooth(t - this.finish, 0, 1.02))
  }

  private close(f: MeadowPlay, outcome: Outcome) {
    this.running = this.leadIn = false
    this.finish = f.run.time
    this.result = outcome
    this.pole.letGo(this.finish)
    f.friend.release(this.finish)
  }

  // A player cutting across the same snow on their own never starts a
  // slide. We have to see the orange skis cross the saddle first.
  enter(f: MeadowPlay, oldS: number, oldPal: number) {
    const { chuan: a, xiao: b, run } = f
    if (
      !f.options.rescue ||
      run.time - this.finish < 9 ||
      f.ball.rolling ||
      f.duel.busy ||
      f.friend.pursuing ||
      f.tow.active
    ) {
      this.leadIn = false
      return
    }
    if (
      !this.leadIn &&
      a.x > 18 &&
      a.x < 72 &&
      a.s < 29 &&
      a.s > -36 &&
      a.dx > 0.1 &&
      distance(a, b) < 17 &&
      f.friend.intent !== 'quiet'
    ) {
      this.leadIn = true
      this.invitedAt = run.time
      this.passedAt = -100
      f.friend.release(run.time)
    }
    if (!this.leadIn) return
    if (
      a.s > ravine.entry + 1 ||
      a.x < 13 ||
      a.x > 78 ||
      a.dz > 0.9 ||
      (a.dz > 0.4 && distance(a, b) > 23) ||
      (a.dx < -0.45 && a.x < 39) ||
      run.time - this.invitedAt > 16
    ) {
      this.leadIn = false
      f.friend.release(run.time)
      return
    }
    if (oldPal < ravine.entry && b.s >= ravine.entry && inside(b)) this.passedAt = run.time
    if (
      oldS >= ravine.entry ||
      a.s < ravine.entry ||
      !inside(a) ||
      a.airborne ||
      run.time - this.passedAt > 5 ||
      b.s < a.s ||
      !inside(b)
    )
      return
    this.leadIn = false
    this.running = true
    this.started = run.time
    this.lastShake = run.time + 0.64
    this.front = ravine.crest
    this.entered = this.helped = this.wasHit = false
    this.together = this.contact = 0
    this.result = undefined
    this.side = Math.sign(across(a, b)) || 1
    f.action('slab', run, this.side * 0.27)
  }

  private guide(f: MeadowPlay, dt: number) {
    const { chuan: a, xiao: b } = f
    const aheadOfGate = ravine.entry - b.s
    const approaching = aheadOfGate > 13
    const x = ravine.x + (a.x < ravine.x ? 1.9 : -1.9)
    const s = approaching ? ravine.entry - 9 : b.s + 10
    const turn = angleDelta(Math.atan2(x - b.x, s - b.s), b.heading)
    const cruise = clamp(a.pose.speed + (a.s + 7 - b.s) * 0.96, 8, 28)
    const pace = approaching
      ? clamp(a.pose.speed + 10, 17, 29)
      : Math.min(cruise, Math.max(0, ravine.entry + 4 - b.s) * 1.9)
    b.waving = damp(b.waving, +(!approaching && aheadOfGate < 12), 5, dt)
    b.tap = b.point = b.guard = 0
    b.rest = pace < 0.4
    b.glide(
      dt,
      clamp(turn * 2.3, -1, 1),
      Math.min(pace, Math.max(6, 32 - 16 * Math.abs(turn))),
      pace > 15,
      f.park
    )
  }

  // Drive the companion on the same ground as the player, then measure
  // who actually leads. Both fast and slow entries leave time to respond.
  ski(f: MeadowPlay, dt: number, tuck: boolean, oldS: number) {
    const { chuan: a, xiao: b, run: r } = f
    const t = r.time,
      oldPal = b.s
    if (!this.running) {
      if (this.leadIn) this.guide(f, dt)
      this.enter(f, oldS, oldPal)
      return
    }
    const age = t - this.started
    if (!f.options.rescue) {
      this.close(f, 'safe')
      return
    }
    this.front = snowLine(age)
    if (t >= this.lastShake && this.front < ravine.end) {
      this.lastShake = t + 0.28
      f.action('slide', r, 0, 0.32 + 0.64 * (1 - smooth(a.s - this.front, 1, 34)))
    }
    const pole = this.pole
    if (!this.entered && age >= 0.86) {
      this.entered = true
      this.armed = !tuck
      if (ahead(a, b) > 0) pole.offer(b, a, t)
      else pole.offer(a, b, t)
    }
    if (!tuck) this.armed = true
    if (pole.active) {
      const hold = this.armed && tuck && pole.inReach(f.park)
      pole.pose(dt, hold || pole.joined)
      this.contact = hold ? this.contact + dt : 0
      if (!pole.joined && this.contact > 0.18) {
        pole.joined = true
        this.helped = true
        this.rescuer = pole.leader!.side
        f.action('grip_pole', r, 0.48 * this.side)
        f.action('sling', r, 0.51 * this.side)
      }
      if (
        distance(a, b) > 6 ||
        Math.abs(angleDelta(a.heading, b.heading)) > 1.1 ||
        this.together > 1.4 ||
        (pole.joined && !pole.inReach(f.park)) ||
        a.airborne
      )
        pole.letGo(t)
    }
    if (this.helped) this.together += dt
    if (pole.active) pole.follow(dt, a, b, f.park)
    else {
      const line = a.x + this.side * 1.98
      const target = angleDelta(Math.atan2(line - b.x, 11), b.heading)
      const pace = this.entered
        ? clamp(a.pose.speed + (a.s - b.s) * 1.6, 8, 30)
        : clamp(11 + (a.s + 2.7 - b.s) * 1.25, 5, 19)
      b.rest = false
      b.waving = 0
      b.glide(dt, clamp(target * 1.9, -1, 1), pace, pace > 14, f.park)
    }
    if (!inside(a) || a.s > ravine.end) {
      this.close(f, this.wasHit ? 'powder' : this.helped ? (this.rescuer === 1 ? 'pulled' : 'saved') : 'safe')
      return
    }
    for (const skier of [a, b]) {
      if (inside(skier) && this.front >= skier.s && skier.buriedAt < this.started && skier.pose.lift < 1.9) {
        if (!this.wasHit) f.action('burst', r, 0, 0.93)
        this.wasHit = true
        skier.buriedAt = t
        skier.recovery = 0.64
        skier.pose.speed *= 0.55
        if (pole.active) pole.letGo(t)
      }
    }
    if (
      this.wasHit &&
      a.buriedAt >= this.started &&
      (b.buriedAt >= this.started || !inside(b) || t - a.buriedAt > 0.6)
    )
      this.close(f, 'powder')
    else if (this.front >= ravine.end) this.close(f, this.wasHit ? 'powder' : 'safe')
  }
  private rescuer = 0
}

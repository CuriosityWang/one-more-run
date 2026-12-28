import { clamp, damp, mix, smooth } from './course.ts'
import type { FieldSkier } from './fieldSkier.ts'
import { angleDelta, distance, floorY, sledLine, toboggan } from './snowPark.ts'
import type { MeadowPlay } from './meadowPlay.ts'

const forward = -Math.PI / 2
const position = (p: FieldSkier) => ({ x: p.x, y: p.y, z: p.z, heading: p.heading })

export class Toboggan {
  x = toboggan.x
  z = toboggan.z
  heading = forward
  speed = 0
  yaw = 0
  bounce = 0
  riding = false
  waiting = false
  ready = false
  calls = 0
  together = 0
  raised = 0
  private dwell = 0
  private start = 0
  private offAt = Infinity
  private reload = false
  private pulling = false
  private vertical = 0
  private liftY = 0
  private flying = false
  private lastCue = 0
  private boostUntil = -10
  private seats: ReturnType<typeof position>[] = []
  private consume = false
  get progress() {
    return toboggan.x - this.x
  }
  get y() {
    return floorY(this.x, this.z) + this.bounce
  }
  get tilt() {
    if (this.flying) return Math.atan2(this.vertical, Math.max(2, this.speed)) * 0.58
    const x = Math.sin(this.heading) * 0.77,
      z = -Math.cos(this.heading) * 0.77
    return Math.atan((floorY(this.x + x, this.z + z) - floorY(this.x - x, this.z - z)) / 1.54)
  }
  get hint() {
    if (this.riding) return this.raised > 0.15 && !this.pulling ? '小满举杖时，按住俯身' : ''
    if (this.ready) return '点一下俯身，一起坐雪橇'
    return this.waiting ? '等小满过来' : ''
  }
  get leaving() {
    return this.offAt < Infinity
  }
  consumeTuck(held: boolean, released: boolean) {
    if (!this.consume) return false
    if (released || !held) this.consume = false
    return true
  }

  // Only a fresh press after coming to rest can start a ride. The
  // approach is a separate bay, west of the red and cream lift lanes.
  approach(f: MeadowPlay, dt: number, axis: number, tuck: boolean, press: boolean) {
    const { chuan: a, xiao: b, park, run } = f
    if (this.reload && a.s < 422 && b.s < 443) {
      this.x = toboggan.x
      this.z = toboggan.z
      this.heading = forward
      this.reload = false
    }
    park.sled = f.options.sled ? this : undefined
    const bay =
      f.options.sled &&
      !this.reload &&
      Math.abs(a.x - this.x) < 3.65 &&
      Math.abs(a.z - this.z) < 9.1 &&
      !a.airborne &&
      !a.recovery &&
      !f.duel.busy &&
      !f.ball.rolling &&
      Math.abs(axis) < 0.12
    if (this.ready && bay && press && !b.airborne && distance(b, this) < 4.8) {
      this.seats = [position(a), position(b)]
      this.riding = true
      this.calls = this.together = this.dwell = this.speed = this.yaw = this.bounce = this.raised = 0
      this.start = run.time
      this.offAt = Infinity
      this.waiting = this.ready = this.pulling = false
      this.boostUntil = -10
      this.lastCue = 0
      f.park.sled = undefined
      f.resetControls()
      f.friend.release(run.time)
      for (const r of [a, b]) {
        r.pat = r.guard = r.point = r.waving = r.tap = r.yaw = r.ice = r.impact = 0
        r.pose.speed = r.pose.lean = r.pose.stomp = r.pose.tuck = r.pose.landing = 0
        r.rest = false
      }
      f.action('board', run)
      return true
    }
    this.dwell = bay && !tuck && a.pose.speed <= 9.3 ? this.dwell + dt : 0
    this.waiting = this.dwell > 0.47
    if (this.waiting) a.rest = true
    this.ready =
      this.waiting &&
      a.pose.speed < 2 &&
      !b.airborne &&
      !b.recovery &&
      b.rest &&
      distance(b, this) < 2.7 &&
      b.pose.speed < 1
    if (!this.waiting) b.pat = 0
    return false
  }

  comeOver(f: MeadowPlay, dt: number) {
    const b = f.xiao
    const d = distance(b, this)
    const hand = b.x > this.x ? -1 : 1
    b.rest = d < 2.24
    const face = Math.atan2(this.x - b.x, b.z - this.z) - (b.rest ? hand * 0.69 : 0)
    const angle = angleDelta(face, b.heading)
    const brake = 1 - smooth(Math.abs(angle), 0.44, 1.36)
    b.glide(
      dt,
      clamp(1.68 * angle, -1, 1),
      Math.min(21, Math.max(3, (d - 1.4) * 1.45)) * brake,
      false,
      f.park
    )
    const tap = 0.74 + 0.26 * Math.sin(f.run.time * 10)
    b.pat = damp(b.pat, this.ready ? tap * hand : 0, 8, dt)
    b.waving = b.guard = b.tap = 0
  }

  tick(f: MeadowPlay, dt: number, axis: number, press: boolean, tuck: boolean, hopOff: boolean) {
    const t = f.run.time
    const age = t - this.start
    if (!this.leaving && (hopOff || !f.options.sled || this.progress >= toboggan.finish)) {
      this.offAt = t
      this.raised = 0
      this.pulling = false
      f.action('branch_land', f.run)
    }
    const leave = smooth(t - this.offAt, 0, 0.64)
    const board = smooth(age, 0, 0.79)
    const seat = board * (1 - leave)
    const prev = this.progress
    const wave = toboggan.waves[this.calls]
    if (wave && !this.leaving) {
      const left = wave - prev
      this.raised = smooth(left, 0, 3.1) * (1 - smooth(left, 10, 15))
      if (this.raised > 0.22 && this.lastCue === this.calls) {
        this.lastCue++
        f.action('twig', f.run, 0.51)
      }
      if (press && left < 14.5 && left > 0.5) this.pulling = true
      if (!tuck && left > 3.1) this.pulling = false
    }
    if (age > 0.71) {
      const lane = this.z - sledLine(this.progress)
      const tangent = Math.atan2(sledLine(prev + 4) - sledLine(prev + 7), 3)
      const steer = tangent + 0.33 * axis + clamp(lane * 0.104, -0.74, 0.74)
      const force = 2.1 * (steer - angleDelta(this.heading, forward))
      // A loaded two-seater turns in a wider arc than either skier.
      this.yaw = this.flying ? 0 : damp(this.yaw, clamp(force, -0.68, 0.68), 4.7, dt)
      this.heading += this.yaw * dt
      const glide = 10.5 + clamp(-10 * this.tilt, -2.5, 3.8) + 2.3 * Math.max(0, Math.sin(5.1 * age))
      if (!this.flying || this.leaving)
        this.speed = damp(
          this.speed,
          this.leaving ? 0 : glide + (t < this.boostUntil ? 6.4 : 0),
          this.leaving ? 5.6 : 2.3,
          dt
        )
      this.x += Math.sin(this.heading) * this.speed * dt
      this.z -= Math.cos(this.heading) * this.speed * dt
      if (wave && this.progress >= wave && !this.leaving) {
        this.calls++
        if (this.pulling) {
          this.together++
          this.boostUntil = t + 1.33
          this.speed += 5.8
          this.vertical = 2.96
          this.liftY = floorY(this.x, this.z)
          this.flying = true
          f.action('sling', f.run, 0.36)
        } else {
          this.speed *= 0.81
          f.action('roller', f.run)
        }
        this.pulling = false
      }
    }
    if (this.flying) {
      this.liftY += this.vertical * dt - 4.905 * dt * dt
      this.vertical -= 9.81 * dt
      this.bounce = Math.max(0, this.liftY - floorY(this.x, this.z)) * (1 - leave)
      if (!this.bounce) {
        this.flying = false
        f.action('runner_land', f.run)
        f.run.blue.landing = f.run.orange.landing = 1
      }
    }
    const lean = clamp(this.yaw / 0.64, -1, 1)
    for (const r of [f.chuan, f.xiao]) {
      const src = this.seats[r.side > 0 ? 0 : 1]
      const side = -r.side
      const lateral = (0.61 + 1.33 * leave) * side
      const along = -side * (0.24 + 0.8 * leave) + 2.13 * leave
      r.x = mix(src.x, this.x + Math.cos(this.heading) * lateral + Math.sin(this.heading) * along, board)
      r.z = mix(src.z, this.z + Math.sin(this.heading) * lateral - Math.cos(this.heading) * along, board)
      r.ground = floorY(r.x, r.z)
      r.y = mix(r.ground, this.y + 0.023 + along * Math.tan(this.tilt), seat)
      r.heading = r.travel = src.heading + angleDelta(this.heading, src.heading) * board + side * leave * 0.21
      r.seated = r.sleigh = seat
      r.seatSide = side
      r.polePush = r.side < 0 ? seat * this.raised : 0
      r.braceSled = seat * (this.pulling ? 1 : 0)
      r.pose.tuck = r.braceSled
      r.pose.landing = Math.max(0, r.pose.landing - 3 * dt)
      r.pose.lean = seat * lean
      r.pose.speed = this.speed * (1 - leave) + leave * 7.5
      r.pose.s += r.pose.speed * dt
      r.pose.lift = this.bounce * seat
    }
    f.cameraHeading += angleDelta(f.chuan.heading, f.cameraHeading) * (1 - Math.exp(-dt * 5.7))
    if (leave === 1) {
      this.riding = false
      this.reload = true
      this.speed = this.bounce = 0
      this.consume = tuck
      f.friend.release(t)
      f.park.sled = this
      f.action('arrive', f.run)
    }
  }
}

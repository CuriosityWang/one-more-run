import { clamp, smooth } from './course.ts'
import { across, ahead, type FieldSkier } from './fieldSkier.ts'
import { chute, chuteGrade, chuteX, distance, floorY } from './snowPark.ts'
import type { MeadowAction } from './meadowPlay.ts'
import type { Run } from './race.ts'

// Arc length, not the camera or either skier, advances the ball. The
// meander and the direct skiable chord meet again above the snow wall.
export class Snowball {
  x = chute.x
  z = -chute.seed
  angle = 0
  radius = 0.171
  speed = 0
  rolling = false
  crackedAt = -100
  burstAt = -100
  hit = 0
  pushedByFriend = false
  private nextRumble = 0
  get s() {
    return -this.z
  }
  get broken() {
    return this.burstAt >= 0
  }
  get cracked() {
    return this.crackedAt >= 0
  }
  get y() {
    return floorY(this.x, this.z) + this.radius
  }
  get heading() {
    return Math.atan(chuteGrade(this.s))
  }

  private touching(at: FieldSkier) {
    const d = ahead(at, this)
    return (
      at.pose.lift < 0.3 &&
      -at.dz > 0.46 &&
      at.pose.speed > 3 &&
      d >= 0 &&
      d < 1.51 + this.radius &&
      Math.abs(across(at, this)) < 0.73 + this.radius
    )
  }

  private reset() {
    this.x = chute.x
    this.z = -chute.seed
    this.radius = 0.171
    this.angle = this.hit = this.speed = 0
    this.crackedAt = this.burstAt = -100
    this.pushedByFriend = false
  }

  tick(dt: number, run: Run, me: FieldSkier, pal: FieldSkier, free: boolean, sound: MeadowAction) {
    const t = run.time
    if (this.broken) {
      const outside = (a: FieldSkier) => a.s < chute.seed - 36 || a.s > chute.wall + 33 || a.x < -16
      if (t - this.burstAt > 3 && outside(me) && outside(pal)) this.reset()
      return
    }
    if (!this.rolling) {
      if (!free || Math.abs(me.s - chute.seed) > 3 || !this.touching(me)) return
      this.rolling = true
      this.nextRumble = t
      this.speed = Math.max(7.1, me.pose.speed * 0.81)
    }
    if (!this.cracked) {
      if (this.touching(me)) this.speed = Math.max(this.speed, -me.dz * me.pose.speed * 0.96)
      if (!this.pushedByFriend && this.touching(pal)) {
        this.pushedByFriend = true
        this.speed += 0.74
      }
    }
    const metres = this.speed * dt
    const slope = chuteGrade(this.s)
    const y = floorY(this.x, this.z)
    this.z -= metres / Math.hypot(1, slope)
    this.x = chuteX(this.s)
    const drop = y - floorY(this.x, this.z)
    this.speed = Math.sqrt(Math.max(6.5 ** 2, this.speed ** 2 + ((2 * 9.81 * 5) / 7) * drop - 0.36 * metres))
    this.angle += metres / this.radius
    this.radius = Math.min(1.46, this.radius + metres * (this.cracked ? 0.0115 : 0.024))
    const d = distance(this, me)
    const pan = clamp(across(me, this) / 14, -0.88, 0.88)
    if (!this.cracked && this.radius >= 0.555) {
      this.crackedAt = t
      sound('crack', run, pan)
    }
    if (t >= this.nextRumble && d < 54) {
      const volume = (0.15 + 0.85 * smooth(this.radius, 0.18, 1.3)) * (1 - smooth(d, 3, 54))
      sound('roll', run, pan, volume)
      this.nextRumble = t + 0.185 - 0.091 * smooth(this.speed, 7, 22)
    }
    // The crack warns both skiers before the ball grows dangerous, even
    // if somebody decides to follow it around the whole bend.
    if (!this.cracked || t - this.crackedAt < 1.5) return
    const struck = (r: FieldSkier) => {
      const h = this.y - r.y
      return Math.hypot(distance(r, this), Math.max(0, -h, h - 1.6)) < this.radius + 0.27
    }
    const rider = struck(me) ? me : struck(pal) ? pal : undefined
    if (!rider && this.s < chute.wall - 3) return
    if (rider) {
      rider.buriedAt = t
      rider.recovery = 0.64
      rider.pose.speed *= 0.55
      this.hit = rider.side
    }
    this.rolling = false
    this.burstAt = t
    if (d < 71) sound('burst', run, pan, 1 - smooth(d, 9, 76))
  }
}

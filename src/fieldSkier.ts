import { clamp, damp, mix, smooth } from './course.ts'
import { SnowPrank } from './friendship.ts'
import type { Skier } from './race.ts'
import {
  angleDelta,
  archY,
  buildings,
  chute,
  edgeX,
  floorY,
  iceAt,
  north,
  onSwing,
  swings,
  south,
  roof,
  overRoof,
  roofY,
  beams,
  pipe,
  pipeStrength,
  rail,
  type Park,
  type Spot
} from './snowPark.ts'

export type RiderSide = 1 | -1
export const tau = Math.PI * 2
const impulse = { kicker: 1.22, roof: 2.36, wall: 0.52 }
export const ahead = (a: FieldSkier, b: Spot) =>
  (b.x - a.x) * Math.sin(a.heading) - (b.z - a.z) * Math.cos(a.heading)
export const across = (a: FieldSkier, b: Spot) =>
  (b.x - a.x) * Math.cos(a.heading) + (b.z - a.z) * Math.sin(a.heading)

// Both skiers move in world space. Their Run poses carry the animated rig,
// not the position of either person in the park.
export class FieldSkier {
  z = 0
  heading = 0
  travel = 0
  y = 0
  ground = 0
  yaw = 0
  ice = 0
  recovery = 0
  buriedAt = -10
  tap = 0
  pushing = 0
  readonly gesture = new SnowPrank()
  guard = 0
  guardSide = 0
  waving = 0
  point = 0
  reaching = 0
  lending = false
  pat = 0
  sleigh = 0
  polePush = 0
  braceSled = 0
  rest = false
  seated = 0
  seatSide = 0
  impact = 0
  private velocityY = 0
  onRoof = false
  jump: 'flat' | 'kicker' | 'roof' | 'wall' | 'drop' | 'tow' | 'seesaw' = 'flat'
  plank?: { s: number; angle: number }
  private releasedAt = -10
  private freeToSpin = false
  private turning = false
  private styleAt = -1
  private spinDir = 0
  private turns = 0
  private pumpSide = 0
  private pumpAt = -10
  private pumpTime = 0
  pumps = 0
  private jumpClock = 0
  private spinBrake = 0

  // The camera, skis and shadow follow the same layer that caught the landing.
  surface(x: number, z: number) {
    if (this.plank && onSwing(x, -z, this.plank.s))
      return swings.y + (x - swings.x) * Math.tan(this.plank.angle)
    return this.onRoof ? roofY(x, -z) : floorY(x, z)
  }

  readonly side: RiderSide
  readonly pose: Skier
  x: number
  constructor(side: RiderSide, pose: Skier, x: number) {
    this.side = side
    this.pose = pose
    this.x = x

    pose.speed = 15
    this.y = this.ground = floorY(x, 0)
  }
  get s() {
    return -this.z
  }
  get dx() {
    return Math.sin(this.travel)
  }
  get dz() {
    return -Math.cos(this.travel)
  }
  get airborne() {
    return this.pose.airDuration > 0
  }

  // A ski cuts around a trunk instead of stopping both riders at once.
  private touch(dx: number, dz: number, radius: number) {
    const d = Math.hypot(dx, dz)
    if (d >= radius) return
    const nx = d ? dx / d : 1,
      nz = d ? dz / d : 0
    this.x += nx * (radius - d)
    this.z += nz * (radius - d)
    const inward = this.dx * nx + this.dz * nz
    if (inward >= 0) return
    const tangent = this.dx * nz - this.dz * nx
    const sign = tangent >= 0 ? 1 : -1
    const deflect = angleDelta(Math.atan2(sign * nz, sign * nx), this.travel)
    this.heading += deflect
    this.travel += deflect
    this.pose.speed *= Math.abs(tangent)
    this.impact = Math.max(this.impact, -inward)
  }
  private obstacles(park: Park) {
    if (park.sled && Math.abs(this.z - park.sled.z) < 2)
      this.touch(this.x - park.sled.x, this.z - park.sled.z, 1.68)
    for (const m of park.near(this.z)) {
      if (Math.abs(this.x - m.x) > 1.2 || Math.abs(this.z - m.z) > 1.2) continue
      if (m.snowman && this.pose.lift > 2) continue
      this.touch(this.x - m.x, this.z - m.z, m.snowman ? 1.06 : 0.39 + 0.039 * m.size)
    }
    if (this.onRoof && this.s >= roof.fence && this.s <= roof.eave) {
      // Inelastic contact with the snow net keeps longitudinal momentum.
      const side = Math.sign(this.x - roof.x)
      const inside = roof.half + 0.25 - Math.abs(this.x - roof.x)
      if (inside >= 0 && inside < 0.86) this.touch(-side * Math.max(0.01, inside), 0, 0.86)
    }
    if (
      !this.onRoof &&
      this.s >= roof.front - 1 &&
      this.s <= roof.eave + 1 &&
      this.y < roofY(this.x, this.s) - 1.2
    )
      for (const h of beams) this.touch(this.x - h.x, this.z - h.z, 0.98)
    for (const h of buildings) {
      if (h.z === -rail.s && this.y > rail.y) continue
      const x = this.x - h.x,
        z = this.z - h.z
      if (Math.abs(x) > h.rx + 0.6 || Math.abs(z) > h.rz + 0.6) continue
      this.touch(x - clamp(x, -h.rx, h.rx), z - clamp(z, -h.rz, h.rz), 0.55)
    }
  }

  // Find the descending intersection for posing the last quarter-second.
  // Contacts below still use the actual swept movement, never this forecast.
  private estimate() {
    const a = this.pose
    let offset = 0.04
    let last = this.y
    for (; offset <= 4; offset += 0.02) {
      const x = this.x + this.dx * a.speed * offset,
        z = this.z + this.dz * a.speed * offset
      const y = this.y + this.velocityY * offset - 4.905 * offset * offset
      if (y <= floorY(x, z)) break
      if (overRoof(x, -z) && last >= roofY(x, -z) && y <= roofY(x, -z)) break
      last = y
    }
    a.airDuration = a.airTime + offset
  }

  liftOff(kind: FieldSkier['jump'] = 'flat', pop = false) {
    const a = this.pose
    this.jump = kind
    a.linked = a.stomp > 0
    a.stomp = 0
    a.pop = pop
    a.airTime = 0
    a.launchS = this.s
    this.styleAt = -1
    this.freeToSpin = !this.turning && Math.abs(a.lean) < 0.2
    this.turns = 0
    this.spinBrake = 0
    const forward = -this.dz * a.speed
    switch (kind) {
      case 'tow':
        this.velocityY = 8.35
        break
      case 'seesaw':
        this.velocityY = pop ? 8.56 : 6.86
        break
      case 'flat': {
        // On an incline the incoming vertical velocity follows the snow.
        const distance = a.speed * 1.31
        const delta = this.surface(this.x + this.dx * distance, this.z + this.dz * distance) - this.ground
        this.velocityY = 6.43 + 0.69 * clamp(delta / 1.31, -3.4, 2)
        if (this.onRoof && forward > 0) {
          // A hop before the launch window has to set the edges back on
          // the rising eave. Carrying that hop over the lip would send a
          // descending skier sideways into the top of the passing train.
          const t = (roof.eave - 0.21 - this.s) / forward
          if (t > 0.035 && t < 2) {
            const x = clamp(this.x + this.dx * a.speed * t, roof.x - roof.half, roof.x + roof.half)
            const rise = roofY(x, roof.eave - 0.21) - this.ground
            this.velocityY = Math.min(this.velocityY, 4.905 * t + rise / t)
          }
        }
        if (this.y < rail.y && Math.abs(this.s - rail.s) < a.speed * 1.7 + 2.4) {
          // Project a crouched hop through the stone arch, including the
          // lower headroom at its springing points on a diagonal approach.
          for (let t = 0.01; t < 1.72; t += 0.01) {
            if (Math.abs(this.s + forward * t - rail.s) > 2.42) continue
            const headroom = archY(this.x + this.dx * a.speed * t) - this.y - 2.3
            this.velocityY = Math.min(this.velocityY, Math.max(0, headroom / t + 4.905 * t))
          }
        }
        break
      }
      case 'kicker':
        this.velocityY = forward >= 14 ? 4.83 + (pop ? impulse.kicker : 0) : 1.45
        break
      case 'roof':
        this.velocityY = 1.63 + (pop ? impulse.roof : 0)
        break
      case 'wall':
        this.velocityY = 3.14 + this.pumps * 1.63 + (pop ? impulse.wall : 0)
        break
      case 'drop':
        this.velocityY = 0
        break
    }
    this.estimate()
  }
  release() {
    const a = this.pose
    if (this.airborne) {
      if (
        a.airTime <= 0.101 &&
        !a.pop &&
        (this.jump === 'kicker' || this.jump === 'roof' || this.jump === 'wall')
      ) {
        this.velocityY += impulse[this.jump]
        a.pop = true
        this.estimate()
      }
      return
    }
    const lip = this.onRoof ? roof.eave : roof.lip
    const d = lip - this.s
    const approach =
      this.s <= lip && -this.dz > (this.onRoof ? 0 : 0.5) && Math.abs(this.x - roof.x) < roof.half + 0.5
    const wall = pipeStrength(this.s) > 0.75 && Math.sign(this.x - pipe.x) * this.dx > 0.15
    if (
      (approach && d <= -this.dz * a.speed * 0.21) ||
      (wall && Math.abs(pipe.wall - Math.abs(this.x - pipe.x)) <= Math.abs(this.dx) * a.speed * 0.22)
    ) {
      this.releasedAt = this.jumpClock
      return
    }
    this.liftOff()
  }
  style(steer: number, press: boolean) {
    const a = this.pose
    if (!this.airborne) return
    if (Math.abs(steer) < 0.16) this.freeToSpin = true
    const remaining = a.airDuration - a.airTime
    const fresh = this.freeToSpin && Math.abs(steer) > 0.31
    if (
      remaining > 0.62 &&
      ((this.styleAt < 0 && (press || fresh)) ||
        (fresh && !this.turns && !this.spinBrake && remaining > 1.05))
    ) {
      this.styleAt = a.airTime
      this.spinDir = Math.sign(steer)
      this.turns = fresh && remaining > 1.05 ? 1 : 0
    }
    if (
      this.turns === 1 &&
      a.airTime - this.styleAt > 0.56 &&
      a.airDuration - this.styleAt > 1.86 &&
      remaining > 0.93 &&
      steer * this.spinDir > 0.45 &&
      !this.spinBrake
    )
      this.turns = 2
    if (this.turns && steer * this.spinDir < -0.35 && !this.spinBrake) {
      this.spinBrake = a.airTime
      // Finish a turn past its midpoint, unwind a turn just started.
      this.turns = Math.round(Math.abs(a.spin) / tau)
    }
  }

  private fly(dt: number, tuck: boolean, oldX: number, oldS: number) {
    const a = this.pose
    const roofTop = roofY(this.x, this.s)
    const prev = this.y
    a.airTime += dt
    this.y += this.velocityY * dt - 4.905 * dt * dt
    this.velocityY -= 9.81 * dt
    const within = overRoof(this.x, this.s)
    const above = within && prev >= roofY(oldX, oldS) - 0.012
    if (this.onRoof && !within) this.onRoof = false
    if (within && !above && !overRoof(oldX, oldS) && this.y > roofTop - 4.35) {
      // Catch a short diagonal attempt on the fascia. Lose the inward
      // component and slide along it until the skis clear the beam.
      if (oldS < roof.front || oldS > roof.eave) {
        const front = oldS < roof.front
        this.z = front ? -roof.front : -roof.eave
        this.touch(0, front ? 0.01 : -0.01, 0.18)
      } else {
        const side = Math.sign(oldX - roof.x)
        this.x = roof.x + side * roof.half
        this.touch(side * 0.01, 0, 0.18)
      }
    }
    if (Math.abs(this.s - rail.s) < 2.24 && prev < rail.y && this.y > archY(this.x) - 2.22) {
      this.y = archY(this.x) - 2.22
      this.velocityY = Math.min(0, this.velocityY)
    }
    this.ground = above ? roofTop : floorY(this.x, this.z)
    // The elevation under the travelling skis can drop sharply at a lip.
    // Only a downward crossing from the upper side can catch the roof.
    if (this.y <= this.ground) {
      this.onRoof = above
      a.landing = +(a.airTime > dt)
      a.airDuration = a.airTime = a.lift = a.trick = a.spin = a.pitch = 0
      this.y = this.ground
      if (tuck && a.landing && this.jump !== 'drop') a.stomp = 1.6
      return
    }
    a.lift = this.y - this.ground
    a.pitch = Math.atan2(this.velocityY, Math.max(a.speed, 2))
    const remaining = a.airDuration - a.airTime
    const grab = this.styleAt >= 0 || this.jump === 'flat'
    a.trick = grab ? smooth(a.airTime, 0.12, 0.38) * smooth(remaining, 0.25, 0.48) : 0
    if (this.spinBrake) {
      const target = tau * this.turns * this.spinDir
      a.spin = remaining > 0.25 ? mix(a.spin, target, smooth(a.airTime - this.spinBrake, 0, 0.31)) : 0
    } else if (this.turns) {
      const t = a.airTime - this.styleAt,
        span = Math.min(0.84, a.airDuration - this.styleAt - 0.25)
      const rot =
        smooth(t, 0, span) + (this.turns === 2 ? smooth(t, span, a.airDuration - this.styleAt - 0.25) : 0)
      a.spin = remaining > 0.25 ? tau * rot * this.spinDir : 0
    }
  }

  // A rising bank turns a skier back into the valley. Keep the tangent and
  // let the tips lead the turn so there is never a wrap or a camera cut.
  private bank(axis: number) {
    const x = smooth(Math.abs(this.x), edgeX - 22, edgeX) * -Math.sign(this.x)
    const z = smooth(this.z, north - 22, north) - smooth(south - this.z, -22, 0)
    if (!x && !z) return axis
    const d = angleDelta(Math.atan2(x, z), this.heading)
    const outward = smooth(Math.abs(d), 0.81, 1.8)
    return mix(axis, clamp(d * 1.6, -1, 1), Math.max(Math.abs(x), Math.abs(z)) * outward)
  }

  glide(dt: number, axis: number, target: number, tuck: boolean, park: Park) {
    const a = this.pose
    a.landing = Math.max(0, a.landing - 3 * dt)
    a.stomp = Math.max(0, a.stomp - dt)
    this.impact = Math.max(0, this.impact - dt * 3)
    this.recovery = Math.max(0, this.recovery - dt)
    this.ice = iceAt(this.x, this.z)
    const ice = this.ice
    this.jumpClock += dt
    const oldX = this.x,
      oldS = this.s
    if (!this.airborne) {
      const turn = this.bank(axis)
      this.turning = Math.abs(axis) > 0.15
      // Extending at the edge shouldn't throw away the run-in.
      a.tuck = damp(a.tuck, +(tuck || this.jumpClock - this.releasedAt < 0.22), 8, dt)
      a.lean = damp(a.lean, turn, 9, dt)
      const pipeEdge = this.x - pipe.x
      const strength = pipeStrength(this.s)
      const onRamp = strength > 0.05 && Math.abs(pipeEdge) < pipe.wall
      const pull =
        strength *
        smooth(Math.abs(pipeEdge), pipe.flat, pipe.wall) *
        (1 - smooth(Math.abs(pipeEdge), pipe.wall + 1, pipe.wall + 7))
      const slopeTurn = -Math.sign(pipeEdge) * pull * (1 - Math.abs(axis)) * 0.69 * Math.cos(this.heading)
      // Limit turns that eat into the along-pipe component. The screen's
      // left/right axes reverse when returning towards the railway.
      const loading = a.lean * this.dx * -this.dz > 0
      const traverse = onRamp && loading ? smooth(a.speed, 9, 12) : 0
      const edge = mix(1, smooth(Math.abs(this.dz), 0.41, 0.74), traverse)
      const arcing =
        slopeTurn + edge * a.lean * (1.87 - 0.7 * a.tuck + 1.12 * (1 - smooth(a.speed, 4.8, 7.1)))
      this.yaw = arcing
      this.heading += this.yaw * dt
      this.travel += angleDelta(this.heading, this.travel) * (1 - Math.exp(-dt * (22 - 18.3 * ice)))
      a.lateral = 7 * a.lean
      const uphill = Math.max(
        0,
        Math.max(0, Math.abs(this.x) - 77) * Math.sign(this.x) * this.dx,
        Math.max(0, this.z - north + 25) * this.dz,
        Math.max(0, south + 25 - this.z) * -this.dz
      )
      const drive =
        (target + (target > 10 ? 4.55 * ice : 0) + 5 * smooth(a.stomp, 0.48, 1.48)) *
        (1 - 0.71 * smooth(uphill, 1, 22))
      const downhill =
        this.s > 255
          ? clamp(
              (this.ground - this.surface(this.x + this.dx * 0.5, this.z + this.dz * 0.5)) * a.speed * 2,
              -6,
              5
            ) * 0.34
          : 0
      const recover = 1 - 0.39 * smooth(this.recovery, 0.18, 0.6)
      a.speed = damp(
        a.speed,
        this.rest ? 0 : Math.max(0, drive + downhill - 1.06 * Math.abs(axis)) * recover,
        this.rest ? 8 : 3.6 - 1.6 * ice,
        dt
      )
      const outward = Math.sign(this.x - pipe.x) * this.dx
      if (onRamp && outward > 0.2 && Math.abs(axis) > 0.2) this.pumpTime += dt
      if (outward < -0.1 || !onRamp) this.pumpTime = 0
    } else {
      this.yaw = 0
      if (this.jump === 'wall')
        this.heading += angleDelta(this.travel, this.heading) * (1 - Math.exp(-dt * 10))
      a.lean = damp(a.lean, 0, 6, dt)
    }
    this.x += this.dx * a.speed * dt
    this.z += this.dz * a.speed * dt
    a.s += a.speed * dt
    this.obstacles(park)
    if (this.airborne) {
      this.fly(dt, tuck, oldX, oldS)
      return
    }
    const pop = this.jumpClock - this.releasedAt < 0.22
    if (this.onRoof && this.s > roof.eave && -this.dz * a.speed < 8.65) {
      // A slow or grazing approach runs out of energy on the upturned lip.
      this.z = -roof.eave
      this.travel = this.heading = Math.atan2(this.dx || 1, -0.27)
      a.speed *= 0.65
      this.impact = 0.64
    }
    if (this.onRoof && !overRoof(this.x, this.s)) {
      this.onRoof = false
      this.liftOff(oldS <= roof.eave && this.s > roof.eave ? 'roof' : 'drop', pop)
      return
    }
    this.y = this.ground = this.surface(this.x, this.z)
    if (oldS < roof.lip && this.s >= roof.lip && Math.abs(this.x - roof.x) < roof.half && -this.dz > 0.48) {
      this.liftOff('kicker', pop)
    }
    if (
      oldS < chute.lip &&
      this.s >= chute.lip &&
      Math.abs(this.x - chute.x + 1.85) < 1.16 &&
      -this.dz * a.speed > 7
    )
      this.liftOff()
    if (
      pipeStrength(this.s) > 0.72 &&
      Math.abs(oldX - pipe.x) < pipe.wall &&
      Math.abs(this.x - pipe.x) >= pipe.wall &&
      this.dx * Math.sign(this.x - pipe.x) > 0.15 &&
      a.speed > 11
    ) {
      const side = Math.sign(this.x - pipe.x)
      const linked = this.pumpSide === -side && this.jumpClock - this.pumpAt < 6 && this.pumpTime > 0.12
      this.pumps = linked ? Math.min(this.pumps + 1, 2) : 0
      this.pumpSide = side
      this.pumpAt = this.jumpClock
      this.pumpTime = 0
      // The curved lip redirects transverse speed back into the bowl.
      // Preserve motion along the pipe; each successful pump adds height.
      const along = -this.dz * a.speed
      const cross = -side * (2.2 + 0.32 * this.pumps)
      this.travel = Math.atan2(cross, along)
      a.speed = Math.hypot(cross, along)
      this.liftOff('wall', pop)
    }
  }
}

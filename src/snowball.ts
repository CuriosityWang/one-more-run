import type { FieldSkier } from './fieldSkier.ts'

export interface Pelt {
  owner: 1 | -1
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  at: number
  burstAt: number
  hit: boolean
}

// The skier's velocity is already included in the predicted landing point.
// After release the projectile keeps its course, so a turn can dodge it.
export function launchPelt(
  from: FieldSkier,
  flight: number,
  aimX: number,
  aimY: number,
  goalZ: number,
  targeted: boolean
): Pelt {
  return {
    owner: from.side,
    x: from.x,
    y: from.y + 1.45,
    z: from.z,
    vx: targeted ? (aimX - from.x) / flight : Math.sin(from.heading) * 24,
    vy: targeted ? (aimY - from.y - 0.15) / flight + 6.75 * flight : 3.7,
    vz: targeted ? (goalZ - from.z) / flight : -from.pose.speed - 24,
    at: from.thrownAt,
    burstAt: -100,
    hit: false
  }
}

export function movePelt(p: Pelt, target: FieldSkier, dt: number, t: number) {
  if (t - p.at > 2) {
    p.hit = true
    p.burstAt = t
    return 'expired'
  }
  p.x += p.vx * dt
  p.y += p.vy * dt
  p.z += p.vz * dt
  p.vy -= 13.5 * dt
  if (Math.hypot(p.x - target.x, p.z - target.z) < 1.18 && p.y >= target.y && p.y <= target.y + 2.3) {
    p.hit = true
    p.burstAt = t
    return 'hit'
  }
  return 'flying'
}

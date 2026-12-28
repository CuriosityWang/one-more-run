import { mix, smooth } from './course.ts'
import type { FieldSkier } from './fieldSkier.ts'
import {
  angleDelta,
  cableX,
  distance,
  floorY,
  liftSpan,
  lookout,
  sheaves,
  station,
  summit,
  waitingArea
} from './snowPark.ts'

export const rideTime = 7.85
export const hanger = 3.65
const spans = [station.z, ...sheaves, summit.z].map((z, i) => ({
  z,
  y:
    (i === 0 || i === sheaves.length + 1 ? floorY(cableX(z), z) : [16, 24, 31, 40, 44, 46, 48, 30][i - 1]) +
    hanger
}))

// Render the cable, all empty carriers and the occupied seat on one curve.
export function cableY(z: number) {
  let i = 1
  while (i < spans.length - 1 && z > spans[i].z) i++
  const a = spans[i - 1],
    b = spans[i],
    u = (z - a.z) / (b.z - a.z)
  return mix(a.y, b.y, u) - 0.072 * (b.z - a.z) * u * (1 - u)
}

type Stop = 'view' | 'station'
const place = (p: FieldSkier) => ({ x: p.x, z: p.z, heading: p.heading })

export class Chairlift {
  private wait = 0
  private zone?: Stop
  private enteredLoose = false
  private origins: ReturnType<typeof place>[] = []
  private order = 1
  private started = -100
  riding = false
  phase = 0
  travel = 0
  private nextMast = 0
  private skipHeld = false
  get z() {
    return station.z + this.travel * liftSpan
  }
  get atStop() {
    return this.wait > 0.8 ? this.zone : undefined
  }

  // A charged release still jumps. If it lands inside the stop, only
  // then can a new hands-off dwell start. Steering always cancels it.
  dwell(me: FieldSkier, dt: number, free: boolean, loose: boolean, axis: number) {
    const stop = waitingArea(me) ? 'station' : distance(me, lookout) < 7.5 ? 'view' : undefined
    if (stop !== this.zone || me.pose.landing === 1) {
      this.zone = stop
      this.enteredLoose = loose
      this.wait = 0
    }
    if (!loose) this.enteredLoose = false
    const waiting =
      stop && free && this.enteredLoose && !me.airborne && Math.abs(axis) < 0.1 && me.pose.speed <= 9
    this.wait = waiting ? this.wait + dt : 0
    me.rest = !!this.atStop
  }

  canBoard(me: FieldSkier, pal: FieldSkier) {
    return this.atStop === 'station' && !pal.airborne && distance(me, pal) < 6.4
  }

  board(t: number, me: FieldSkier, pal: FieldSkier) {
    this.origins = [place(me), place(pal)]
    this.order = me.x >= pal.x ? 1 : -1
    this.riding = true
    this.started = t
    this.phase = this.travel = this.nextMast = 0
    this.wait = 0
    this.zone = undefined
    for (const skier of [me, pal]) {
      skier.rest = false
      skier.pose.speed = skier.pose.lean = skier.pose.stomp = skier.pose.tuck = skier.pose.landing = 0
      skier.yaw = skier.waving = skier.guard = skier.ice = skier.impact = 0
    }
  }

  ride(t: number, skip: boolean, me: FieldSkier, pal: FieldSkier) {
    this.phase = skip ? rideTime : Math.min(t - this.started, rideTime)
    if (skip) this.skipHeld = true
    const aboard = smooth(this.phase, 0, 0.76)
    // Stand up and slide clear of the seat *in front* of its backrest.
    // Two outward arcs then point both pairs of skis back down the hill.
    const remaining = rideTime - this.phase
    const stand = 1 - smooth(remaining, 1.02, 1.35)
    const turn = Math.PI * (1 - smooth(remaining, 0.32, 1.02))
    const downhill = 1 - smooth(remaining, 0, 0.32)
    this.travel = smooth(this.phase, 0.66, rideTime - 1.35)
    const z = this.z
    const x = cableX(z)
    const y = cableY(z) - hanger
    const seat = aboard * (1 - stand)
    const facing = Math.PI + 0.038
    for (const skier of [me, pal]) {
      const start = this.origins[skier.side === 1 ? 0 : 1]
      const { pose } = skier
      skier.seated = seat
      skier.seatSide = this.order * skier.side
      skier.x = mix(start.x, x + skier.seatSide * (0.64 + 1.24 * (1 - Math.cos(turn))), aboard)
      skier.z = mix(start.z, z + 1.8 * stand + 1.24 * Math.sin(turn) - 3.8 * downhill, aboard)
      skier.ground = floorY(skier.x, skier.z)
      skier.y = mix(skier.ground, y, seat)
      // Angle the final push clear of the first mast. Leaving the seat
      // parallel to the cable sent the right skier into its support.
      const runout = skier.seatSide > 0 ? -0.027 : 0.006
      skier.heading = skier.travel =
        start.heading +
        angleDelta(facing, start.heading) * aboard -
        skier.seatSide * turn +
        downhill * (runout - 0.038)
      pose.speed = stand * 6 + downhill * 3
      pose.lift = 0
    }
    this.riding = this.phase < rideTime
    if (this.riding && z >= sheaves[this.nextMast]) {
      this.nextMast++
      return true
    }
    return false
  }

  consume(tuck: boolean, released: boolean) {
    if (!this.skipHeld) return false
    if (released || !tuck) this.skipHeld = false
    return true
  }
}

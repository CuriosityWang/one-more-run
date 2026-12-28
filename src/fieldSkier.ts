import { SnowPrank } from './friendship.ts'
import type { Skier } from './race.ts'

export type RiderSide = 1 | -1

// Lightweight pose interface consumed by src/skier.ts for snowfield animations.
export class FieldSkier {
  readonly side: RiderSide
  readonly pose: Skier
  readonly gesture = new SnowPrank()
  s = 0
  offset = 0
  x = 0
  y = 0
  z = 0
  ground = 0
  heading = 0
  vy = 0
  vx = 0
  ice = 0
  onRoof = false
  boost = 0
  powder = 0
  recovery = 0
  buriedAt = -10
  waving = 0
  point = 0
  guard = 0
  guardSide = 0
  tap = 0
  pushing = 0
  reaching = 0
  lending = false
  pat = 0
  sleigh = 0
  polePush = 0
  braceSled = 0
  seated = 0
  seatSide = 0
  impact = 0
  rest = false
  finished = false

  constructor(side: RiderSide, pose: Skier, offset: number) {
    this.side = side
    this.pose = pose
    this.offset = offset
  }

  get airborne() {
    return this.pose.airDuration > 0
  }
}

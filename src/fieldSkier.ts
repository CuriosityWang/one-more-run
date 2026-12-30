import type { Skier } from './race.ts'
import type { StarlightCliff } from './starlightCourse.ts'

export type RiderSide = 1 | -1
export type FieldState = 'ski' | 'snowball' | 'snowman' | 'rescue'

export class FieldSkier {
  readonly side: RiderSide
  readonly pose: Skier
  s = 0
  offset: number
  x = 0
  y = 0
  z = 0
  ground = 0
  heading = 0
  vy = 0
  vx = 0
  ice = 0
  upper = -1
  flyingTo = -1
  slung = false
  overIce = false
  cliff?: StarlightCliff
  cliffAt = -100
  steeredS = -100
  releaseAt = -100
  hitAt = -100
  flightGravity = 0
  landedAt = -100
  stompAt = -100
  stompPower = 0
  stompS = 0
  stompX = 0
  spins = 0
  spinAt = -100
  spinSide = 0
  turnAt = -100
  slingUntil = -1
  boost = 0
  impulse = 0
  impulseUntil = -1
  powder = 0
  recovery = 0
  buriedAt = -10
  point = 0
  tap = 0
  pushing = 0
  reaching = 0
  lending = false
  rest = false
  towing = false
  state: FieldState = 'ski'
  stateAt = -100
  charge = 0
  lastAxis = 0
  shakes = 0
  lastBump = -100
  lastPush = -100
  thrownAt = -100
  rescueS = 0
  rescueX = 0
  freeAt = -100
  ended = 0

  constructor(side: RiderSide, pose: Skier, offset: number) {
    this.side = side
    this.pose = pose
    this.offset = offset
  }

  get airborne() {
    return this.pose.airDuration > 0
  }

  get skiing() {
    return this.state === 'ski' && !this.airborne && this.upper === -1
  }

  get wrapped() {
    return this.state === 'snowball' || this.state === 'snowman'
  }

  kick(amount: number, until: number) {
    this.impulse = amount
    this.impulseUntil = until
  }
}

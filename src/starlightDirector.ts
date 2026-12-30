import { smooth } from './course.ts'
import { aurora, canyonRoof, lake } from './starlightCourse.ts'

// One clock for what the two skiers see. Landmarks remember where the
// interaction happened, so their responses keep moving after the turn.
export class StarlightDirector {
  wonder = 0
  burstAt = -100
  burstS = 0
  burstX = 0
  slingAt = -100
  slingS = 0
  deerS = -100
  owlS = -100
  trainS = -200
  trainLitAt = -100
  tollAt = -100
  cliffFiveAt = -100
  cliffFiveId = 0
  gateAt = -100
  roofAt = -100
  herdAt = -100
  relayAt = -100
  lastRing = -1
  lastSide = 0
  lights = 0
  ringAt = -100
  auroraAt = -100
  finaleAt = -100
  gloveSide = 1
  snowHitAt = -100
  snowHits = 0
  savedAt = -100
  pushAt = -100
  mishapAt = -100
  ropeAt = -100
  ropeSide = 1
  caught = 1
  iceAt = -100
  starAt = -100
  throws = 0
  pushes = 0
  tumbles = 0
  rescues = 0
  saves = 0
  bumps = 0
  highestPair = 0

  add(amount: number) {
    this.wonder = Math.min(1, this.wonder + amount)
  }

  soar(t: number, s: number) {
    this.slingAt = t
    this.slingS = s
    this.throws++
    this.add(0.105)
    if (s >= aurora.start && s <= aurora.end) this.owlS = s
  }

  burst(t: number, s: number, x: number) {
    this.burstAt = t
    this.burstS = s
    this.burstX = x
    this.add(0.115)
    if (s >= lake.start && s <= lake.end - 28) this.deerS = s
  }

  train(s: number) {
    if (s < canyonRoof.start - 68 || s > canyonRoof.end - 3 || this.trainS >= 0) return
    this.trainS = s
    this.add(0.09)
  }

  get enthusiasm() {
    return smooth(this.wonder, 0.25, 0.95)
  }

  get playCount() {
    return this.snowHits + this.pushes
  }

  get lanterns() {
    return Math.round(14 + 46 * this.wonder)
  }
}

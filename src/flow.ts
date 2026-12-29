import { clamp } from './course.ts'

const charge = {
  carve: 0.65,
  pop: 0.55,
  trick: 0.45,
  stomp: 0.7,
  linked: 0.5,
  near: 0.8,
  relay_blue: 0.75,
  relay_flight: 3,
  forest: 3,
  brush: -0.9
}
export type Tier = 0 | 1 | 2 | 3

/** Technique has a short memory. Exiting a tier takes more than a single bad frame. */
export class FlowState {
  level = 0
  tier: Tier = 0
  private idle = 0
  private blocked = false

  private change(amount: number) {
    this.level = clamp(this.level + amount, 0, 3)
    while (this.level >= this.tier + 1) this.tier++
    while (this.level < this.tier - 0.15) this.tier--
    if (amount > 0) this.idle = 0
  }

  hit(move: keyof typeof charge) {
    this.change(charge[move])
  }

  tick(dt: number, ice: number, powder: number, edgeLoss: number, blocked: number) {
    if (blocked > 0.5 && !this.blocked) this.change(-0.9)
    this.blocked = blocked > 0.5
    this.idle += dt
    if (powder > 0.5 || edgeLoss > 1.2) this.change(-0.65 * dt)
    else if (ice > 0.55) this.change(0.22 * dt)
    else if (this.idle > 2.8) this.change(-0.22 * Math.min(dt, this.idle - 2.8))
  }
}

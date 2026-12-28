import { distance, lakeDistance, lookout, pineLine } from './snowPark.ts'
import type { FieldSkier } from './fieldSkier.ts'

// The field notebook belongs to one visit. Only a traversed shore or a
// completed landing counts; pass a landmark or pause halfway and go back
// without teaching a route. The chair is a convenient point to swap roles.
export class FieldHabits {
  private ice = 0
  private pine = 0
  private fromTop = false
  private line = 0
  private wall = 0
  private roof = 0
  waited = false
  held = false
  route = 0
  flight: 'roof' | 'wall' | undefined
  watch(a: FieldSkier, b: FieldSkier, dt: number) {
    if (a.s < 75) {
      this.ice = this.pine = 0
      this.fromTop = true
    }
    if (this.fromTop && a.s > 105 && a.s < 202 && !a.airborne && -a.dz > 0.22) {
      if (lakeDistance(a.x, a.z) < 1) this.ice += dt
      else if (Math.abs(a.x - pineLine(a.s)) < 6.4) this.pine += dt
    }
    if (this.fromTop && a.s > 220) {
      if (Math.max(this.ice, this.pine) > 0.7) this.line += Math.sign(this.pine - this.ice)
      this.fromTop = false
    }
    if (a.rest && b.rest && distance(a, lookout) < 8 && distance(a, b) < 4.8) this.waited = true
    if (a.pose.landing === 1) {
      if (a.jump === 'wall') this.wall++
      if (a.jump === 'roof') this.roof++
    }
  }
  nextLap() {
    this.route = Math.sign(this.line)
    this.flight = this.roof === this.wall ? undefined : this.roof > this.wall ? 'roof' : 'wall'
  }
}

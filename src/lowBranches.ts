import { across, ahead, type FieldSkier } from './fieldSkier.ts'
import { distance, type Park } from './snowPark.ts'
import type { MeadowAction } from './meadowPlay.ts'
import type { Run } from './race.ts'

export const shakeTime = 0.235
export const driftHeight = (age: number) => 2.95 - 9.1 * Math.max(0, age - shakeTime) ** 2

// The needled tip projects a little upstream. Passing that tip shakes
// the branch. Gravity and the skier's later position decide who gets wet.
export class LowBranches {
  private last = -10

  tick(run: Run, park: Park, me: FieldSkier, pal: FieldSkier, busy: boolean, sound: MeadowAction) {
    const t = run.time
    for (const branch of park.branches) {
      const { tree } = branch
      const age = t - tree.hit
      const d = distance(me, branch)
      if (tree.bare && age > 1) {
        if (age > 13 && d > 143 && distance(pal, branch) > 24) tree.bare = false
        continue
      }
      if (age > 1) {
        if (busy || t - this.last < 3 || d > 32) continue
        const shakes = (skier: FieldSkier) =>
          !skier.airborne &&
          !skier.rest &&
          ahead(skier, branch) > 0 &&
          ahead(skier, branch) < 4.68 &&
          Math.abs(across(skier, branch)) < (Math.abs(skier.tap) > 0.45 ? 2.45 : 1.07)
        if (shakes(me) || shakes(pal)) {
          tree.hit = this.last = t
          branch.contact = false
          sound('twig', run, Math.sign(across(me, tree)) * 0.52)
        }
        continue
      }
      if (age >= shakeTime) tree.bare = true
      if (branch.contact) continue
      const h = driftHeight(age)
      if (h > 2.06) continue
      const lands = (skier: FieldSkier) =>
        distance(skier, branch) < 1.35 && skier.pose.lift < 0.78 && !skier.onRoof
      if (h > 0 && (lands(me) || lands(pal))) {
        const receiver = lands(me) && (!lands(pal) || d < distance(pal, branch)) ? me : pal
        receiver.buriedAt = t
        branch.contact = true
        sound('branch_hit', run, receiver === me ? 0 : 0.55 * Math.sign(across(me, pal)))
      } else if (h <= 0) {
        branch.contact = true
        sound('branch_land', run, 0.48 * Math.sign(across(me, tree)))
      }
    }
  }
}

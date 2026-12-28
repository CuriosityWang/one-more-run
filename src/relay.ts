import { clamp, cliffs, smooth } from './course.ts'
import { Wake } from './wake.ts'
import type { Run } from './race.ts'

const lip = cliffs[1][1].s

// From the chalet bridge to the railway, each skier can take the other's
// slipstream once. Either can go first, even on opposite sides of the fork.
export class Relay {
  private blueWake?: Wake
  private lastS = 0
  private lastX = 0
  private charge = 0
  private blueAt = -10
  private orangeAt = -10
  flight = false
  hint = ''

  get blue() {
    return this.blueAt >= 0
  }
  get orange() {
    return this.orangeAt >= 0
  }
  get linked() {
    return this.blue && this.orange
  }

  pulse(t: number, blue: boolean) {
    const age = t - (blue ? this.blueAt : this.orangeAt)
    return smooth(age, 0, 0.13) * (1 - smooth(age, 0.42, 0.83))
  }

  tick(run: Run, dt: number, emit: (event: 'relay_blue' | 'relay_orange' | 'relay_flight') => void) {
    const { blue, orange, gap, time } = run
    const s = blue.s
    if (s < 470 || run.retries || Math.min(s, orange.s) >= lip) return
    if (s < lip - 18 && !this.linked) {
      // Run already records orange. Keep blue's real line as well, including
      // turns the leader has since exited. A side-by-side pass isn't a draft.
      if (!this.blueWake) this.blueWake = new Wake(run.stage.length, blue.x)
      else this.blueWake.record(this.lastS, this.lastX, s, blue.x)
      this.lastS = s
      this.lastX = blue.x
      const behind = gap > 0
      const rear = behind ? blue : orange
      const wake = behind ? run.wake : this.blueWake
      const inWind =
        s >= 495 &&
        !blue.airDuration &&
        !orange.airDuration &&
        Math.abs(gap) >= 1 &&
        Math.abs(gap) < 9 &&
        Math.abs(rear.x - wake.at(rear.s)) < 2.8 &&
        (behind ? !this.blue && blue.tuck > 0.55 : !this.orange)
      const sign = behind ? 1 : -1
      this.charge = inWind
        ? sign * (Math.max(0, sign * this.charge) + dt)
        : this.charge - clamp(this.charge, -dt * 2, dt * 2)
      if (Math.abs(this.charge) >= 0.24) {
        if (behind) this.blueAt = time
        else this.orangeAt = time
        this.charge = 0
        emit(behind ? 'relay_blue' : 'relay_orange')
      }
    }

    // Give the first prompt room to be read over the bridge landing. Keep
    // the crest clear so a deliberate release can extend the flight.
    this.hint = ''
    if (s >= 487 && s < 538) this.hint = '贴着雪痕俯身　轮流领滑'
    else if (this.linked && s >= 714 && s < lip - 8)
      this.hint = Math.abs(gap) < 7 ? '一起飞！台沿松开俯身' : '靠近小满，一起飞！'
    else if (!this.linked && s < 708) {
      if (time - this.blueAt < 2.2) this.hint = '换你领滑，带上小满！'
      if (time - this.orangeAt < 2.2) this.hint = '跟紧他，再反超！'
    }

    // The tail rider gains extra speed to pass. Both then carry their
    // approach speed along the existing ballistic arc over the viaduct.
    if (this.linked && !this.flight && s >= lip - 20 && Math.max(s, orange.s) < lip && Math.abs(gap) < 7) {
      this.flight = true
      emit('relay_flight')
    }
    const b = this.pulse(time, true),
      o = this.pulse(time, false)
    const wind = this.flight ? 3.45 * smooth(s, lip - 20, lip - 2) : 0
    if (!blue.airDuration && s < lip) blue.boost(wind + 2.1 * b + 1.6 * o)
    if (!orange.airDuration && orange.s < lip) orange.boost(wind + 2.1 * o + 1.6 * b)
  }
}

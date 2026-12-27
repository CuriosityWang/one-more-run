import { cliffs, jumps, smooth } from './course.ts'
import type { Run } from './race.ts'

type Result = 'hit' | 'dodge' | 'counter' | 'far'

class Signal {
  side = 0
  look = 0
  lift = 0
  flick = 0
  private previous = -1

  pose(t: number, delay: number, weight: number) {
    // Both look up before the second pole answers the first.
    this.look = weight * smooth(t, 0, 0.15) * (1 - smooth(t, 1.01, 1.28))
    const u = t - delay
    this.lift = weight * smooth(u, 0.07, 0.32) * (1 - smooth(u, 0.59, 0.86))
    this.flick = weight * smooth(u, 0.28, 0.44) * (1 - smooth(u, 0.45, 0.64))
    const swish = this.previous < 0.23 && u >= 0.23 && this.lift > 0.5
    this.previous = u
    return swish
  }
}

// A private starting signal. At the creek they do it in mid-air, with Chuan
// getting in first on the return trip. Never move either skier to stage it.
export class PoleSalute {
  readonly blue = new Signal()
  readonly orange = new Signal()
  private started = -1
  private chuanFirst = false

  tick(run: Run, emit: (event: 'salute_blue' | 'salute_orange') => void) {
    if (run.retries || run.chase) return
    const { blue, orange, gap, time, index } = run
    const dx = orange.x - blue.x
    const opening = index === 0 && time < 1.4
    if (opening) {
      this.blue.side = 1
      this.orange.side = -1
    } else if (this.started < 0) {
      if (Math.abs(gap) > 3.6 || Math.abs(dx) < 0.95 || Math.abs(dx) > 4.25 || run.prank.active) return
      if (index === 0 || run.last) {
        if (!blue.airDuration || !orange.airDuration || blue.launchS !== orange.launchS) return
        if (!cliffs[index].some((c) => c.kind === 'creek' && blue.launchS === c.s)) return
        if (Math.max(blue.airTime, orange.airTime) > 0.19) return
        this.chuanFirst = run.last
      } else {
        // After the paired jumps, or back together after the night descent.
        const from = index === 1 ? 735 : 548
        if (blue.s < from || blue.s > from + 10 || blue.airDuration || orange.airDuration) return
        this.chuanFirst = gap >= 0
      }
      this.started = time
      this.blue.side = Math.sign(dx)
      this.orange.side = -this.blue.side
    }
    const t = opening ? time * 1.18 : (time - this.started) * (index === 2 ? 0.86 : 1)
    const weight =
      (1 - smooth(Math.abs(gap), 3.8, 5.6)) *
      (1 - smooth(Math.abs(dx), 4.4, 6)) *
      smooth(dx * this.blue.side, 0, 0.86)
    const free = 1 - smooth(blue.trick, 0, 0.4)
    if (this.blue.pose(t, this.chuanFirst ? 0 : 0.4, weight * free)) emit('salute_blue')
    if (this.orange.pose(t, this.chuanFirst ? 0.4 : 0, weight)) emit('salute_orange')
  }
}

// All side signs here point in course space (+x right). Lock the side when
// Xiaoman looks over, so the player can read and evade the cut.
export class SnowPrank {
  private started = -1
  private behind = false
  private targeted = false
  private complete = false
  side = 1
  fanSide = 1
  reach = 4.2
  result?: Result
  sprayedAt = -10
  since = -10 // Simulation seconds relative to the first spray.
  shot = 0
  look = 0
  dip = 0
  cut = 0
  fan = 0
  flinch = 0
  laugh = 0
  surprise = 0
  push = 0

  get active() {
    return this.started >= 0 && !this.complete
  }

  private ready(run: Run, close: boolean) {
    const { blue: me, orange: pal } = run
    if (me.airDuration || pal.airDuration) return false
    const s = pal.s
    switch (run.index) {
      case 0: {
        const [first, second] = jumps(0)
        // Wait for both skiers to land. Leave the next takeoff unobstructed.
        return me.s > first.s && s >= 142 && s < second.s - 60 && (close || s >= 152)
      }
      case 1:
        return s >= 136 && s <= 168 && (close || s >= 164)
      case 2:
        return s >= 465 && s <= 499 && ((close && run.gap >= 0) || s >= 495)
      case 4:
        return run.winter === 11 && me.s >= 550 && s < 583 && (close || s >= 572)
    }
    return false
  }

  tick(run: Run, emit: (event: 'snow_edge' | 'spray' | 'chuckle') => void) {
    if (run.retries || this.complete) return
    const { blue: me, orange: pal, gap } = run
    const dx = me.x - pal.x
    if (this.started < 0) {
      const close = Math.abs(gap) <= 5 && Math.abs(dx) <= 5
      if (!this.ready(run, close)) return
      this.started = run.time
      this.targeted = close
      if (run.index === 1) this.reach = 2.7
      this.side = this.fanSide = dx < 0 ? -1 : 1
    }
    const delay = run.index === 0 ? 1 : run.index === 1 ? 0.46 : run.index === 2 ? 0.6 : 0.53
    const age = run.time - this.started
    const previous = this.since
    const t = age - delay
    this.since = t
    if (t < 0) this.behind ||= gap > 0
    else if (!this.result) {
      this.sprayedAt = run.time
      if (!this.targeted || Math.abs(gap) > 5 || me.airDuration || pal.airDuration) this.result = 'far'
      else if (
        run.index === 1 &&
        this.behind &&
        gap < 0 &&
        Math.abs(dx) <= 3 &&
        Math.sign(dx) * me.lean < -0.1
      ) {
        this.result = 'counter'
        this.fanSide = dx < 0 ? 1 : -1
      } else {
        // On Birch Slope Xiaoman shadows Chuan right up to the cut. Once
        // the spray leaves his ski it can't keep tracking an outward turn.
        const across = dx * this.side
        const escape = run.index === 0
          ? Math.min(0.18 * me.lateral * this.side, run.steeringLimit - me.x * this.side)
          : 0
        this.result = across > 0 && across + Math.max(0, escape) < this.reach ? 'hit' : 'dodge'
      }
      emit('spray')
    }

    const connected = this.result === 'hit' || this.result === 'counter'
    if (run.index < 2) {
      // At eleven he gives himself away for a full second. At twenty-four
      // he feints faster, but both reactions need time to read at race speed.
      this.shot = this.targeted ? smooth(age, 0, 0.4) * (1 - smooth(t, 1.25, 1.79)) : 0
      this.look = smooth(age, 0, 0.18) * (1 - smooth(t, -0.26, 0.19))
      this.dip = smooth(t, run.index === 0 ? -0.4 : -0.28, 0) * (1 - smooth(t, 0.22, 0.55))
      const edgeAt = -0.2
      if (this.targeted && previous < edgeAt && t >= edgeAt) emit('snow_edge')
      this.cut = smooth(t, edgeAt, 0.04) * (1 - smooth(t, 0.32, 0.61))
      this.fan = smooth(t, 0, 0.07) * (1 - smooth(t, 0.38, 0.5))
      if (connected) {
        this.flinch = smooth(t, 0.34, 0.51) * (1 - smooth(t, 0.94, 1.14))
        this.laugh = smooth(t, 0.94, 1.08) * (1 - smooth(t, 1.52, 1.8))
        if (previous < 1 && t >= 1) emit('chuckle')
        if (this.result === 'hit') this.push = smooth(t, 1.22, 1.36) * (1 - smooth(t, 1.6, 1.8))
      } else if (this.result === 'dodge') {
        this.surprise = smooth(t, 0.4, 0.7) * (1 - smooth(t, 1.25, 1.63))
      }
      this.complete = t >= 1.8
      return
    }

    // The lamp and the final creek retain their shorter, familiar gesture.
    this.look = smooth(age, 0, 0.15) * (1 - smooth(t, 0, 0.37))
    this.dip = smooth(age, 0.14, delay - 0.06) * (1 - smooth(t, 0.03, 0.31))
    this.cut = smooth(t, -0.09, 0.035) * (1 - smooth(t, 0.11, 0.39))
    this.fan = smooth(t, 0, 0.04) * (1 - smooth(t, 0.15, 0.31))
    if (connected) this.flinch = smooth(t, 0.04, 0.17) * (1 - smooth(t, 0.22, 0.5))
    if (t >= 0.5) {
      this.complete = true
      if (this.result !== 'far') emit('chuckle')
    }
  }
}

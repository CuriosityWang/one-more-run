import {
  bendSurface,
  cliffs,
  deepSnow,
  island,
  jumps,
  nightJump,
  nightWater,
  smooth,
  sunsetLine
} from './course.ts'
import type { Run } from './race.ts'

type Result = 'hit' | 'dodge' | 'counter' | 'far'
type SnowSound = (event: 'snow_edge' | 'spray' | 'chuckle') => void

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
  private lastEcho = 0
  private lookedAt = -10
  watch = 0

  tick(run: Run, emit: (event: 'salute_blue' | 'salute_orange') => void) {
    if (run.retries || run.chase) return
    const { blue, orange, gap, time, index } = run
    const dx = orange.x - blue.x
    if (run.mirror) {
      // The recorded skier occupies the orange physics slot. Restore the
      // gesture once on its leading sample, even across several tape frames.
      if (run.echo !== this.lastEcho) {
        if (run.echo === 2) this.lookedAt = time
        if (run.echo === 3) this.started = time
        if (run.echo) this.orange.side = dx < 0 ? 1 : -1
        this.lastEcho = run.echo
      }
      const age = time - this.lookedAt
      this.watch = smooth(age, 0, 0.17) * (1 - smooth(age, 0.76, 1.1))
      if (this.started >= 0 && this.orange.pose(time - this.started, 0, 1)) emit('salute_orange')
      return
    }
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
  // Keep the childhood incident distinct from each new volley on the same run.
  storyResult?: Result
  storyAt = -10
  private volley?: 'throw' | 'return'
  private aim = 0
  private replyDue = false
  private throws = 0
  private nextThrow = 0
  private turns = 0
  private turnUntil = 0
  surface: 'snow' | 'powder' | 'ice' | 'water' = 'snow'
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
    return this.manual || (this.started >= 0 && !this.complete)
  }

  get manual() {
    return !!this.volley
  }

  get throwing() {
    return this.volley === 'throw'
  }

  // A blade needs snow under it, a clear line across the piste and room to
  // finish the cut. Leave the original ambush and the stumble to play out.
  private room(run: Run, seconds: number) {
    const { blue, orange, index } = run
    if (
      blue.airDuration ||
      blue.elevated ||
      orange.airDuration ||
      Math.abs(run.gap) > 5.2 ||
      Math.abs(blue.x - orange.x) > 3.8
    )
      return false
    if (index === 1 && island(blue.s) && blue.x * orange.x < 0) return false
    if (run.salute.blue.look || run.salute.orange.look || run.cutin || run.stumble) return false
    if (!this.complete && (index < 2 || (index === 2 && blue.s >= nightJump.s))) return false
    const lead = Math.max(blue.s, orange.s)
    const until = lead + Math.max(blue.speed, orange.speed) * seconds
    if (blue.s < 40 || until >= run.stage.length) return false
    if (index === 1 && ((lead < 295 && until > 295) || (lead < 745 && until > 735))) return false
    if (run.last) {
      const firstPortrait = 0.25 * run.stage.length
      if (blue.s < firstPortrait && until >= firstPortrait) return false
      // Let the final childhood prank lead straight into the creek salute.
      if (blue.s < cliffs[4][1].s && until >= 0.73 * run.stage.length) return false
    }
    return !jumps(index).some((lip) => lip.s >= Math.min(blue.s, orange.s) && lip.s <= until)
  }

  // Keep active snow spray rare (at most once per stage, only on one brief open stretch)
  // so the player stays focused on pure skiing rhythm.
  private playfulStretch(run: Run) {
    const s = run.blue.s
    if (run.index === 0) return s >= 305 && s < 405
    if (run.index === 1) return s >= 190 && s < 268
    if (run.index === 2) return (s >= 130 && s < 192) || (s >= 518 && s < 556)
    if (run.last) return s >= 280 && s < 350
    return false
  }

  available(run: Run) {
    return (
      !run.mirror &&
      !run.chase &&
      !run.retries &&
      !run.done &&
      !this.active &&
      this.throws < 1 &&
      run.time >= this.nextThrow &&
      this.playfulStretch(run) &&
      this.room(run, 1.18)
    )
  }

  hint(run: Run) {
    if (this.throwing) {
      if (this.since < 0.12) return ''
      if (this.surface === 'water') return '溅了他一身水！'
      return run.remember && run.memories.prankCount === 1 ? '小满记住了！' : '正中帽子！'
    }
    if (this.manual) {
      if (this.since < 0) return '他要还手，横移躲开！'
      return this.result === 'dodge' ? '躲开了！' : '被他逮到了！'
    }
    return run.index === 0 && this.available(run) && !run.memories.prankCount ? '贴近了，试试扬雪' : ''
  }

  // A quick left-right-left or its mirror is the same invitation as Q.
  // Count actual changes of edge, not repeated key or pointer events.
  private wiggle(run: Run) {
    if (run.time > this.turnUntil) this.turns = 0
    const edge = run.blue.lateral
    if (Math.abs(edge) < 5.6 || edge * this.turns > 0) return false
    this.turns = Math.sign(edge) * (Math.abs(this.turns) + 1)
    this.turnUntil = run.time + 0.35
    return Math.abs(this.turns) === 3
  }

  private underBlade(run: Run) {
    const { s, x } = this.throwing ? run.blue : run.orange
    if (run.index === 2 && nightWater(s, x) > 0.2) return 'water'
    if (run.index === 0) {
      const { powder, ice } = bendSurface(s, x)
      if (powder > 0.35) return 'powder'
      if (ice > 0.35) return 'ice'
    }
    if (run.index === 1) {
      if (deepSnow(s, x) > 0.35) return 'powder'
      if (sunsetLine(s, x) > 0.35) return 'ice'
    }
    return 'snow'
  }

  private playVolley(run: Run, emit: SnowSound) {
    const { blue, orange, memories } = run
    const previous = this.since
    const t = (this.since = run.time - this.sprayedAt)
    if (previous < -0.16 && t >= -0.16) emit('snow_edge')
    if (t >= 0 && !this.result) {
      this.surface = this.underBlade(run)
      if (this.throwing) {
        this.fanSide = orange.x < blue.x ? -1 : 1
        this.result = 'counter'
        if (run.index === 0 && !memories.skipHabits && blue.x !== orange.x) memories.prankSide = -this.fanSide
        this.throws++
        memories.prankCount++
        this.replyDue = true
      } else {
        // Xiaoman commits to the lane he saw, not the player's new position.
        const escaped = Math.abs(blue.x - this.aim) > 1.8 || (blue.x - orange.x) * this.side < -0.45
        this.result = escaped || Math.abs(run.gap) > 6 ? 'dodge' : 'hit'
      }
      emit('spray')
    }
    const missed = this.result === 'dodge'
    this.look = this.throwing ? 0 : smooth(t, -0.84, -0.51) * (1 - smooth(t, -0.27, 0.14))
    this.dip = smooth(t, this.throwing ? -0.17 : -0.38, 0) * (1 - smooth(t, 0.14, 0.34))
    this.cut = smooth(t, -0.16, 0.06) * (1 - smooth(t, 0.21, 0.42))
    this.fan = smooth(t, 0, 0.05) * (1 - smooth(t, 0.28, 0.45))
    this.shot = 0.57 * smooth(t, -0.17, 0.29) * (1 - smooth(t, 0.62, 1.09))
    this.flinch = missed ? 0 : smooth(t, 0.24, 0.4) * (1 - smooth(t, 0.59, 0.84))
    this.surprise = missed ? smooth(t, 0.24, 0.5) * (1 - smooth(t, 0.75, 1)) : 0
    this.laugh = missed ? 0 : smooth(t, 0.52, 0.71) * (1 - smooth(t, 0.82, 1.09))
    if (!missed && previous < 0.63 && t >= 0.63) emit('chuckle')
    if (t >= 1.1) {
      this.volley = undefined
      this.surface = 'snow'
      this.result = this.storyResult
      this.sprayedAt = this.storyAt
      this.since = run.time - this.storyAt
    }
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

  tick(run: Run, emit: SnowSound, pressed = false) {
    if (run.retries || run.mirror || run.chase) return
    if (this.manual) return this.playVolley(run, emit)
    const { blue: me, orange: pal, gap } = run
    const dx = me.x - pal.x
    if (!this.active) {
      const warning = !run.remember || run.memories.prankCount === 1 ? 1.08 : 0.84
      // He can carry a grudge around a fork or over a jump. Only answer
      // when together on snow again; never launch across the trees.
      // Leave the splash through the shallow water up to the player.
      const atWater = run.index === 2 && this.complete && me.s < 558
      const retaliation = this.replyDue && !atWater && this.room(run, warning + 0.68)
      if (retaliation || (this.available(run) && (pressed || this.wiggle(run)))) {
        this.volley = retaliation ? 'return' : 'throw'
        this.turns = 0
        this.replyDue = false
        this.aim = me.x
        this.side = dx < 0 ? -1 : 1
        this.fanSide = retaliation ? this.side : -this.side
        this.result = undefined
        this.sprayedAt = run.time + (retaliation ? warning : 0.17)
        this.since = -1.1
        const rest = (retaliation ? 1.5 : 2.5) * (run.racing ? 2 : 1)
        this.nextThrow = Math.max(this.nextThrow, this.sprayedAt + rest)
        return this.playVolley(run, emit)
      }
    }
    if (this.complete) return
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
        const escape =
          run.index === 0 ? Math.min(0.18 * me.lateral * this.side, run.steeringLimit - me.x * this.side) : 0
        this.result = across > 0 && across + Math.max(0, escape) < this.reach ? 'hit' : 'dodge'
      }
      this.storyAt = this.sprayedAt
      this.storyResult = this.result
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

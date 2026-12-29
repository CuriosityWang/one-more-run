import { clamp, mix, smooth } from './course.ts'
import type { FieldSkier } from './fieldSkier.ts'
import type { GhostTape } from './memories.ts'
import {
  finishLine,
  breakaway,
  groundY,
  lakeIceAt,
  skyways,
  trackCenter,
  trackSlopeX,
  villageStart
} from './starlightCourse.ts'

// A field run lasts longer than 65.535 s and covers more than 1,310 m.
// Both long-piste formats use hundredths of a second and six-byte frames.
// Bit 15 selects the bib, bit 14 the new 2,100 m course. Scale old trails
// on playback only; their bytes and the 15 Hz main story stay untouched.
const extended = 0x4000
const stretch = (finishLine - villageStart.s) / (1525 - villageStart.s)
const units = 30
export const fieldHeader = (tape: GhostTape) =>
  Math.round(tape.finish * 100) | (tape.orange ? 0x8000 : 0) | (tape.shortCourse ? 0 : extended)
export const sampleRate = 10
const stride = 6
export const gesture = { anchor: 1, sling: 2, throw: 4, five: 8 }
const kind = { ski: 0, air: 1, upper: 2, snowball: 3, snowman: 4, rescue: 5 }
function metres(a: number[], k: number, short = false) {
  const value = a[k] * 256 + a[k + 1]
  return short ? villageStart.s + (value / 40 - villageStart.s) * stretch : value / units
}
const offset = (a: number[], k: number) => (a[k + 2] - 128) / 5
const packOffset = (x: number) => Math.round(x * 5) + 128
const lift = (a: number[], k: number) => (a[k + 3] - 48) / 10

export function readFieldTape(header: number, frames: number[]): GhostTape | undefined {
  const short = !(header & extended)
  const time = header & 0x3fff
  const finish = time / 100
  const count = Math.ceil(time / 10) + 1
  if (time < (short ? 2800 : 3900) || time > (short ? 10000 : 14000) || frames.length !== count * stride)
    return
  if (
    metres(frames, 0, short) !== villageStart.s ||
    metres(frames, frames.length - stride, short) !== finishLine
  )
    return
  const orange = !!(header & 0x8000)
  if (frames[2] !== packOffset(orange ? villageStart.offset : -villageStart.offset)) return
  let last = villageStart.s,
    previousMode = 0
  for (let k = 0; k < frames.length; k += stride) {
    const s = metres(frames, k, short),
      off = offset(frames, k),
      h = lift(frames, k)
    const bits = frames[k + 5],
      mode = bits >> 4
    const rescue = mode === kind.rescue || previousMode === kind.rescue
    if (
      mode > kind.rescue ||
      s < last ||
      s - last > (rescue ? 21 : 6.5) * (short ? stretch : 1) ||
      Math.abs(off) > 25 ||
      h < -4.3 ||
      h > 19.8 ||
      (mode !== kind.rescue && h < 0) ||
      (h > 0 && (mode === kind.ski || mode === kind.snowman || mode === kind.snowball)) ||
      (mode === kind.rescue && (s < breakaway.start - 2 || s > breakaway.end + 140)) ||
      (mode === kind.upper && !skyways.some((w) => s >= w.start - 0.02 && s <= w.end + 0.02)) ||
      (k > 0 && Math.abs(off - offset(frames, k - stride)) > (rescue ? 18 : 8))
    )
      return
    last = s
    previousMode = mode
  }
  const tape: GhostTape = { stage: 5, finish, frames }
  if (orange) tape.orange = true
  if (short) tape.shortCourse = true
  return tape
}

function append(frames: number[], f: FieldSkier, signals: number, s = f.s) {
  const p = f.pose
  const dist = Math.round(s * units)
  const mode =
    f.state !== 'ski' ? kind[f.state] : f.airborne ? kind.air : f.upper >= 0 ? kind.upper : kind.ski
  const tuck = Math.round(p.tuck * 15),
    lean = Math.round((p.lean + 1) * 7.5)
  const altitude = f.state === 'rescue' ? f.y - f.ground : p.lift
  frames.push(
    dist >> 8,
    dist & 255,
    packOffset(f.offset),
    Math.round(altitude * 10) + 48,
    (lean << 4) | tuck,
    (mode << 4) | signals
  )
}

export class TrailRecorder {
  private pulses = 0
  private frames: number[] = []
  tape?: GhostTape
  reset(f: FieldSkier) {
    this.frames = []
    this.pulses = 0
    this.tape = undefined
    append(this.frames, f, 0)
  }
  capture(t: number, f: FieldSkier, anchored: boolean, slingAt: number, fiveAt: number) {
    if (this.tape) return
    // Latch short gestures between 10 Hz samples. A 120 Hz input is never lost.
    if (t === f.thrownAt) this.pulses |= gesture.throw
    if (t === fiveAt) this.pulses |= gesture.five
    if (t === slingAt && f.slung) this.pulses |= gesture.sling
    if (anchored) this.pulses |= gesture.anchor
    if (f.ended) {
      const cs = Math.round(f.ended * 100)
      const n = Math.ceil(cs / 10)
      if (this.frames.length > n * stride) this.frames.length = n * stride
      append(this.frames, f, this.pulses, finishLine)
      this.tape = { stage: 5, finish: cs / 100, frames: this.frames }
      if (f.side === -1) this.tape.orange = true
      return
    }
    if (t * sampleRate + 1e-7 >= this.frames.length / stride) {
      append(this.frames, f, this.pulses)
      this.pulses = 0
    }
  }
}

// The original skier's time, height and line never change. Reactions to a
// new throw are separate from the recorded pose. On the far side of the
// timing line both people still make the same short slide up to the fire.
export class TrailPartner {
  readonly tape: GhostTape
  readonly takesRope: boolean
  readonly duration: number
  private readonly scale: number
  private sample = -1
  private readonly finalVy: number
  anchor = false
  constructor(tape: GhostTape) {
    this.tape = tape
    this.scale = tape.shortCourse ? stretch : 1
    this.duration = tape.finish * this.scale
    // The file ends at the timing line, sometimes mid-flight. Estimate
    // vertical velocity across two ticks, not the quantised final fraction.
    const a = tape.frames
    this.takesRope = a.some((byte, i) => i % stride === 5 && byte >> 4 === kind.rescue)
    const last = a.length - stride
    const earlier = last - 2 * stride
    const dt = this.duration - (earlier * this.scale) / (sampleRate * stride)
    this.finalVy = (lift(a, last) - lift(a, earlier)) / dt - (9.81 * dt) / 2
  }
  reset() {
    this.sample = -1
    this.anchor = false
  }

  place(t: number, f: FieldSkier) {
    const { shortCourse, frames: a } = this.tape
    const finish = this.duration
    const index = Math.min(Math.floor((t * sampleRate) / this.scale + 1e-7), a.length / stride - 2)
    const k = index * stride,
      next = k + stride
    const start = (index * this.scale) / sampleRate
    const step = Math.min(this.scale / sampleRate, finish - start)
    const u = clamp((t - start) / step, 0, 1)
    const s0 = metres(a, k, shortCourse),
      s1 = metres(a, next, shortCourse)
    const x0 = offset(a, k),
      x1 = offset(a, next)
    const y0 = groundY(s0, trackCenter(s0) + x0) + lift(a, k)
    const y1 = groundY(s1, trackCenter(s1) + x1) + lift(a, next)
    const p = f.pose
    f.s = mix(s0, s1, u)
    f.offset = mix(x0, x1, u)
    f.vx = (x1 - x0) / step
    p.speed = (s1 - s0) / step
    p.lean = mix(a[k + 4] >> 4, a[next + 4] >> 4, u) / 7.5 - 1
    p.tuck = mix(a[k + 4] & 15, a[next + 4] & 15, u) / 15
    const flags = a[(t >= finish ? next : k) + 5],
      pose = flags >> 4
    const elapsed = Math.max(0, t - finish)
    const remaining = lift(a, next) + elapsed * (this.finalVy - (9.81 * elapsed) / 2)
    const airborne = pose === kind.air && (t < finish || remaining > 0)
    f.state =
      pose === kind.snowball
        ? 'snowball'
        : pose === kind.snowman
          ? 'snowman'
          : pose === kind.rescue
            ? 'rescue'
            : 'ski'
    f.upper = pose === kind.upper ? skyways.findIndex((w) => f.s >= w.start - 0.1 && f.s <= w.end + 0.1) : -1
    if (t >= finish) {
      const coast = clamp((t - finish) / 2.3, 0, 1)
      f.s = finishLine + 25 * coast * (2 - coast)
      f.offset = mix(x1, -1.24 * f.side, 1 - Math.exp(-coast * 8.05))
      f.ended = finish
      f.vx = 0
      p.speed = (50 / 2.3) * (1 - coast)
      p.tuck *= 1 - smooth(coast, 0, 0.5)
      p.lean *= 1 - smooth(coast, 0, 0.5)
      f.rest = coast === 1
    }
    f.x = trackCenter(f.s) + f.offset
    f.z = -f.s
    f.ice = lakeIceAt(f.s, f.offset)
    f.heading = clamp(Math.atan(trackSlopeX(f.s) + f.vx / Math.max(8, p.speed)), -0.76, 0.76)
    p.s = f.s
    p.x = f.offset
    p.lateral = f.vx
    const ground = groundY(f.s, f.x)
    f.y = t >= finish ? ground + (airborne ? remaining : 0) : mix(y0, y1, u)
    if (f.state !== 'rescue') f.y = Math.max(ground, f.y)
    f.ground = f.upper >= 0 ? f.y : ground
    p.lift = Math.max(0, f.y - ground)
    p.pitch = airborne
      ? t < finish
        ? Math.atan2(y1 - y0, s1 - s0)
        : Math.atan2(this.finalVy - 9.81 * elapsed, Math.max(8, p.speed))
      : 0
    p.airDuration = airborne ? 1 : 0
    p.airTime = airborne ? 0.5 * smooth(p.lift, 0, 2) : 0
    this.anchor = !!(flags & gesture.anchor)
    const signals = index === this.sample ? 0 : flags & 15
    this.sample = index
    return signals
  }
}

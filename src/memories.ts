import { clamp, mix, surface } from './course.ts'
import { fieldHeader, readFieldTape } from './starlightTape.ts'
import type { Run, Skier } from './race.ts'

export interface RunMemories {
  childhood?: 'hit' | 'counter' | 'far' | 'dodge'
  prankSide?: number
  sharedPole?: boolean
  skipHabits?: boolean
  waited: boolean
  prankCount: number
  signature: 'carve' | 'jump' | 'draft' | undefined
  canopy11?: boolean
  airTrick11?: boolean
  sameFork24?: boolean
  trainMist24?: boolean
  waterSync61?: boolean
}
export const newMemories = (): RunMemories => ({ prankCount: 0, waited: false, signature: undefined })

// Race seconds, not wall time: slow motion and pauses must not change a friend's time.
// Each sample packs distance (2 cm), track offset, elevation, lean/tuck, trick and gesture.
const hz = 15
const stride = 6
// A bookmark is frame / 15. Multiplying back can land a few ulps below
// its integer (245 becomes 244.999…), which would hide the first glance.
const frameAt = (t: number) => Math.floor(t * hz + 1e-8)
export interface GhostTape {
  stage: number
  finish: number
  frames: number[]
  move?: TrailMove
  orange?: boolean
  shortCourse?: boolean
}

export interface TrailMove {
  kind: 'spray' | 'carve' | 'jump' | 'wait'
  frame: number
  time: number
  side: number
  s: number
  x: number
}

// No descriptive text, coordinates or times supplied by the sender. A
// bookmark can only point to a gesture demonstrably present on the tape.
export function moves(tape: GhostTape): TrailMove[] {
  const frames = tape.frames
  const candidates = new Map<string, TrailMove>()
  let lift = 4,
    lean = 3.5,
    lastUpright = -hz
  for (let k = stride; k < frames.length - stride; k += stride) {
    const pose = frames[k + 5] >> 5
    const frame = k / stride
    const s = metres(frames, k)
    if (s < 25) continue
    const x = (frames[k + 2] - 128) / 10
    const add = (kind: TrailMove['kind'], side: number) => {
      candidates.set(kind, { kind, frame, time: frame / hz, side, s, x })
    }
    if ((pose === 1 || pose === 4) && !candidates.has('spray')) add('spray', pose === 1 ? 1 : -1)
    // The master straightens up before looking over. A glance on its
    // own, while tucked all the way through town, isn't a wait.
    if (!frames[k + 3] && (frames[k + 4] & 15) <= 3) lastUpright = frame
    if (tape.stage === 2 && pose === 2 && frame - lastUpright <= hz * 0.45 && !candidates.has('wait'))
      add('wait', 0)
    if (frames[k + 3] > lift) {
      lift = frames[k + 3]
      add('jump', 0)
    }
    const turn = (frames[k + 4] >> 4) - 7.5
    if (!frames[k + 3] && !pose && Math.abs(turn) > lean) {
      lean = Math.abs(turn)
      add('carve', Math.sign(turn))
    }
  }
  return [...candidates.values()].sort((a, b) => a.time - b.time)
}

function push(frames: number[], s: number, x: number, f: Skier, gesture: number) {
  const distance = Math.round(s * 50)
  const pose = Math.round(7.5 + f.lean * 7.5) * 16 + Math.round(f.tuck * 15)
  frames.push(
    distance >> 8,
    distance & 255,
    clamp(Math.round(x * 10) + 128, 1, 255),
    0,
    pose,
    Math.round(f.trick * 31) + 32 * gesture
  )
}

const metres = (data: number[], k: number) => (data[k] * 256 + data[k + 1]) / 50
export function recordedSpray(tape: GhostTape, t: number, side: number) {
  const frame = frameAt(t),
    k = frame * stride,
    a = tape.frames
  const s = metres(a, k)
  return { s, x: (a[k + 2] - 128) / 10, speed: (metres(a, k + stride) - s) * hz, side, time: frame / hz }
}

// Choose a real simultaneous frame, never align two independent
// finishes. Riders several seconds apart keep individual photographs.
export function sharedMoment(blue: GhostTape, orange: GhostTape) {
  if (blue.stage !== orange.stage || Math.abs(blue.finish - orange.finish) > 0.74) return
  let best = -Infinity,
    frame: number | undefined
  const a = blue.frames,
    b = orange.frames
  const n = Math.min(a.length, b.length) - stride
  for (let k = stride; k < n; k += stride) {
    const rel = metres(a, k) / metres(a, a.length - stride)
    if (rel < 0.66 || rel > 0.97) continue
    const dz = Math.abs(metres(a, k) - metres(b, k))
    const dx = Math.abs(a[k + 2] - b[k + 2]) / 10
    const height = Math.abs(a[k + 3] - b[k + 3]) / 7
    if (dx > 4.8 || dx < 0.85 || dz > 3.4 || height > 2.1) continue
    const score = 4 * rel - Math.abs(dx - 2.6) - 0.84 * dz - height + Math.min(a[k + 3], b[k + 3], 7) * 0.17
    if (score > best) {
      best = score
      frame = k / stride
    }
  }
  return frame === undefined ? undefined : frame / hz
}

export class Recorder {
  private frames: number[] = []
  private offset = 0
  private seam = 0
  private seamX = 0
  private lastS = 0
  private lastTime = 0
  private lastX = 0
  private lastLift = 0

  // Replace only the stretch actually retried. Blend the lateral cut at the splice.
  rewind(s: number) {
    while (this.frames.length && metres(this.frames, this.frames.length - stride) >= s)
      this.frames.length -= stride
    this.offset = this.frames.length / (stride * hz)
    this.seam = this.frames.length
    this.seamX = this.frames[this.seam - stride + 2]
    this.lastTime = 0
  }

  record(run: Run) {
    const f = run.blue
    const time = this.offset + run.elapsed
    if (run.elapsed < 0 || f.finishTime) return
    if (frameAt(time) >= this.frames.length / stride) {
      const pose =
        run.prank.fan && run.prank.result === 'counter'
          ? run.prank.fanSide < 0
            ? 4
            : 1
          : run.waitLook > 0.3
            ? 2
            : run.salute.blue.lift > 0.4
              ? 3
              : 0
      // Interpolate in world space. Across the railway the ground drops 20 m in
      // four metres, even though the rider follows a continuous ballistic arc.
      const at = this.frames.length / (stride * hz)
      const u = this.lastTime ? clamp((at - this.lastTime) / (time - this.lastTime), 0, 1) : 1
      const s = mix(this.lastS, f.s, u)
      const x = mix(this.lastX, f.x, u)
      push(this.frames, s, x, f, pose)
      const index = this.frames.length - stride
      if (this.lastLift || f.lift) {
        const y0 = surface(this.lastS, this.lastX, run.index) + this.lastLift
        const y1 = surface(f.s, f.x, run.index) + f.lift
        const base = surface(metres(this.frames, index), x, run.index)
        this.frames[index + 3] = clamp(Math.round((mix(y0, y1, u) - base) * 7), 0, 255)
      }
      const t = (this.frames.length - this.seam) / stride
      if (this.seam && t < 6) {
        const i = this.frames.length - stride + 2
        this.frames[i] = Math.round(mix(this.seamX, this.frames[i], t / 6))
      }
    }
    this.lastTime = time
    this.lastX = f.x
    this.lastS = f.s
    this.lastLift = f.lift
  }

  finish(run: Run): GhostTape {
    const finish = this.offset + run.blue.finishTime
    // A low-refresh step can cross both the last sample and the line. Do
    // not put the skis at the line a whole sample early in the replay.
    while (this.frames.length / stride < Math.ceil(finish * hz)) {
      const remaining = finish - this.frames.length / (stride * hz)
      const s = run.stage.length - remaining * run.blue.speed
      push(this.frames, s, this.lastX, run.blue, 0)
    }
    push(this.frames, run.stage.length, run.blue.x, run.blue, 0)
    return { stage: run.index, finish, frames: this.frames }
  }
}

export function followTape(tape: GhostTape, f: Skier, t: number) {
  const a = tape.frames
  const k = Math.min(frameAt(t) * stride, a.length - stride * 2)
  const start = k / (hz * stride)
  const dt = clamp(tape.finish - start, 1 / 1000, 1 / hz)
  const u = clamp((t - start) / dt, 0, 1)
  const d0 = metres(a, k),
    d1 = metres(a, k + stride)
  const sample = (j: number) => mix(a[k + j], a[k + stride + j], u)
  f.s = mix(d0, d1, u)
  f.speed = (d1 - d0) / dt
  f.x = (sample(2) - 128) / 10
  f.lateral = (a[k + stride + 2] - a[k + 2]) / (10 * dt)
  if (a[k + 3] || a[k + stride + 3]) {
    const y0 = surface(d0, (a[k + 2] - 128) / 10, tape.stage) + a[k + 3] / 7
    const y1 = surface(d1, (a[k + stride + 2] - 128) / 10, tape.stage) + a[k + stride + 3] / 7
    f.lift = Math.max(0, mix(y0, y1, u) - surface(f.s, f.x, tape.stage))
    f.pitch = Math.atan2(y1 - y0, d1 - d0)
  } else f.lift = 0
  f.tuck = mix(a[k + 4] & 15, a[k + stride + 4] & 15, u) / 15
  f.lean = mix(a[k + 4] >> 4, a[k + stride + 4] >> 4, u) / 7.5 - 1
  f.trick = mix(a[k + 5] & 31, a[k + stride + 5] & 31, u) / 31
  f.airTime = f.lift > 0 ? Math.min(0.5, f.lift / 4) : 0
  f.airDuration = f.lift > 0 ? 1 : 0
  if (t >= tape.finish) {
    f.finishTime = tape.finish
    const coast = t - tape.finish
    f.s = d1 + 9 * (1 - Math.exp(-coast * 2.7))
    f.tuck = Math.max(0, 1 - 2 * coast)
    f.lateral = 0
    f.speed = 24.3 * Math.exp(-coast * 2.7)
  }
  return t >= tape.finish ? 0 : a[k + 5] >> 5
}

// Untagged files are byte-identical to V4. A tagged file adds a short
// revision suffix, never a photograph, arbitrary payload or second track.
export const isFieldStage = (stage: number): stage is 5 | 6 => stage === 5 || stage === 6
export function encodeTape(tape: GhostTape) {
  const header = isFieldStage(tape.stage) ? fieldHeader(tape) : Math.round(tape.finish * 1000)
  const data = String.fromCharCode(tape.stage, header >> 8, header & 255, ...tape.frames)
  const base = btoa(data).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  return tape.move ? base + '.5' + tape.move.kind[0] + tape.move.frame.toString(36) : base
}

// 140 s at 10 Hz, including the endpoint, a 3-byte header and base64.
export const maxTapeLength = 11212
export function decodeTape(code: string, lengths: number[]): GhostTape | undefined {
  if (code.length > maxTapeLength) return
  const match = /^([\w-]{120,})(?:\.5([scjw])([0-9a-z]{1,2}))?$/.exec(code)
  if (!match || match[1].length % 4 === 1) return
  const data = atob(match[1].replaceAll('-', '+').replaceAll('_', '/'))
  const stage = data.charCodeAt(0)
  const header = data.charCodeAt(1) * 256 + data.charCodeAt(2)
  const finish = header / 1000
  const frames = Array.from(data.slice(3), (c) => c.charCodeAt(0))
  if (isFieldStage(stage)) return match[2] ? undefined : readFieldTape(stage, header, frames)
  const n = frames.length / stride
  if (
    stage > 2 ||
    !Number.isInteger(n) ||
    finish < 10 ||
    finish > 62 ||
    n - finish * hz < 0.99 ||
    n - finish * hz > 2.01
  )
    return
  if (metres(frames, 0) > 3 || metres(frames, frames.length - stride) !== lengths[stage]) return
  let previous = 0
  for (let k = 0; k < frames.length; k += stride) {
    const s = metres(frames, k)
    if (s < previous || s - previous > 6 || !frames[k + 2] || frames[k + 5] >= 160) return
    previous = s
  }
  const tape: GhostTape = { stage, finish, frames }
  if (match[2]) {
    const move = moves(tape).find((m) => m.kind[0] === match[2] && m.frame.toString(36) === match[3])
    if (!move) return
    tape.move = move
  }
  return tape
}

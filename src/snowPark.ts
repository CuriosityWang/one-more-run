import { clamp, mix, random, smooth } from './course.ts'

// X points across the valley. Downhill is -Z (s = -z), in metres.
// The same coordinates are used by the skiers, the painter and the chase camera.
export interface Spot {
  x: number
  z: number
}
export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z)
export const angleDelta = (to: number, from: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
export const station = { x: 22, z: -610 }
export const swings = { x: -58, y: 22.48, half: 6, lane: 3.24, at: [117, 207] }
// Cross the trail past the landing, not at the apex. Heights are measured
// from each footing, including the sag between the two anchor points.
export const lanternPoles = [
  [-24, 6.9, 40],
  [-67, 8.8, 89],
  [-67, 9.4, 163],
  [-67, 9.6, 202],
  [-67, 11.5, 254],
  [-33, 8.35, 251]
]
export function lanternWire(j: number, u: number): [number, number, number] {
  const [x0, h0, s0] = lanternPoles[j - 1],
    [x1, h1, s1] = lanternPoles[j]
  return [
    mix(x0, x1, u),
    mix(floorY(x0, -s0) + h0, floorY(x1, -s1) + h1, u) - 3.8 * u * (1 - u),
    -mix(s0, s1, u)
  ]
}
export function onSwing(x: number, s: number, at: number) {
  return Math.abs(x - swings.x) <= swings.half && Math.abs(s - at) <= swings.half
}
export const toboggan = { x: 8, z: -615, finish: 80, waves: [23, 52] }
export const sledLine = (d: number) => toboggan.z - 1.72 * Math.sin(d * 0.1013)
export function sledSlope(x: number, z: number) {
  const d = toboggan.x - x
  if (d < -6 || d > 105 || Math.abs(z - toboggan.z) > 20) return 0
  const offset = Math.abs(z - sledLine(d))
  const valley = smooth(d, -6, 0) * (1 - smooth(d, 86, 105)) * (1 - smooth(offset, 9, 17))
  const berm = 1.1 * smooth(offset, 4.3, 8)
  const bump = (at: number) => 1 - smooth(Math.abs(d - at), 0, 4.8)
  return (
    valley *
    (2.4 - 7.9 * smooth(d, 0, 82) + berm + 0.78 * (bump(toboggan.waves[0]) + bump(toboggan.waves[1])))
  )
}
export const tower = { x: -20, z: -248 }
export const ravine = { x: 58, entry: 43, crest: 35, end: 142, half: 10.8 }
// Heavy snow above the eastern saddle drains into a separate hollow.
function snowShelf(x: number, s: number) {
  if (x < 31 || x > 94 || s > 181) return 0
  const off = Math.abs(x - ravine.x)
  const peak = 6.8 * (1 - smooth(s, ravine.crest, 120))
  const lip = 1.34 * (1 - smooth(Math.abs(s - ravine.crest), 0, 6))
  const rim = 1.56 * smooth(off, 7, 15)
  return (peak + lip + rim) * (1 - smooth(off, 15, 27)) * (1 - smooth(s, 117, 181))
}
export const summit = { x: -2, z: 24 }
export const lookout = { x: -42, z: -142 }
export const lake = { x: -17, z: -157, rx: 22, rz: 66 }
export const lakeDistance = (x: number, z: number) =>
  Math.hypot((x - lake.x) / lake.rx, (z - lake.z) / lake.rz)
export const iceAt = (x: number, z: number) => 1 - smooth(lakeDistance(x, z), 0.94, 1.04)
// A spring freezes in the shadow of the western bank at daybreak.
// Distance from its centre drives both the ice sheen and the edges.
export function springLine(s: number) {
  return -18 - 23 * smooth(s, 68, 123) + 19 * smooth(s, 164, 222)
}
export function springDistance(x: number, s: number) {
  return Math.max(Math.abs(x - springLine(s)), 78 - s, s - 218)
}
export type Light = 'sunset' | 'night' | 'dawn'
export const edgeX = 103
export const north = 50,
  south = -658
export const liftSpan = summit.z - station.z
export const cableX = (z: number) => mix(station.x, summit.x, (z - station.z) / liftSpan)
export const sheaves = [-580, -502, -415, -296, -263, -158, -75, 11]
export const waitingArea = (p: Spot) => Math.abs(p.x - station.x) < 6.45 && Math.abs(p.z - station.z) < 11.5

// The roof is a separate walkable face. The low trail continues beneath it.
export const roof = { x: -14, half: 10, lip: 307, front: 324, fence: 330, eave: 378 }
export const rail = {
  s: roof.eave + 9,
  y: 8.9,
  spacing: 24,
  start: -98,
  count: 9,
  arch: 10.42,
  spring: 5.8,
  rise: 4.25
}
export function archY(x: number) {
  const dx = (x - rail.start) / rail.spacing
  const offset = (dx - Math.floor(dx) - 0.5) * rail.spacing
  return rail.y - rail.spring + rail.rise * Math.sqrt(Math.max(0, 1 - (offset / rail.arch) ** 2))
}
export const pipe = { x: -3, start: rail.s + 22, end: 575, wall: 14, flat: 5.5, height: 4.45 }
export const chute = { x: 22, wide: 38.5, seed: 267, turn: 285, join: 341, wall: 375, lip: 353 }
const channelArc = (s: number) => Math.PI * clamp((s - chute.turn) / (chute.join - chute.turn), 0, 1)
export const chuteX = (s: number) => chute.x + chute.wide * Math.sin(channelArc(s)) ** 2
export const chuteGrade = (s: number) =>
  (chute.wide * Math.PI * Math.sin(2 * channelArc(s))) / (chute.join - chute.turn)
export const channelOffset = (x: number, s: number) => (x - chuteX(s)) / Math.hypot(1, chuteGrade(s))
const insideChute = (x: number, s: number) => x > 11 && x < 65 && s > 254 && s < 381
function chuteSnow(x: number, s: number) {
  if (!insideChute(x, s)) return 0
  const d = Math.abs(channelOffset(x, s))
  const rim = smooth(d, 1.4, 4) * (1 - smooth(d, 4, 8))
  const depth = 1 - smooth(d, 0, 3.7)
  const wall =
    2.5 * (1 - smooth(Math.abs(x - chute.x), 3, 9)) * (1 - smooth(Math.abs(s - chute.wall), 0.5, 5))
  const lip =
    1.08 *
    (1 - smooth(Math.abs(x - chute.x + 1.85), 0.65, 2)) *
    smooth(s, chute.lip - 6, chute.lip) *
    (1 - smooth(s, chute.lip, chute.lip + 4))
  return wall + lip + (0.92 * rim - 0.27 * depth) * smooth(s, 254, 268) * (1 - smooth(s, 353, 364))
}
export function overRoof(x: number, s: number) {
  return s >= roof.front && s <= roof.eave && Math.abs(x - roof.x) <= roof.half
}
export function roofY(x: number, s: number) {
  const ridge = Math.abs(x - roof.x)
  return (
    21.35 -
    (2.74 * (s - roof.front)) / (roof.eave - roof.front) -
    0.113 * ridge +
    1.48 * clamp((s - roof.eave + 8) / 8, 0, 1) ** 2
  )
}
export function pipeStrength(s: number) {
  return smooth(s, pipe.start, pipe.start + 17) * (1 - smooth(s, pipe.end - 24, pipe.end))
}
export function bankRise(x: number, s: number) {
  const d = Math.abs(x - pipe.x)
  const slope = clamp((d - pipe.flat) / (pipe.wall - pipe.flat), 0, 1)
  return pipeStrength(s) * pipe.height * slope * slope * (1 - smooth(d, pipe.wall + 2, 32))
}
export function kicker(x: number, s: number) {
  const dx = Math.abs(x - roof.x)
  return (
    (1 - smooth(dx, roof.half - 1, roof.half + 3)) *
    clamp((s - roof.lip + 16) / 16, 0, 1) ** 2 *
    (1 - smooth(s, roof.lip, roof.lip + 5))
  )
}

export function floorY(x: number, z: number) {
  const s = -z
  const top = 5.6 * (1 - smooth(s, 0, 77))
  const ripple =
    0.44 * Math.sin(s * 0.051 + x * 0.043) +
    0.21 * Math.cos(x * 0.21 + z * 0.074) +
    0.11 * Math.sin(s * 0.31 - x * 0.24)
  const ridge = 3.8 * (1 - smooth(Math.abs(x - 7), 0, 7)) * smooth(s, 105, 139) * (1 - smooth(s, 163, 214))
  const hills =
    9 * smooth(Math.abs(x), 70, 115) * smooth(Math.abs(s - rail.s), 6, 37) +
    9 * smooth(z, 20, 65) +
    8 * smooth(s, 625, 677)
  const platform = Math.min(
    Math.hypot(x - station.x, z - station.z),
    Math.hypot(x - summit.x, z - summit.z),
    Math.hypot(x - lookout.x, z - lookout.z)
  )
  const snow =
    21 + top + hills + ridge + snowShelf(x, s) + mix(ripple * smooth(platform, 9, 15), -0.4, iceAt(x, z))
  if (s < 254) {
    const dx = Math.abs(x - swings.x)
    if (dx > 11) return snow
    const d = Math.min(Math.abs(s - swings.at[0]), Math.abs(s - swings.at[1]))
    return mix(snow, swings.y, (1 - smooth(dx, 6, 11)) * (1 - smooth(d, 6, 17)))
  }
  // The western shore is a long, gentle traverse back to the lake.
  const valley = smooth(s, 265, 355)
  const high = 1 - smooth(Math.abs(x - roof.x), 10, 19)
  const ledge = high * valley * (1 - smooth(s, roof.lip, 339))
  const bank = 1 - smooth(Math.abs(x + 68), 6, 21)
  return (
    snow -
    21 * valley +
    21 * ledge +
    1.51 * kicker(x, s) +
    bankRise(x, s) +
    chuteSnow(x, s) +
    sledSlope(x, z) -
    2.2 * smooth(s, 399, 570) +
    bank * valley * 3 * smooth(s, 418, 514) * (1 - smooth(s, 540, 601))
  )
}

// Outline a downhill slalom between two stands of spruces. The lake chord
// rejoins it at the clock. Either branch can be taken in reverse.
const ridgeLine = [
  [0, 0],
  [78, 0],
  [118, 19],
  [145, 31],
  [164, 16],
  [180, 21],
  [211, 2],
  [232, 1],
  [250, 0]
]
export function pineLine(s: number) {
  for (let i = 1; i < ridgeLine.length; i++) {
    const [end, x] = ridgeLine[i]
    if (s <= end) {
      const [begin, start] = ridgeLine[i - 1]
      return mix(start, x, smooth(s, begin, end))
    }
  }
  return 0
}

export type Mark = Spot & { size: number; hit: number; snowman: boolean; bare: boolean; reach: number }
export type Bough = Spot & { tree: Mark; contact: boolean }
export type Hut = Spot & { w: number; d: number; h: number; color: number }
export const cabins: Hut[] = [
  { x: 20, z: -29, w: 7, d: 9, h: 4, color: 0x955938 },
  { x: -24, z: -39, w: 9, d: 6, h: 4, color: 0xb86142 },
  { x: -31, z: -49, w: 6, d: 6, h: 3.7, color: 0x805341 },
  { x: 26, z: -46, w: 6, d: 7, h: 3.2, color: 0x834b35 },
  { x: -33, z: -251, w: 10, d: 9, h: 4.8, color: 0xa15137 },
  { x: -43, z: -241, w: 8, d: 8, h: 4, color: 0x7d4e3f },
  { x: 31, z: -240, w: 8, d: 9, h: 4, color: 0x865049 }
]
export type Block = Spot & { rx: number; rz: number }
export const beams: Block[] = []
for (const side of [-1, 1])
  for (let d = 0; d <= roof.eave - roof.front; d += 9)
    beams.push({ x: roof.x + side * (roof.half - 0.8), z: -roof.front - d, rx: 0.38, rz: 0.38 })
export const buildings: Block[] = [
  ...lanternPoles.slice(1, -1).map(([x, , s]) => ({ x, z: -s, rx: 0.14, rz: 0.14 })),
  { ...tower, rx: 3.1, rz: 3.1 },
  { x: lookout.x - 6.5, z: lookout.z, rx: 0.6, rz: 3.5 },
  ...sheaves.map((z) => ({ x: cableX(z) + 3.6, z, rx: 0.48, rz: 0.48 })),
  ...[station, summit].flatMap((end) =>
    [-7.4, 7.4].map((dx) => ({ x: end.x + dx, z: end.z, rx: 0.48, rz: 0.48 }))
  ),
  ...Array.from({ length: rail.count + 1 }, (_, i) => ({
    x: rail.start + rail.spacing * i,
    z: -rail.s,
    rx: 1.72,
    rz: 2.07
  })),
  ...cabins.map((c) => ({ x: c.x, z: c.z, rx: c.w / 2, rz: c.d / 2 }))
]
export function makeMarks() {
  const marks: Mark[] = []
  function plant(x: number, s: number, size: number, snowman = false, reach = 0) {
    marks.push({ x, z: -s, size, hit: -100, snowman, bare: false, reach })
  }
  const low = (x: number, s: number, size: number, dir = -Math.sign(x)) =>
    plant(x, s, size, false, 2.52 * dir)
  plant(-3, 26, 1, true)
  plant(9, 252, 1, true)
  plant(20, 562, 1, true)
  for (const s of [273, 290, 299, 319, 341, 379, 403, 423, 441, 479, 498, 528, 558, 580, 607]) {
    const shift = 5 * Math.sin(0.6 * s)
    plant(-39 + shift, s, 12 + shift * 0.6)
    if (s > 335) plant(37 + shift, s, 13 - shift * 0.45)
  }
  low(4.1, 59, 10)
  plant(-14, 12, 11)
  plant(14, 7, 15)
  plant(-16, 36, 14)
  plant(12, 45, 9.4)
  low(-7, 65, 11)
  low(-9, 225, 12)
  low(20, 237, 11)
  low(5.7, 86, 11.8)
  low(-6.3, 205, 10.8)
  low(4.8, 274, 13)
  low(27.3, 485, 14)
  const rnd = random(655)
  for (let s = 112; s < 188; s += 6.2 + rnd() * 4) {
    if (s > 141 && s < 165) continue
    low(7, s, 10 + rnd() * 8, 1)
    for (const side of [-1, 1]) {
      const z = s + rnd() * 4
      const x = pineLine(z) + side * (6.8 + rnd() * 3)
      if (x > 10) plant(x, z, 8 + rnd() * 10)
    }
  }
  for (let j = 0; j < 640; j++) {
    const x = (rnd() - 0.5) * 222,
      s = rnd() * 710 - 50
    if (s > -16 && s < 73 && Math.abs(x) < 32) continue
    if (Math.abs(x) < 8 || (s >= 65 && s <= 220 && x > -56 && x < 53)) continue
    if ((s > 217 && s < 635 && Math.abs(x) < 55) || (s > 257 && s < 377 && x > 50 && x < 73)) continue
    if (Math.abs(x + 68) < 8 || Math.abs(x - 66) < 5 || Math.abs(x - cableX(-s)) < 9) continue
    if (Math.abs(x) < 20 && (s < 0 || s > 597)) continue
    if (buildings.some((b) => Math.abs(x - b.x) < b.rx + 4 && Math.abs(s + b.z) < b.rz + 4)) continue
    if (marks.some((m) => (m.x - x) ** 2 + (m.z + s) ** 2 < 25)) continue
    plant(x, s, 7 + rnd() * 12)
  }
  return marks.filter((m) => {
    if (m.x > 18 && m.x < 76 && m.z > -28 && m.z < 34) return false
    if (Math.abs(m.x - ravine.x) < 17 && -m.z < ravine.end + 24) return false
    if (m.x < -48 && m.x > -72 && m.z < -49 && m.z > -262) return false
    return m.x > 13 || m.x < -89 || Math.abs(m.z - sledLine(toboggan.x - m.x)) > 13
  })
}

export class Park {
  sled?: Spot
  light: Light = 'sunset'
  previousLight: Light = 'sunset'
  nextLap(x: number) {
    this.previousLight = this.light
    const cycle = { sunset: 'night', night: 'dawn', dawn: 'sunset' } as const
    this.light = x < station.x - 2.45 ? 'dawn' : x > station.x + 2.45 ? 'night' : cycle[this.light]
  }
  grip(x: number, z: number) {
    const lake = iceAt(x, z)
    return this.light === 'dawn' && x < -14 && z < -73 && z > -223
      ? Math.max(lake, 1 - smooth(springDistance(x, -z), 2.57, 3.65))
      : lake
  }
  readonly marks = makeMarks()
  readonly snowmen = this.marks.filter((m) => m.snowman)
  readonly branches: Bough[] = this.marks
    .filter((m) => m.reach)
    .map((tree) => ({
      tree,
      x: tree.x + tree.reach,
      z: tree.z,
      contact: false
    }))
  // Narrow strips along the fall line bound collision and sight checks.
  private rows = new Map<number, Mark[]>()
  constructor() {
    for (const m of this.marks) {
      for (let i = Math.floor((m.z - 12) / 16); i <= Math.floor((m.z + 12) / 16); i++) {
        if (!this.rows.has(i)) this.rows.set(i, [])
        this.rows.get(i)!.push(m)
      }
    }
  }
  near(z: number) {
    return this.rows.get(Math.floor(z / 16)) ?? []
  }
  separated(a: Spot, b: Spot, upper = false) {
    const dx = b.x - a.x,
      dz = b.z - a.z
    for (const m of this.near((a.z + b.z) / 2)) {
      const f = clamp(((m.x - a.x) * dx + (m.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      if ((a.x + dx * f - m.x) ** 2 + (a.z + dz * f - m.z) ** 2 < 0.87 ** 2) return true
    }
    const crosses = (h: Block) => {
      if (
        Math.abs(0.5 * (a.x + b.x) - h.x) > h.rx + 0.5 * Math.abs(dx) ||
        Math.abs(0.5 * (a.z + b.z) - h.z) > h.rz + 0.5 * Math.abs(dz)
      )
        return false
      // Project the box onto the normal of the line to exclude grazes.
      return Math.abs(dx * (h.z - a.z) - dz * (h.x - a.x)) <= Math.abs(dx) * h.rz + Math.abs(dz) * h.rx
    }
    return buildings.some(crosses) || (!upper && beams.some(crosses))
  }
}

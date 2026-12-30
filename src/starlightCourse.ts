import { clamp, random, smooth } from './course.ts'

// All marks are downhill metres. Views, collisions and tapes use the same
// continuous surface, including the two transfers from the upper lanes.
export const finishLine = 2100
export const courseLength = finishLine + 55
export const villageStart = { s: 8, offset: 3.25 }
export const lake = { start: 478, end: 840 }
export const aurora = { start: 1365, end: 1940 }
export const forestGate = 1642
export const snowBarrier = 1412
export const slingLead = 50
export const starlightCliffs = [
  { id: 1, kind: 'cloud', s: 92, drop: 24, span: 62, flight: 2.45, maxFlight: 2.75 },
  { id: 2, kind: 'falls', s: 432, drop: 28, span: 72, flight: 2.75, maxFlight: 3.1 },
  { id: 3, kind: 'cable', s: 845, drop: 22, span: 60, flight: 2.4, maxFlight: 2.7 },
  { id: 4, kind: 'rail', s: 1252, drop: 35, span: 88, flight: 3.15, maxFlight: 3.5 },
  { id: 5, kind: 'festival', s: 1922, drop: 24, span: 68, flight: 2.55, maxFlight: 2.85 }
] as const
export type StarlightCliff = (typeof starlightCliffs)[number]
// The next valley emerges through the cloud bank below the first lip.
export const summitVisibility = (s: number) => 1 - smooth(s, 63, 205)
export const iceCave = { start: 1862, end: 1918, clearance: 11.5 }
export const towerS = 884
export const cableStations = [864, 878]
export const cableHeight = (x: number) =>
  baseHeight(starlightCliffs[2].s) - 12.6 + 3.2 * ((x - trackCenter(871)) / 46) ** 2
export const inFlightLane = (s: number) => starlightCliffs.some((c) => s >= c.s - 6 && s <= c.s + c.span + 6)

export interface ScenicAct {
  name: string
  start: number
  end: number
}

export const scenicActs: ScenicAct[] = [
  { name: '雪人村薄暮', start: 0, end: lake.start },
  { name: '蓝冰湖与鹿林', ...lake },
  { name: '钟楼与列车峡谷', start: lake.end, end: aurora.start },
  { name: '极光星夜灯廊', ...aurora },
  { name: '山脚星光广场', start: aurora.end, end: courseLength }
]

export function actAt(s: number) {
  for (let i = scenicActs.length - 1; i >= 0; i--) {
    if (s >= scenicActs[i].start) return scenicActs[i]
  }
  return scenicActs[0]
}

// Gentle sweeping S-curves so each bend reveals the next landmark.
export function trackCenter(s: number) {
  const c1 = 22 * Math.sin(s * 0.00421)
  const c2 = 13 * Math.sin(s * 0.00901 + 0.7)
  // Straighten nicely through the frozen lake, railway canyon & finish plaza.
  const straight =
    1 -
    0.55 * smooth(s, 418, 524) * (1 - smooth(s, 743, 838)) -
    0.7 * smooth(s, 1086, 1156) * (1 - smooth(s, 1254, 1336)) -
    0.85 * smooth(s, 1982, 2060)
  return (c1 + c2) * clamp(straight, 0.12, 1)
}

export function trackSlopeX(s: number) {
  return (trackCenter(s + 1) - trackCenter(s - 1)) * 0.5
}

// Generous playable width: wide enough for a sweeping 14m ribbon without feeling lost.
export function trackHalf(s: number) {
  const lakeWide = 9.5 * smooth(s, 450, 510) * (1 - smooth(s, 776, 836))
  const auroraWide = 4.5 * smooth(s, 1390, 1490) * (1 - smooth(s, 1820, 1860))
  const plazaWide = 7 * smooth(s, 1997, 2080)
  const railBank = 2.05 * smooth(s, 1114, 1156) * (1 - smooth(s, 1244, 1252))
  return 15.5 + lakeWide + auroraWide + plazaWide - railBank
}

// Three scenic big-air kickers + two partner-unlocked bonus jump pads!
export interface JumpRamp {
  s: number
  length: number
  height: number
  minOff: number
  maxOff: number
  boostOnly?: number // index of partner star gate that activates this pad
}

export const scenicJumps: JumpRamp[] = [
  // 1. Village outlook hop
  { s: 298, length: 18, height: 1.9, minOff: -12, maxOff: 12 },
  // 2. Lake partner-unlocked golden ramps (left for Blue, right for Orange)
  { s: 748, length: 20, height: 2.35, minOff: -17, maxOff: -2, boostOnly: 1 },
  { s: 748, length: 20, height: 2.35, minOff: 2, maxOff: 17, boostOnly: 0 },
  // Low kickers keep the middle lane open under the crystal bridges.
  { s: 1092, length: 16, height: 1.25, minOff: -5, maxOff: 4 },
  { s: 1556, length: 15, height: 1.4, minOff: -4, maxOff: 6 },
  { s: 1770, length: 22, height: 2.3, minOff: -5, maxOff: 16 }
]

export const trainCrossing = { s: 1288, x: 11.85, emerge: 1084, turn: 1267, tunnel: 40 }
export const railStart = trainCrossing.emerge - trainCrossing.tunnel
const radius = trainCrossing.s - trainCrossing.turn
export const bendEnd = trainCrossing.turn + (Math.PI * radius) / 2
export const railExit = bendEnd + 85
export const railEnd = railExit + trainCrossing.tunnel
// Keep the same seam on every chunk. A single 12 m triangle on the
// right bank would bridge over the cutting at the uphill portal.
export const slopeOffsets = [
  -115,
  -72,
  -46,
  -34,
  ...Array.from({ length: 57 }, (_, i) => (i - 28) * 1.15),
  ...Array.from({ length: 15 }, (_, i) => 34 + i * 1.5),
  72,
  115
]
export const slopeStep = 2.5
// u is horizontal arc length along the railway, not skier progress.
// A quarter circle links the side viaduct to the transverse stone bridge.
// Its grade unwinds to zero, so the wheels meet the level span tangentially.
const railGrade = 0.244
export function railHeight(u: number) {
  const length = bendEnd - trainCrossing.turn
  const left = Math.max(0, bendEnd - u)
  const rise = left > length ? left - length * 0.5 : (left * left) / (2 * length)
  const shoulder = 4.55 * smooth(u, 1080, 1178) * (1 - smooth(u, 1219, 1296))
  return baseHeight(starlightCliffs[3].s) - 15.2 + railGrade * rise + shoulder
}
export function railPose(u: number) {
  const { turn, x } = trainCrossing
  const angle = clamp((u - turn) / radius, 0, Math.PI / 2)
  return {
    x: x - radius * (1 - Math.cos(angle)) - Math.max(0, u - bendEnd),
    s: Math.min(u, turn) + radius * Math.sin(angle),
    y: railHeight(u),
    yaw: Math.PI / 2 + angle,
    pitch: Math.atan(railHeight(u + 0.5) - railHeight(u - 0.5))
  }
}
export const trainSteam = (u: number) =>
  smooth(u, trainCrossing.emerge, trainCrossing.emerge + 9) * (1 - smooth(u, railExit - 13, railExit - 3))
export const canyonRoof = { start: 1105, end: 1245, offset: 9.4, nodes: [1145, 1175, 1205, 1235] }
export const skyways = [
  { start: 306, end: 426, offset: -9.4, nodes: [338, 353, 368, 383, 398, 413] },
  canyonRoof,
  { start: 1568, end: 1810, offset: -11.6, nodes: [1628, 1709, 1792] }
]
export function slingTarget(s: number) {
  return skyways.findIndex((way) => s >= way.start - 68 && s < way.end - 45)
}
export const ramps = [
  { s: 565, offset: -13.3 },
  { s: 630, offset: 0 },
  { s: 715, offset: 13.3 }
]
export const breakaway = { start: 945, end: 1065, size: 5, count: 24 }
// The middle span has already lost its outside shoulders. These are
// visible openings; intact plates still wait 1.4 s after the leader.
export function bridgeHalf(s: number) {
  return 15.48 - 7.68 * smooth(s, 949, 990) * (1 - smooth(s, 1015, 1059))
}
export function bridgeTile(s: number) {
  return Math.floor((s - breakaway.start) / breakaway.size)
}

export function skyOffset(i: number, s: number) {
  const way = skyways[i]
  const lane = way.offset + 1.35 * Math.sin((s - way.start) * 0.053)
  return i === 1
    ? lane +
        (Math.min(19.7, trainCrossing.x - trackCenter(s)) - lane) *
          smooth(s, 1145, 1186) *
          (1 - smooth(s, 1212, canyonRoof.end))
    : lane
}

export function skyHeight(i: number, s: number) {
  const d = s - skyways[i].start
  // All three decks clear the natural takeoff arcs beneath them.
  const rise =
    i === 0
      ? 0.58 * Math.cos(((d - 1) * Math.PI) / 5.5)
      : i === 1
        ? 0.86 * Math.cos((d * 2 * Math.PI) / (skyways[1].end - skyways[1].start))
        : 1.12 * Math.sin((d * 6 * Math.PI) / (skyways[2].end - skyways[2].start))
  return baseHeight(s) + 10.35 + rise
}

export const rollingSlopes = [185]
export function buildRollers() {
  return rollingSlopes.flatMap((start) =>
    [-7, 6.7, 0.45].map((offset, j) => ({
      start,
      offset,
      origin: start + 3 + 18 * j,
      s: start + 3 + 18 * j,
      speed: 4 + 0.45 * j,
      angle: 0,
      consumed: false,
      active: false
    }))
  )
}

export function lakeIceAt(s: number, offset: number) {
  const along = smooth(s, 465, lake.start + 12) * (1 - smooth(s, 796, lake.end))
  const across = 1 - smooth(Math.abs(offset), 17, 23)
  return along * across
}

// Keep the lake, rail crossing and all five take-offs on their original
// local grades. The extra relief is lost on the pitches between them.
const faceDrop = starlightCliffs.reduce((sum, c) => sum + c.drop + 3.2, 0)
const snowLength = starlightCliffs.reduce((sum, c) => sum - c.span, finishLine)
const grade = (445 - faceDrop - 0.16 * 92 - 12.8 + 27.5) / snowLength
export function baseHeight(s: number) {
  let y = 480 - grade * s - 0.16 * clamp(s, 0, 92) - 12.8 * smooth(s, 18, 54) + 27.5 * smooth(s, 504, 828)
  y += 18 * (1 - smooth(s, 0, 84)) + 19 * (1 - smooth(s, 174, 252)) + 23 * (1 - smooth(s, 317, 410))
  y += 28 * (1 - smooth(s, 1374, 1518)) + 32 * (1 - smooth(s, 1536, 1748))
  for (const c of starlightCliffs) {
    const d = s - c.s
    if (d < -18) break
    if (d > c.span + 12) {
      y -= c.drop + 3.2 - grade * c.span
      continue
    }
    const approach = smooth(d, -18, 0)
    y += 1.8 * approach * (1 - smooth(d, 5, c.span - 14))
    y += grade * clamp(d, 0, c.span) - c.drop * smooth(d, 0, 5)
    y -= 3.2 * smooth(d, c.span - 14, c.span + 12)
  }
  return y
}

export function gorgeDepth(s: number, off: number) {
  for (const c of starlightCliffs) {
    const d = s - c.s
    if (d < 0) break
    if (d > c.span) continue
    const side = smooth(Math.abs(off), 22, 46)
    return (c.kind === 'rail' ? 49 : 32) * side * smooth(d, 1, 13) * (1 - smooth(d, c.span - 21, c.span))
  }
  return 0
}

export function groundY(s: number, worldX: number) {
  const off = worldX - trackCenter(s)
  const half = trackHalf(s)
  const absOff = Math.abs(off)
  const base = baseHeight(s)
  // Soft snowbanks outside trackHalf keep players naturally guided into the valley.
  // Only the immediate shoulder banks up. Extending a power function to
  // the far edge raises a 400-metre wall and hides the entire mountain.
  const margin = absOff - half
  const bank = 2.4 * smooth(margin, 0, 9) + 3.7 * smooth(margin, 6, 26)
  const canyon =
    -32 *
    smooth(s, breakaway.start - 9, breakaway.start + 10) *
    (1 - smooth(s, breakaway.end - 10, breakaway.end + 9)) *
    smooth(absOff, 15.42, 17.8) *
    (1 - smooth(absOff, 18, 36))
  // Subtle halfpipe bowl curve during the aurora lantern corridor!
  const auroraCurve = smooth(s, 1390, 1490) * (1 - smooth(s, 1898, 1975)) * 1.95 * smooth(absOff, 7, half)
  let ramp = 0
  for (const j of scenicJumps) {
    if (s >= j.s - j.length && s <= j.s + 3 && off >= j.minOff - 2 && off <= j.maxOff + 2) {
      const edge = smooth(off, j.minOff - 2, j.minOff) * (1 - smooth(off, j.maxOff, j.maxOff + 2))
      const rise = clamp((s - (j.s - j.length)) / j.length, 0, 1) ** 2 * (1 - smooth(s, j.s, j.s + 3))
      ramp = Math.max(ramp, j.height * rise * edge)
    }
  }
  const ripple = 0.14 * Math.sin(s * 0.12 + off * 0.25) * (1 - lakeIceAt(s, off))
  const hill =
    absOff > 34 ? 6.5 * Math.sin(worldX * 0.04 + s * 0.03) * smooth(absOff, 34, 46) + 0.16 * (absOff - 34) : 0
  const ridgeSide = 48 * smooth(absOff, 15.8, 44) * (1 - smooth(s, 75, 141))
  const snow = base + bank + canyon + auroraCurve + ramp + ripple + hill - gorgeDepth(s, off) - ridgeSide
  if (s < railStart - 10 || s > trainCrossing.turn + 10 || margin <= 0) return snow
  // Cut the actual surface, including the distant hillside. Leave the
  // skier's piste untouched and feather the cut into the outer bank.
  const cut =
    smooth(s, railStart - 10, railStart - 3) *
    (1 - smooth(s, trainCrossing.turn, trainCrossing.turn + 10)) *
    (1 - smooth(Math.abs(worldX - trainCrossing.x), 4.3, 8)) *
    smooth(margin, 0, 1.35)
  return snow - Math.max(0, snow - (railHeight(s) - 2.5)) * cut
}

// Both rows offer a turn. After the first light, the other bib goes next.
export const auroraRings = [1452, 1518, 1584, 1650, 1716, 1782, 1834]
export const ringOffset = 7.6
export const ringRadius = 2.8

// Partner Star Gates: passing your color gate unlocks a golden boost lane + jump for your partner!
export interface StarGate {
  id: number
  s: number
  offset: number
  half: number
  side: 1 | -1 // 1 = Blue (Chuan), -1 = Orange (Xiaoman)
  boostStart: number
  boostEnd: number
  boostSide: 1 | -1
}

export const starGates: StarGate[] = [
  {
    id: 0,
    s: 675,
    offset: -10,
    half: 3.5,
    side: 1,
    boostStart: 687,
    boostEnd: 766,
    boostSide: -1
  },
  {
    id: 1,
    s: 675,
    offset: 10,
    half: 3.5,
    side: -1,
    boostStart: 687,
    boostEnd: 766,
    boostSide: 1
  },
  {
    id: 2,
    s: 1072,
    offset: -9.5,
    half: 3.25,
    side: 1,
    boostStart: 1080,
    boostEnd: 1210,
    boostSide: -1
  },
  {
    id: 3,
    s: 1072,
    offset: 9.5,
    half: 3.25,
    side: -1,
    boostStart: 1080,
    boostEnd: 1210,
    boostSide: 1
  }
]

// Scenic lights lining the 5 vistas — swept alight by the players' blue-orange ribbon!
export type LampKind = 'village' | 'crystal' | 'banner' | 'aurora' | 'plaza'
export interface ScenicLamp {
  id: number
  s: number
  offset: number
  x: number
  z: number
  y: number
  kind: LampKind
}

export function buildScenicLamps(): ScenicLamp[] {
  const list: ScenicLamp[] = []
  let id = 0
  const add = (s: number, offset: number, kind: LampKind) => {
    const x = trackCenter(s) + offset
    const z = -s
    const y = groundY(s, x)
    list.push({ id: id++, s, offset, x, z, y, kind })
  }

  // Act 1: Snowman Village warm posts (starts right in front of spawn at s = 38m so players understand in 2 seconds!)
  for (let i = 0; i < 10; i++) {
    const s = i < 2 ? 38 + 34 * i : 174 + (i - 2) * 34
    const sway = (i % 2 ? 1 : -1) * (3.5 + (i % 3) * 1.4)
    add(s, sway, 'village')
  }

  // Act 2: Frozen Lake crystal chimes (sweeping arcs across the wide mirror ice!)
  for (let i = 0; i < 12; i++) {
    const s = 519 + i * 28
    const arc = Math.sin(i * 0.72) * 10.5
    add(s, arc, 'crystal')
  }

  // Act 3: Clocktower & Train Canyon lanterns
  for (let i = 0; i < 10; i++) {
    const s = 922 + i * 35
    const off = i === 6 ? -5 : i % 2 ? 5.2 : -5.2
    add(s, off, 'banner')
  }

  // Act 4: Emerald Aurora Corridor (wide S-wave of glowing star lanterns!)
  for (let i = 0; i < 14; i++) {
    const s = 1385 + i * 35
    const off = Math.sin(i * 0.85) * 9.8
    add(s, off, 'aurora')
  }

  // Act 5: Finish Starlight Plaza finale archway lights
  for (let i = 0; i < 6; i++) {
    const s = 2004 + i * 18
    add(s, (i % 2 ? 1 : -1) * 6.5, 'plaza')
  }
  return list
}

// Procedural scenery placements (cabins, snowmen, clocktower, trees, hot-air balloons).
export interface CabinSpot {
  x: number
  z: number
  y: number
  w: number
  d: number
  h: number
  color: number
  yaw: number
}
export interface TreeSpot {
  x: number
  z: number
  y: number
  size: number
}

export function buildSceneryLayout() {
  const rng = random(202612)
  const cabins: CabinSpot[] = []
  const snowmen: { x: number; z: number; y: number; yaw: number }[] = []
  const trees: TreeSpot[] = []

  const placeCabin = (
    s: number,
    side: number,
    dist: number,
    w: number,
    d: number,
    h: number,
    color: number
  ) => {
    const x = trackCenter(s) + side * (trackHalf(s) + dist)
    cabins.push({ x, z: -s, y: groundY(s, x) - 0.3, w, d, h, color, yaw: -side * 0.25 })
  }

  // Village cabins (Act 1)
  placeCabin(165, -1, 6, 8, 9, 4.2, 0xa8583c)
  placeCabin(177, 1, 7, 7, 8, 3.8, 0x89513d)
  placeCabin(207, -1, 7.5, 9, 8, 4.4, 0xb86442)
  placeCabin(223, 1, 6.5, 7.5, 8, 4.0, 0x7e4e3f)
  placeCabin(231, 1, 7, 7.5, 9, 3.9, 0x854e3c)
  placeCabin(286, -1, 8, 8.5, 9, 4.2, 0x995339)

  // Clocktower village cabins (Act 3)
  placeCabin(930, 1, 7, 8.5, 9, 4.4, 0xa15137)
  placeCabin(1074, -1, 8, 9, 8, 4.5, 0x865049)

  // Plaza cabins (Act 5)
  placeCabin(2040, -1, 6, 9, 9, 4.5, 0xb25f3f)
  placeCabin(2052, 1, 6, 8.5, 9, 4.3, 0x91533b)
  placeCabin(finishLine + 23, -1, 4, 8, 8, 4.1, 0x854e3c)
  placeCabin(finishLine + 27, 1, 4, 8, 8, 4.1, 0xa4573a)

  // Smiling snowmen greeting along the trail
  for (const [s, off] of [
    [171, -6.2],
    [184, 8.4],
    [164, -9.2],
    [925, 9.5],
    [2012, -11],
    [2012, 11]
  ]) {
    const x = trackCenter(s) + off
    snowmen.push({ x, z: -s, y: groundY(s, x), yaw: off > 0 ? -0.45 : 0.45 })
  }

  // Framing spruce forest lining both banks of the valley (never blocking the piste!).
  for (let s = -20; s <= courseLength + 60; s += 5.5) {
    const c = trackCenter(s)
    const half = trackHalf(s)
    const isLake = s > lake.start + 30 && s < lake.end - 40
    const isBridge = Math.abs(s - trainCrossing.s) < 18 || (s > breakaway.start && s < breakaway.end)
    if (isBridge || s < 163 || inFlightLane(s) || (s > iceCave.start - 9 && s < iceCave.end + 6)) continue
    for (const side of [-1, 1]) {
      const count = isLake ? 2 : 3
      for (let k = 0; k < count; k++) {
        const margin = (isLake ? 4.5 : 2.8) + k * 7.5 + rng() * 5.5
        const x = c + side * (half + margin)
        const z = -(s + (rng() - 0.5) * 4.5)
        if (inFlightLane(-z)) continue
        if (cabins.some((h) => Math.abs(h.x - x) < h.w * 0.7 + 3.5 && Math.abs(h.z - z) < h.d * 0.7 + 3.5))
          continue
        const size = 9.5 + rng() * 11
        // The widest spruce crown can rotate almost half its height
        // towards the rail. Reserve that space, not just the trunk.
        if (
          -z >= railStart - 12 &&
          -z <= trainCrossing.turn &&
          Math.abs(x - trainCrossing.x) < 3.4 + size * 0.48
        )
          continue
        trees.push({ x, z, y: groundY(-z, x), size })
      }
    }
  }

  const clockSpot = {
    x: trackCenter(towerS) - 21.8,
    z: -towerS,
    y: baseHeight(towerS) + 0.1
  }

  return { cabins, snowmen, trees, clockSpot }
}

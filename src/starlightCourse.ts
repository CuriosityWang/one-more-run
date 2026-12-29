import { clamp, random, smooth } from './course.ts'

// A two-kilometre downhill with a short runout beyond the timing line.
// Five seamless vistas from golden sunset village → frozen deer lake →
// clocktower & steam-train canyon → emerald aurora lantern corridor → starlight plaza.
export const finishLine = 2100
export const courseLength = finishLine + 55
export const villageStart = { s: 8, offset: 3.25 }
export const lake = { start: 390, end: 880 }
export const aurora = { start: 1400, end: 1945 }
export const forestGate = 1642
export const snowBarrier = 1300
export const slingLead = 50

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
  const lakeWide = 9.5 * smooth(s, 397, 485) * (1 - smooth(s, 790, 874))
  const auroraWide = 4.5 * smooth(s, 1440, 1528) * (1 - smooth(s, 1886, 1968))
  const plazaWide = 7 * smooth(s, 1978, 2080)
  const railBank = 2.05 * smooth(s, 1114, 1156) * (1 - smooth(s, snowBarrier, 1352))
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
  { s: 726, length: 20, height: 2.35, minOff: -17, maxOff: -2, boostOnly: 1 },
  { s: 726, length: 20, height: 2.35, minOff: 2, maxOff: 17, boostOnly: 0 },
  // Low kickers keep the middle lane open under the crystal bridges.
  { s: 1082, length: 16, height: 1.25, minOff: -5, maxOff: 4 },
  { s: 1556, length: 15, height: 1.4, minOff: -4, maxOff: 6 },
  { s: 1770, length: 22, height: 2.3, minOff: -5, maxOff: 16 }
]

// The whole 34 m train fits inside either gallery. All distances are
// downhill metres, before the grade is applied to the train and rails.
export const trainCrossing = { s: 1222, x: 7.4, emerge: 1084, enter: 1292, tunnel: 40 }
export const railStart = trainCrossing.emerge - trainCrossing.tunnel
export const railEnd = trainCrossing.enter + trainCrossing.tunnel
// Keep the same seam on every chunk. A single 12 m triangle on the
// right bank would bridge over the cutting at the uphill portal.
export const slopeOffsets = [
  -115,
  -72,
  -46,
  -34,
  ...Array.from({ length: 57 }, (_, i) => (i - 28) * 1.15),
  ...Array.from({ length: 9 }, (_, i) => 34 + i * 1.5),
  72,
  115
]
export const slopeStep = 2.5
export const railGrade = 0.155
export const railHeight = (s: number) => 230.5 - 0.138 * trainCrossing.s - railGrade * (s - trainCrossing.s)
export const trainSteam = (s: number) =>
  smooth(s, trainCrossing.emerge, trainCrossing.emerge + 9) *
  (1 - smooth(s, trainCrossing.enter - 13, trainCrossing.enter - 3))
export const canyonRoof = { start: 1092, end: 1278, offset: 9.4, nodes: [1166, 1195, 1224, 1254] }
export const skyways = [
  { start: 306, end: 426, offset: -9.4, nodes: [338, 353, 368, 383, 398, 413] },
  canyonRoof,
  { start: 1568, end: 1810, offset: -11.6, nodes: [1628, 1709, 1792] }
]
export const ramps = [
  { s: 535, offset: -13.3 },
  { s: 600, offset: 0 },
  { s: 693, offset: 13.3 }
]
export const breakaway = { start: 914, end: 1054, size: 5, count: 28 }
// The middle span has already lost its outside shoulders. These are
// visible openings; intact plates still wait 1.4 s after the leader.
export function bridgeHalf(s: number) {
  return 15.48 - 7.68 * smooth(s, 918, 967) * (1 - smooth(s, 992, 1046))
}
export function bridgeTile(s: number) {
  return Math.floor((s - breakaway.start) / breakaway.size)
}

export function skyOffset(i: number, s: number) {
  const way = skyways[i]
  const lane = way.offset + 1.35 * Math.sin((s - way.start) * 0.053)
  return i === 1
    ? lane +
        (trainCrossing.x - trackCenter(s) - lane) *
          smooth(s, 1145, 1186) *
          (1 - smooth(s, 1230, canyonRoof.end))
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

export const rollingSlopes = [120]
export function buildRollers() {
  return rollingSlopes.flatMap((start) =>
    [-7, 6.7, 0.45].map((offset, j) => ({
      start,
      offset,
      origin: start + 3 + 21 * j,
      s: start + 3 + 21 * j,
      speed: 4 + 0.45 * j,
      angle: 0,
      consumed: false,
      active: false
    }))
  )
}

export function lakeIceAt(s: number, offset: number) {
  const along = smooth(s, 405, 474) * (1 - smooth(s, 796, 862))
  const across = 1 - smooth(Math.abs(offset), 17, 23)
  return along * across
}

export function baseHeight(s: number) {
  // Retain the downhill grade through the longer approaches.
  const drop = -0.138 * s
  // Gentle flat shelf over the frozen lake and finish plaza.
  const lakeShelf = 4.2 * smooth(s, 413, 576) * (1 - smooth(s, 770, 907))
  const canyonDip = -5.5 * smooth(s, 1157, trainCrossing.s) * (1 - smooth(s, 1259, 1342))
  const plazaFlat = 5.5 * smooth(s, 1990, 2135)
  const wave = 1.15 * Math.sin(s * 0.01595) + 0.55 * Math.cos(s * 0.0355)
  return 230 + drop + lakeShelf + canyonDip + plazaFlat + wave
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
  const auroraCurve = smooth(s, 1440, 1528) * (1 - smooth(s, 1898, 1975)) * 1.95 * smooth(absOff, 7, half)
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
  const snow = base + bank + canyon + auroraCurve + ramp + ripple + hill
  if (s < railStart - 10 || s > railEnd + 10 || margin <= 0) return snow
  // Cut the actual surface, including the distant hillside. Leave the
  // skier's piste untouched and feather the cut into the outer bank.
  const cut =
    smooth(s, railStart - 10, railStart - 3) *
    (1 - smooth(s, railEnd + 3, railEnd + 10)) *
    (1 - smooth(Math.abs(worldX - trainCrossing.x), 4.3, 8)) *
    smooth(margin, 0, 1.35)
  return snow - Math.max(0, snow - (railHeight(s) - 1.1)) * cut
}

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
  label: string
}

export const starGates: StarGate[] = [
  {
    id: 0,
    s: 651,
    offset: -8.5,
    half: 5.5,
    side: 1,
    boostStart: 664,
    boostEnd: 748,
    boostSide: -1,
    label: '小满，接着！'
  },
  {
    id: 1,
    s: 651,
    offset: 8.5,
    half: 5.5,
    side: -1,
    boostStart: 664,
    boostEnd: 748,
    boostSide: 1,
    label: '阿川，接着！'
  },
  {
    id: 2,
    s: 1055,
    offset: -8,
    half: 5.5,
    side: 1,
    boostStart: 1068,
    boostEnd: 1210,
    boostSide: -1,
    label: '快看，火车！'
  },
  {
    id: 3,
    s: 1055,
    offset: 8,
    half: 5.5,
    side: -1,
    boostStart: 1068,
    boostEnd: 1210,
    boostSide: 1,
    label: '轮到你飞了！'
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
    const s = 38 + i * 34
    const sway = (i % 2 ? 1 : -1) * (3.5 + (i % 3) * 1.4)
    add(s, sway, 'village')
  }

  // Act 2: Frozen Lake crystal chimes (sweeping arcs across the wide mirror ice!)
  for (let i = 0; i < 12; i++) {
    const s = 425 + i * 37
    const arc = Math.sin(i * 0.72) * 10.5
    add(s, arc, 'crystal')
  }

  // Act 3: Clocktower & Train Canyon lanterns
  for (let i = 0; i < 10; i++) {
    const s = 906 + i * 48
    const off = i === 6 ? -5 : i % 2 ? 5.2 : -5.2
    add(s, off, 'banner')
  }

  // Act 4: Emerald Aurora Corridor (wide S-wave of glowing star lanterns!)
  for (let i = 0; i < 14; i++) {
    const s = 1435 + i * 37
    const off = Math.sin(i * 0.85) * 9.8
    add(s, off, 'aurora')
  }

  // Act 5: Finish Starlight Plaza finale archway lights
  for (let i = 0; i < 6; i++) {
    const s = 1970 + i * 23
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
  placeCabin(48, -1, 6, 8, 9, 4.2, 0xa8583c)
  placeCabin(84, 1, 7, 7, 8, 3.8, 0x89513d)
  placeCabin(136, -1, 7.5, 9, 8, 4.4, 0xb86442)
  placeCabin(182, 1, 6.5, 7.5, 8, 4.0, 0x7e4e3f)
  placeCabin(231, 1, 7, 7.5, 9, 3.9, 0x854e3c)
  placeCabin(286, -1, 8, 8.5, 9, 4.2, 0x995339)

  // Clocktower village cabins (Act 3)
  placeCabin(883, 1, 7, 8.5, 9, 4.4, 0xa15137)
  placeCabin(1074, -1, 8, 9, 8, 4.5, 0x865049)

  // Plaza cabins (Act 5)
  placeCabin(2040, -1, 6, 9, 9, 4.5, 0xb25f3f)
  placeCabin(2052, 1, 6, 8.5, 9, 4.3, 0x91533b)
  placeCabin(finishLine + 23, -1, 4, 8, 8, 4.1, 0x854e3c)
  placeCabin(finishLine + 27, 1, 4, 8, 8, 4.1, 0xa4573a)

  // Smiling snowmen greeting along the trail
  for (const [s, off] of [
    [24, -6.2],
    [66, 8.4],
    [164, -9.2],
    [890, 9.5],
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
    if (isBridge) continue
    for (const side of [-1, 1]) {
      const count = isLake ? 2 : 3
      for (let k = 0; k < count; k++) {
        const margin = (isLake ? 4.5 : 2.8) + k * 7.5 + rng() * 5.5
        const x = c + side * (half + margin)
        const z = -(s + (rng() - 0.5) * 4.5)
        if (s >= 1025 && s <= 1380 && Math.abs(x - trainCrossing.x) < 5.5) continue
        if (cabins.some((h) => Math.abs(h.x - x) < h.w * 0.7 + 3.5 && Math.abs(h.z - z) < h.d * 0.7 + 3.5))
          continue
        const size = 9.5 + rng() * 11
        // The widest spruce crown can rotate almost half its height
        // towards the rail. Reserve that space, not just the trunk.
        if (-z >= railStart - 12 && -z <= railEnd + 12 && Math.abs(x - trainCrossing.x) < 3.4 + size * 0.48)
          continue
        trees.push({ x, z, y: groundY(-z, x), size })
      }
    }
  }

  const clockSpot = {
    x: trackCenter(894) - trackHalf(894) - 5.5,
    z: -894,
    y: groundY(894, trackCenter(894) - trackHalf(894) - 5.5)
  }

  return { cabins, snowmen, trees, clockSpot }
}

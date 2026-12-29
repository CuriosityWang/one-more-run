import { clamp, random, smooth } from './course.ts'

// Linear 1580m scenic two-player downhill: "Starlight Descent".
// Five seamless vistas from golden sunset village → frozen deer lake →
// clocktower & steam-train canyon → emerald aurora lantern corridor → starlight plaza.
export const courseLength = 1580
export const villageStart = { s: 8, offset: 3.25 }
export const finishLine = 1525

export interface ScenicAct {
  name: string
  start: number
  end: number
}

export const scenicActs: ScenicAct[] = [
  { name: '雪人村薄暮', start: 0, end: 280 },
  { name: '蓝冰湖与鹿林', start: 280, end: 640 },
  { name: '钟楼与列车峡谷', start: 640, end: 1020 },
  { name: '极光星夜灯廊', start: 1020, end: 1420 },
  { name: '山脚星光广场', start: 1420, end: courseLength }
]

export function actAt(s: number) {
  for (let i = scenicActs.length - 1; i >= 0; i--) {
    if (s >= scenicActs[i].start) return scenicActs[i]
  }
  return scenicActs[0]
}

// Gentle sweeping S-curves so each bend reveals the next landmark.
export function trackCenter(s: number) {
  const c1 = 22 * Math.sin(s * 0.0058)
  const c2 = 13 * Math.sin(s * 0.0124 + 0.7)
  // Straighten nicely through the frozen lake, railway canyon & finish plaza.
  const straight =
    1 -
    0.55 * smooth(s, 310, 380) * (1 - smooth(s, 540, 610)) -
    0.7 * smooth(s, 790, 840) * (1 - smooth(s, 910, 970)) -
    0.85 * smooth(s, 1440, 1500)
  return (c1 + c2) * clamp(straight, 0.12, 1)
}

export function trackSlopeX(s: number) {
  return (trackCenter(s + 1) - trackCenter(s - 1)) * 0.5
}

// Generous playable width: wide enough for a sweeping 14m ribbon without feeling lost.
export function trackHalf(s: number) {
  const lakeWide = 9.5 * smooth(s, 290, 355) * (1 - smooth(s, 575, 635))
  const auroraWide = 4.5 * smooth(s, 1050, 1110) * (1 - smooth(s, 1370, 1430))
  const plazaWide = 7 * smooth(s, 1440, 1510)
  const railBank = 2.05 * smooth(s, 810, 840) * (1 - smooth(s, 943, 981))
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
  { s: 218, length: 18, height: 1.9, minOff: -12, maxOff: 12 },
  // 2. Lake partner-unlocked golden ramps (left for Blue, right for Orange)
  { s: 528, length: 20, height: 2.35, minOff: -17, maxOff: -2, boostOnly: 1 },
  { s: 528, length: 20, height: 2.35, minOff: 2, maxOff: 17, boostOnly: 0 },
  // Low kickers keep the middle lane open under the crystal bridges.
  { s: 783, length: 16, height: 1.25, minOff: -5, maxOff: 4 },
  { s: 1127, length: 15, height: 1.4, minOff: -4, maxOff: 6 },
  { s: 1285, length: 22, height: 2.3, minOff: -5, maxOff: 16 }
]

export const trainCrossing = { s: 888, x: 7.4 }
export const railHeight = (s: number) => 113.3 - 0.162 * (s - 855)
export const canyonRoof = { start: 795, end: 925, offset: 9.4, nodes: [848, 868, 889, 910] }
export const skyways = [
  { start: 225, end: 310, offset: -9.4, nodes: [248, 259, 270, 281, 292, 303] },
  canyonRoof,
  { start: 1140, end: 1310, offset: -11.6, nodes: [1185, 1241, 1297] }
]
export const ramps = [
  { s: 389, offset: -13.3 },
  { s: 437, offset: 0 },
  { s: 507, offset: 13.3 }
]
export const breakaway = { start: 665, end: 765, size: 5, count: 20 }
// The middle span has already lost its outside shoulders. These are
// visible openings; intact plates still wait 1.4 s after the leader.
export function bridgeHalf(s: number) {
  return 15.48 - 7.68 * smooth(s, 668, 704) * (1 - smooth(s, 724, 761))
}
export function bridgeTile(s: number) {
  return Math.floor((s - breakaway.start) / breakaway.size)
}

export function skyOffset(i: number, s: number) {
  const way = skyways[i]
  const lane = way.offset + 1.35 * Math.sin((s - way.start) * 0.053)
  return i === 1
    ? lane + (trainCrossing.x - trackCenter(s) - lane) * smooth(s, 833, 862) * (1 - smooth(s, 893, 925))
    : lane
}

export function skyHeight(i: number, s: number) {
  const d = s - skyways[i].start
  // All three decks clear the natural takeoff arcs beneath them.
  const rise =
    i === 0
      ? 0.58 * Math.cos(((d - 1) * Math.PI) / 5.5)
      : i === 1
        ? 0.86 * Math.cos((d * Math.PI) / 65)
        : 1.12 * Math.sin((d * 6 * Math.PI) / 170)
  return baseHeight(s) + 10.35 + rise
}

export const rollingSlopes = [120, 1040]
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
  const along = smooth(s, 295, 345) * (1 - smooth(s, 580, 625))
  const across = 1 - smooth(Math.abs(offset), 17, 23)
  return along * across
}

export function baseHeight(s: number) {
  // Continuous comfortable downhill drop (~215m vertical across 1580m).
  const drop = -0.138 * s
  // Gentle flat shelf over the frozen lake and finish plaza.
  const lakeShelf = 4.2 * smooth(s, 300, 420) * (1 - smooth(s, 560, 660))
  const canyonDip = -5.5 * smooth(s, 840, 888) * (1 - smooth(s, 915, 975))
  const plazaFlat = 5.5 * smooth(s, 1450, 1560)
  const wave = 1.15 * Math.sin(s * 0.022) + 0.55 * Math.cos(s * 0.049)
  return 230 + drop + lakeShelf + canyonDip + plazaFlat + wave
}

export function groundY(s: number, worldX: number) {
  const off = worldX - trackCenter(s)
  const half = trackHalf(s)
  const absOff = Math.abs(off)
  const base = baseHeight(s)
  // Soft snowbanks outside trackHalf keep players naturally guided into the valley.
  const rail =
    smooth(s, 745, 779) * (1 - smooth(s, 980, 1002)) * (1 - smooth(Math.abs(worldX - trainCrossing.x), 3, 7))
  // Only the immediate shoulder banks up. Extending a power function to
  // the far edge raises a 400-metre wall and hides the entire mountain.
  const margin = absOff - half
  const bank = (1 - rail) * (2.4 * smooth(margin, 0, 9) + 3.7 * smooth(margin, 6, 26))
  const canyon =
    -32 *
    smooth(s, 657, 675) *
    (1 - smooth(s, 755, 774)) *
    smooth(absOff, 15.42, 17.8) *
    (1 - smooth(absOff, 18, 36))
  // Subtle halfpipe bowl curve during the aurora lantern corridor!
  const auroraCurve = smooth(s, 1050, 1110) * (1 - smooth(s, 1380, 1435)) * 1.95 * smooth(absOff, 7, half)
  let ramp = 0
  for (const j of scenicJumps) {
    if (s >= j.s - j.length && s <= j.s + 3 && off >= j.minOff - 2 && off <= j.maxOff + 2) {
      const edge = smooth(off, j.minOff - 2, j.minOff) * (1 - smooth(off, j.maxOff, j.maxOff + 2))
      const rise = clamp((s - (j.s - j.length)) / j.length, 0, 1) ** 2 * (1 - smooth(s, j.s, j.s + 3))
      ramp = Math.max(ramp, j.height * rise * edge)
    }
  }
  const ripple = 0.14 * Math.sin(s * 0.12 + off * 0.25) * (1 - lakeIceAt(s, off))
  return base + bank + canyon + auroraCurve + ramp + ripple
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
    s: 455,
    offset: -8.5,
    half: 5.5,
    side: 1,
    boostStart: 465,
    boostEnd: 545,
    boostSide: -1,
    label: '小满，接着！'
  },
  {
    id: 1,
    s: 455,
    offset: 8.5,
    half: 5.5,
    side: -1,
    boostStart: 465,
    boostEnd: 545,
    boostSide: 1,
    label: '阿川，接着！'
  },
  {
    id: 2,
    s: 762,
    offset: -8,
    half: 5.5,
    side: 1,
    boostStart: 774,
    boostEnd: 882,
    boostSide: -1,
    label: '快看，火车！'
  },
  {
    id: 3,
    s: 762,
    offset: 8,
    half: 5.5,
    side: -1,
    boostStart: 774,
    boostEnd: 882,
    boostSide: 1,
    label: '轮到你飞了！'
  }
]

// 52 scenic lights lining the 5 vistas — swept alight by the players' blue-orange ribbon!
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
    const s = 38 + i * 24
    const sway = (i % 2 ? 1 : -1) * (3.5 + (i % 3) * 1.4)
    add(s, sway, 'village')
  }

  // Act 2: Frozen Lake crystal chimes (sweeping arcs across the wide mirror ice!)
  for (let i = 0; i < 12; i++) {
    const s = 315 + i * 26
    const arc = Math.sin(i * 0.72) * 10.5
    add(s, arc, 'crystal')
  }

  // Act 3: Clocktower & Train Canyon lanterns
  for (let i = 0; i < 10; i++) {
    const s = 660 + i * 33
    const off = i === 6 ? -5 : i % 2 ? 5.2 : -5.2
    add(s, off, 'banner')
  }

  // Act 4: Emerald Aurora Corridor (wide S-wave of glowing star lanterns!)
  for (let i = 0; i < 14; i++) {
    const s = 1045 + i * 26
    const off = Math.sin(i * 0.85) * 9.8
    add(s, off, 'aurora')
  }

  // Act 5: Finish Starlight Plaza finale archway lights
  for (let i = 0; i < 6; i++) {
    const s = 1435 + i * 15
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
  placeCabin(246, -1, 8, 8.5, 9, 4.2, 0x995339)

  // Clocktower village cabins (Act 3)
  placeCabin(645, 1, 7, 8.5, 9, 4.4, 0xa15137)
  placeCabin(775, -1, 8, 9, 8, 4.5, 0x865049)

  // Plaza cabins (Act 5)
  placeCabin(1485, -1, 6, 9, 9, 4.5, 0xb25f3f)
  placeCabin(1495, 1, 6, 8.5, 9, 4.3, 0x91533b)
  placeCabin(1548, -1, 4, 8, 8, 4.1, 0x854e3c)
  placeCabin(1552, 1, 4, 8, 8, 4.1, 0xa4573a)

  // Smiling snowmen greeting along the trail
  for (const [s, off] of [
    [24, -6.2],
    [66, 8.4],
    [164, -9.2],
    [695, 9.5],
    [1465, -11],
    [1465, 11]
  ]) {
    const x = trackCenter(s) + off
    snowmen.push({ x, z: -s, y: groundY(s, x), yaw: off > 0 ? -0.45 : 0.45 })
  }

  // Framing spruce forest lining both banks of the 1580m valley (never blocking the piste!).
  for (let s = -20; s <= courseLength + 60; s += 5.5) {
    const c = trackCenter(s)
    const half = trackHalf(s)
    const isLake = s > 305 && s < 610
    const isBridge = Math.abs(s - trainCrossing.s) < 18 || (s > 664 && s < 764)
    if (isBridge) continue
    for (const side of [-1, 1]) {
      const count = isLake ? 2 : 3
      for (let k = 0; k < count; k++) {
        const margin = (isLake ? 4.5 : 2.8) + k * 7.5 + rng() * 5.5
        const x = c + side * (half + margin)
        const z = -(s + (rng() - 0.5) * 4.5)
        if (s >= 748 && s <= 1000 && Math.abs(x - trainCrossing.x) < 5.5) continue
        if (cabins.some((h) => Math.abs(h.x - x) < h.w * 0.7 + 3.5 && Math.abs(h.z - z) < h.d * 0.7 + 3.5))
          continue
        trees.push({ x, z, y: groundY(-z, x), size: 9.5 + rng() * 11 })
      }
    }
  }

  const clockSpot = {
    x: trackCenter(650) - trackHalf(650) - 5.5,
    z: -650,
    y: groundY(650, trackCenter(650) - trackHalf(650) - 5.5)
  }

  return { cabins, snowmen, trees, clockSpot }
}

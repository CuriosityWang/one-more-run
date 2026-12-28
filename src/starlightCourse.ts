import { clamp, random, smooth } from './course.ts'

// Linear 1580m scenic two-player downhill: "Starlight Descent".
// Five seamless vistas from golden sunset village → frozen deer lake →
// clocktower & steam-train canyon → emerald aurora lantern corridor → starlight plaza.
export const courseLength = 1580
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
  return 15.5 + lakeWide + auroraWide + plazaWide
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
  // 3. Canyon roof kicker (left side leads onto chalet snow roof over the train)
  { s: 822, length: 18, height: 2.1, minOff: -12, maxOff: 1.5 },
  // 4. Aurora starlight big air
  { s: 1285, length: 22, height: 2.65, minOff: -16, maxOff: 16 }
]

// Chalet roof deck overlooking the red steam train at s = 886.
export const canyonRoof = { start: 836, end: 878, minOff: -12.5, maxOff: 1.8 }
export const trainCrossing = { s: 888, deckOffset: 5.4 }

export function overCanyonRoof(s: number, offset: number) {
  return s >= canyonRoof.start && s <= canyonRoof.end && offset >= canyonRoof.minOff && offset <= canyonRoof.maxOff
}

export function roofSurfaceY(s: number, offset: number) {
  const base = baseHeight(canyonRoof.start)
  const u = clamp((s - canyonRoof.start) / (canyonRoof.end - canyonRoof.start), 0, 1)
  const lip = 1.45 * clamp((s - (canyonRoof.end - 8)) / 8, 0, 1) ** 2
  const ridge = Math.abs(offset - (canyonRoof.minOff + canyonRoof.maxOff) * 0.5)
  return base + 4.8 - u * 4.2 - ridge * 0.08 + lip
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
  const bank = 0.24 * Math.max(0, absOff - half) ** 1.62
  // Subtle halfpipe bowl curve during the aurora lantern corridor!
  const auroraCurve =
    smooth(s, 1050, 1110) *
    (1 - smooth(s, 1380, 1435)) *
    1.95 *
    smooth(absOff, 7, half)
  let ramp = 0
  for (const j of scenicJumps) {
    if (s >= j.s - j.length && s <= j.s + 3 && off >= j.minOff - 2 && off <= j.maxOff + 2) {
      const edge =
        smooth(off, j.minOff - 2, j.minOff) * (1 - smooth(off, j.maxOff, j.maxOff + 2))
      const rise = clamp((s - (j.s - j.length)) / j.length, 0, 1) ** 2 * (1 - smooth(s, j.s, j.s + 3))
      ramp = Math.max(ramp, j.height * rise * edge)
    }
  }
  const ripple = 0.14 * Math.sin(s * 0.12 + off * 0.25) * (1 - lakeIceAt(s, off))
  return base + bank + auroraCurve + ramp + ripple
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
    label: '阿川点亮了小满前方的冰湖金色跳台！'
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
    label: '小满点亮了阿川前方的冰湖金色跳台！'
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
    label: '阿川召唤了蒸汽列车与金色助滑道！'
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
    label: '小满点亮了木屋屋顶金色飞跃道！'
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
    const off = i === 6 ? -5 : (i % 2 ? 5.2 : -5.2)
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

  const placeCabin = (s: number, side: number, dist: number, w: number, d: number, h: number, color: number) => {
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
  placeCabin(676, 1, 7, 8.5, 9, 4.4, 0xa15137)
  placeCabin(724, -1, 8, 9, 8, 4.5, 0x865049)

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
    const isBridge = Math.abs(s - trainCrossing.s) < 20
    if (isBridge) continue
    for (const side of [-1, 1]) {
      const count = isLake ? 2 : 3
      for (let k = 0; k < count; k++) {
        const margin = (isLake ? 4.5 : 2.8) + k * 7.5 + rng() * 5.5
        const x = c + side * (half + margin)
        const z = -(s + (rng() - 0.5) * 4.5)
        if (cabins.some((h) => Math.abs(h.x - x) < h.w * 0.7 + 3.5 && Math.abs(h.z - z) < h.d * 0.7 + 3.5))
          continue
        trees.push({ x, z, y: groundY(-z, x), size: 9.5 + rng() * 11 })
      }
    }
  }

  const clockSpot = {
    x: trackCenter(690) - trackHalf(690) - 5.5,
    z: -690,
    y: groundY(690, trackCenter(690) - trackHalf(690) - 5.5)
  }

  return { cabins, snowmen, trees, clockSpot }
}

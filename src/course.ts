// s is distance down the fall line, x the lateral offset from the centre of the piste.
// Geometry, camera and physics sample the same cross-section.
export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function smooth(x: number, a: number, b: number) {
  const u = clamp((x - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}
export const damp = (a: number, b: number, rate: number, dt: number) => mix(a, b, 1 - Math.exp(-rate * dt))
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const downhill = { period: 260, grade: -0.252, tree: 135, tear: 9 }
export const section = (i: number) => (i === 4 ? 0 : i)
export const edge = 7.45
export const drift = (x: number) => Math.max(0, Math.abs(x) - edge) ** 1.42 * 0.175
// The trees in Sunset Ridge divide the piste into two navigable channels.
export const island = (s: number) => smooth(s, 295, 335) * (1 - smooth(s, 415, 450))
export const halfWidth = (s: number, i: number) => {
  if (i === 1) return edge + 4.1 * island(s)
  if (i === 2) return edge - 3.6 * smooth(s, 12, 55) * (1 - smooth(s, 453, 525))
  return edge
}
export const divider = (s: number) => 4.8 * island(s)
export const onBranch = (s: number, x: number, side: number) =>
  side * Math.max(side * x, divider(s) + 0.6 * island(s))
export const shoulder = (s: number, x: number, i: number) =>
  drift(i === 1 ? Math.sign(x) * Math.max(0, Math.abs(x) - 4.1 * island(s)) : x)

const bend = (s: number) => Math.sin(((s - 21) * Math.PI) / 58)
export function ravine(s: number, x: number) {
  const t = ((s % downhill.period) + downhill.period) % downhill.period
  return smooth(t, 1, 27) * (1 - smooth(t, 82, 147)) * (6.1 * smooth(-x, 9, 17) - 22 * smooth(x, 9.6, 36))
}
export function centre(s: number, i: number) {
  if (i === 0) {
    const bowls = 7.8 * Math.sin((s - 260) * 0.041) * smooth(s, 236, 302) * (1 - smooth(s, 411, 459))
    return bowls + 9.15 * (bend(s) * (1 - smooth(s, 228, 256)) + bend(s - 483) * smooth(s, 482, 510))
  }
  if (i === 1) {
    const sweeping = 9.7 * Math.sin(s * 0.018 + 0.71) + 3.75 * Math.sin(s * 0.034 + 0.6)
    return sweeping + 5.25 * island(s) * Math.sin((s - 326) * 0.054)
  }
  if (i === 3) {
    s = ((s % downhill.period) + downhill.period) % downhill.period
    const shoulder = smooth(s, 5, 29) * (1 - smooth(s, 88, 120))
    return (
      1.85 * Math.sin((s * 2 * Math.PI) / downhill.period) +
      6.1 * shoulder * Math.sin(((s - 12) * Math.PI) / 47)
    )
  }
  if (i === 2) return 9.4 * Math.cos(((s - 76) * Math.PI) / 116) + 2 * Math.sin(s * 0.033)
  const a = section(i)
  return (8 + a * 1.7) * Math.sin(s * 0.018 + a * 0.71) + 3.75 * Math.sin(s * 0.034 + a * 0.6)
}

// Each drop eases into a steep face, then flattens into a run-out.
const descents = [
  [
    [20, 94],
    [123, 178],
    [298, 381],
    [495, 567]
  ],
  [
    [18, 69],
    [228, 305],
    [509, 585],
    [688, 759],
    [865, 939]
  ],
  [
    [23, 94],
    [174, 261],
    [411, 453],
    [485, 588]
  ],
  [],
  [
    [42, 126],
    [232, 325],
    [426, 493],
    [643, 727]
  ]
]
const ramp = (d: number) => (d <= 0 ? 0 : d < 14 ? (d * d) / 28 : d - 7)
export function diveAt(s: number, i: number) {
  for (const [start, end] of descents[i])
    if (s > start && s < end + 14) return smooth(s, start, start + 14) * (1 - smooth(s, end, end + 14))
  return 0
}

// Keep the childhood creek and the last crossing at the same scale.
const creek = { kind: 'creek', drop: 6, span: 33, flight: 1.485, maxFlight: 1.59 } as const
const bridge = { kind: 'bridge', drop: 12, span: 53, flight: 2.035, maxFlight: 2.34 } as const
export const cliffs = [
  [{ ...creek, s: 465 }],
  [
    { ...bridge, s: 456 },
    { kind: 'rail', s: 790, drop: 20, span: 69, flight: 2.65, maxFlight: 2.94 }
  ],
  [],
  [],
  [
    { ...bridge, kind: 'cloud', s: 382, span: 44, flight: 1.98, maxFlight: 2.17 },
    { ...creek, s: 610 }
  ]
] as const

// The centre of the gully contains the crossing. Its sides fall away into the valley.
export function gorge(s: number, x: number, i: number) {
  for (const cliff of cliffs[i]) {
    const d = s - cliff.s
    if (d < 0 || d > cliff.span) continue
    const hollow = smooth(d, 2, 0.36 * cliff.span) * (1 - smooth(d, 0.61 * cliff.span, cliff.span))
    const side = { creek: 4, bridge: 17, rail: 34, cloud: 43 }[cliff.kind]
    return -hollow * ((cliff.kind === 'rail' ? 6 : 1.4) + smooth(Math.abs(x), 9.5, 26) * side)
  }
  return 0
}

export function height(s: number, i: number) {
  if (i === 3) {
    const q = ((s % downhill.period) + downhill.period) % downhill.period
    return (
      downhill.grade * s +
      0.34 * Math.cos((s * 6 * Math.PI) / downhill.period) -
      1.38 * smooth(q, 27, 60) * (1 - smooth(q, 69, 115))
    )
  }
  let y = -0.149 * s + 0.41 * Math.cos(s * 0.041 + section(i) * 0.6) + 0.14 * Math.cos(s * 0.081)
  for (const [start, end] of descents[i]) y -= 0.25 * (ramp(s - start) - ramp(s - end))
  for (const cliff of cliffs[i]) {
    const d = s - cliff.s
    // Flatten the valley floor before the steep landing. The lip itself breaks in four metres.
    y += 0.13 * (ramp(d + 14) - ramp(d - cliff.span + 10)) - cliff.drop * smooth(d, 0, 4)
  }
  if (i === 0 && s > 180 && s < 206) y += 0.72 * Math.sin((Math.PI * (s - 180)) / 13) ** 2
  return y
}
export const grade = (s: number, i: number) => (height(s + 1, i) - height(s - 1, i)) / 2

// The inside of each bend is hard, translucent ice. Beyond it the outer
// shoulder bulges into the normal skiing line.
export function iceLine(s: number) {
  if (s > 270 && s < 450) {
    const turn = Math.sin(((s - 294) * Math.PI) / 68)
    const power = smooth(s, 295, 318) * (1 - smooth(s, 414, 435))
    return { x: -3.7 * clamp(turn * 1.4, -1, 1), power: power * smooth(Math.abs(turn), 0.05, 0.76) }
  }
  const closing = s >= 450
  const shape = bend(closing ? s - 483 : s)
  const power = closing
    ? smooth(s, 494, 514) * (1 - smooth(s, 605, 623))
    : smooth(s, 19, 37) * (1 - smooth(s, 235, 253))
  return { x: -4.35 * clamp(shape * 1.37, -1, 1), power: power * smooth(Math.abs(shape), 0.05, 0.76) }
}
export function bendSurface(s: number, x: number) {
  const lane = iceLine(s)
  const d = Math.abs(x - lane.x)
  return { ice: lane.power * (1 - smooth(d, 2.52, 4.47)), powder: lane.power * smooth(d, 4.1, 7.9) }
}

export interface Jump {
  s: number
  x: number
  radius: number
  height: number
  runup: number
  flight?: number
}

// The two linked lips are close enough to carry speed from the first landing
// into the second takeoff. Broad run-ups keep both lines viable.
const birchJumps: Jump[] = [
  { s: 104, x: 0, radius: 15, height: 1.32, runup: 17, flight: 1.02 },
  { s: 232, x: 0, radius: 15, height: 1.02, runup: 15, flight: 0.88 },
  { s: 285, x: 0, radius: 15, height: 1.63, runup: 17, flight: 1.13 },
  { s: cliffs[0][0].s, x: 0, radius: 15, height: 1.4, runup: 17 }
]
export const sunsetJumps: Jump[] = [
  { s: 84, x: 4.26, radius: 3.12, height: 2.11, runup: 18 },
  { s: 207, x: -4.33, radius: 3.12, height: 2.46, runup: 19 },
  { s: 373, x: 8.1, radius: 3.25, height: 2.88, runup: 21 },
  { s: cliffs[1][0].s, x: 0, radius: 20, height: 1.7, runup: 19 },
  { s: 616, x: 0, radius: 16, height: 1.55, runup: 18, flight: 1.08 },
  { s: 682, x: 0, radius: 16, height: 2, runup: 20, flight: 1.38 },
  { s: cliffs[1][1].s, x: 0, radius: 19, height: 2.24, runup: 25 },
  { s: 962, x: 0, radius: 16, height: 1.86, runup: 19, flight: 1.27 }
]
const lanternHill = { x: 0, radius: 16, height: 0.84, runup: 15, flight: 0.76 }
export const nightJump = { ...lanternHill, s: 384 }
export const memoryJumps: Jump[] = [
  { ...lanternHill, s: 132 },
  { s: cliffs[4][0].s, x: 0, radius: 24, height: 2.05, runup: 19 },
  { s: cliffs[4][1].s, x: 0, radius: 15, height: 1.4, runup: 17 }
]
const lips: Jump[][] = [birchJumps, sunsetJumps, [nightJump], [], memoryJumps]
export const jumps = (i: number) => lips[i]
export function lipWeight(jump: Jump, x: number) {
  return 1 - smooth(Math.abs(x - jump.x), jump.radius * 0.61, jump.radius)
}
export function kicker(s: number, x: number, i: number) {
  for (const jump of jumps(i)) {
    const d = s - jump.s
    if (d < -jump.runup || d > 10) continue
    const u = 1 + d / jump.runup
    return lipWeight(jump, x) * jump.height * (d < 0 ? u * u : 1 - smooth(d, 0, 10))
  }
  return 0
}

export const forkPines = [
  { s: 349, x: -4.3 },
  { s: 409, x: 4.3 }
]
export const nightPosts = [140, 260, 480]
// Each trunk reaches in from one side. The cut end marks the edge of the safe lane.
export const timber = [
  { s: 82, side: -1, tip: 0.24 },
  { s: 202, side: 1, tip: -0.18 },
  { s: 322, side: -1, tip: 0.08 }
]
export const nightLine = (s: number) =>
  2.52 * Math.cos(((s - 82) * Math.PI) / 120) * (1 - smooth(s, 458, 543)) - 2.36 * smooth(s, 481, 541)

// The water narrows into the snow at both ends of the final bend.
export function nightWater(s: number, x: number) {
  if (s <= 528 || s >= 560) return 0
  const width = 2.2 * smooth(s, 528, 535) * (1 - smooth(s, 553, 560))
  return 1 - smooth(Math.abs(x), width - 0.85, width)
}

// Packed snow on the low road and on the last sweeping right turn.
export const lowRoad = (s: number) => -8.02 + 1.16 * Math.sin((s - 351) * 0.064)
export function sunsetLine(s: number, x: number) {
  const inside = island(s) * (1 - smooth(Math.abs(x - lowRoad(s)), 1.45, 3.3))
  const exit = smooth(s, 980, 1005) * (1 - smooth(s, 1041, 1065)) * (1 - smooth(Math.abs(x - 3.4), 2.45, 5.4))
  const approach = smooth(s, 902, 918) * (1 - smooth(s, 934, 945)) * (1 - smooth(Math.abs(x + 3.7), 2.2, 4.6))
  // Two shallow tracks through the chalets lead into the linked lips.
  const cottages = smooth(s, 518, 555) * (1 - smooth(s, 723, 769))
  const line = -3.35 + 6.7 * smooth(s, 615, 668)
  const arc = cottages * (1 - smooth(Math.abs(x - line), 1.6, 4.9))
  return inside + arc + approach * 0.68 + exit
}

export const deepSnow = (s: number, x: number) =>
  smooth(s, 961, 992) * (1 - smooth(s, 1036, 1058)) * smooth(-x, 0.2, 2.6)

// A buried limb crumbles when the sled hits it. The spray spreads towards the middle.
export const banks = [
  { s: 39, side: 1 },
  { s: 81, side: -1 }
]
export const sledLine = (s: number) =>
  4.23 * Math.sin(((s - 18) * Math.PI) / 42) * smooth(s, 14, 37) * (1 - smooth(s, 83, 113))
export function debrisCenter(side: number, age: number) {
  return side * (4.05 - 3.72 * smooth(age, 0, 0.66))
}
export function bankHeight(s: number, x: number, i: number) {
  if (i === 0) return bendSurface(s, x).powder * (0.21 + 0.071 * Math.sin(x * 1.8 + s * 0.45))
  if (i === 1) {
    const mound = 1.32 + 0.44 * Math.sin(s * 0.32 + x * 0.49) + 0.17 * Math.cos(s * 0.87 - x)
    return (
      deepSnow(s, x) * (0.13 + 0.055 * Math.sin(x * 2 + s * 0.5)) +
      mound * island(s) * (1 - smooth(Math.abs(x), divider(s) * 0.38, divider(s) + 0.3))
    )
  }
  if (i === 2) return 0.69 * smooth(Math.abs(x) - halfWidth(s, i), -0.37, 2.7)
  return 0
}
export function surface(s: number, x: number, i: number) {
  return height(s, i) + gorge(s, x, i) + shoulder(s, x, i) * 0.76 + bankHeight(s, x, i) + kicker(s, x, i)
}

// The overpass is a second contact surface. The ordinary piste (including
// old .snow recordings) remains continuous underneath the snow-covered logs.
export function canopyBridge(s: number, x: number) {
  if (s < 294 || s > 382 || x < -8.8 || x > -3.6) return
  return canopyHeight(s)
}
const crownStart = surface(294, -5.8, 0) + 4.3
const crownEnd = surface(382, -5.4, 0) + 1.4
export function canopyHeight(s: number) {
  // A nearly level crown receives the jump before the bowed trunk dives.
  const u = clamp((s - 319) / 63, 0, 1)
  const drop = u * u * (2.46 - 1.46 * u)
  const runout = 1.55 * smooth(s, 349, 370) * (1 - smooth(s, 376, 382))
  return (
    crownStart -
    0.008 * (s - 294) +
    (crownEnd - crownStart + 0.008 * 88) * drop +
    runout +
    1.1 * clamp((s - 374) / 8, 0, 1) ** 2
  )
}

export const railStation = cliffs[1][1].s + 31
// Wind carries the steam back from the stack as it climbs into the racing line.
export function inRailMist(s: number, x: number, lift: number) {
  if (s < 814 || s > 832 || lift <= 3.5) return false
  const cross = centre(s, 1) + x - centre(railStation, 1) - 0.395 * (s - railStation)
  return (cross / 2.65) ** 2 + ((s - railStation) / 3.65) ** 2 < 1
}

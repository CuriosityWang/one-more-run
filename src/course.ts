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
export const halfWidth = (s: number, i: number) =>
  i === 2 ? edge - 3.05 * smooth(s, 12, 48) * (1 - smooth(s, 206, 246)) : edge

const bend = (s: number) => Math.sin(((s - 21) * Math.PI) / 58)
export function ravine(s: number, x: number) {
  const t = ((s % downhill.period) + downhill.period) % downhill.period
  return smooth(t, 1, 27) * (1 - smooth(t, 82, 147)) * (6.1 * smooth(-x, 9, 17) - 22 * smooth(x, 9.6, 36))
}
export function centre(s: number, i: number) {
  if (i === 0) return 9.15 * bend(s)
  if (i === 3) {
    s = ((s % downhill.period) + downhill.period) % downhill.period
    const shoulder = smooth(s, 5, 29) * (1 - smooth(s, 88, 120))
    return (
      1.85 * Math.sin((s * 2 * Math.PI) / downhill.period) +
      6.1 * shoulder * Math.sin(((s - 12) * Math.PI) / 47)
    )
  }
  if (i === 2) return 7.6 * Math.cos(((s - 54) * Math.PI) / 67) + 2 * Math.sin(s * 0.033)
  const a = section(i)
  return (8 + a * 1.7) * Math.sin(s * 0.018 + a * 0.71) + 3.75 * Math.sin(s * 0.034 + a * 0.6)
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
  return (
    -0.205 * s +
    1.48 * Math.cos(s * 0.041 + section(i) * 0.6) +
    0.39 * Math.cos(s * 0.081) +
    0.19 * Math.sin(s * 0.116)
  )
}
export const grade = (s: number, i: number) => (height(s + 1, i) - height(s - 1, i)) / 2

// The inside of each bend is hard, translucent ice. Beyond it the outer
// shoulder bulges into the normal skiing line.
export function iceLine(s: number) {
  const shape = bend(s),
    power = smooth(s, 19, 37) * (1 - smooth(s, 235, 253))
  return { x: -4.35 * clamp(shape * 1.37, -1, 1), power: power * smooth(Math.abs(shape), 0.05, 0.76) }
}
export function bendSurface(s: number, x: number) {
  const lane = iceLine(s)
  const d = Math.abs(x - lane.x)
  return { ice: lane.power * (1 - smooth(d, 1.55, 2.95)), powder: lane.power * smooth(d, 3.06, 6.87) }
}

export const sunsetJumps = [
  { s: 84, x: 4.26, radius: 3.12, height: 2.11, runup: 18 },
  { s: 207, x: -4.33, radius: 3.12, height: 2.46, runup: 19 }
]
export const memoryJumps = [
  { s: 178, x: 0, radius: 24, height: 1.32, runup: 15 },
  { s: 324, x: 0, radius: 24, height: 2.05, runup: 19 },
  { s: 475, x: 0, radius: 24, height: 1.22, runup: 15 }
]
export type Jump = (typeof sunsetJumps)[number]
export const jumps = (i: number) => (i === 1 ? sunsetJumps : i === 4 ? memoryJumps : [])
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

// Each trunk reaches in from one side. The cut end marks the edge of the safe lane.
export const timber = [
  { s: 59, side: -1, tip: 0.24 },
  { s: 128, side: 1, tip: -0.18 },
  { s: 199, side: -1, tip: 0.08 }
]
export const nightLine = (s: number) =>
  2.44 * Math.cos(((s - 59) * Math.PI) / 70) * (1 - smooth(s, 209, 249)) - 2.1 * smooth(s, 211, 247)
export const outside = (s: number, x: number) =>
  smooth(s, 207, 227) * (1 - smooth(s, 272, 289)) * smooth(x, 0.12, 2.84)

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
  if (i === 2) return 0.69 * smooth(Math.abs(x) - halfWidth(s, i), -0.37, 2.7)
  return 0
}
export function surface(s: number, x: number, i: number) {
  return height(s, i) + drift(x) * 0.76 + bankHeight(s, x, i) + kicker(s, x, i)
}

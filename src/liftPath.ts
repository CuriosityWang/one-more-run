import { clamp, mix, smooth } from './course.ts'

export const span = 130
export const deck = 61
export const cable = (s: number) =>
  5.9 + (s * deck) / span - 1.6 * Math.abs(Math.sin((s * Math.PI * 2) / span))
export const inlet = (x: number, z: number) =>
  Math.hypot((x - 31 - 6 * Math.sin(z * 0.088)) / 41, (z - 52) / 48) + 0.07 * Math.sin(x * 0.23 + z * 0.085)
export function snowline(x: number, z: number) {
  // Keep the ground convex below the cable all the way to the landing.
  // Rounding the crest early would lift it through the chair and camera.
  const hill = deck * clamp(-z / span, 0, 1) ** 2.78
  const crag = smooth(Math.abs(x), 18, 168) * (49 + 10 * Math.sin(x * 0.066 - z * 0.028))
  const wind = Math.sin(z * 0.062 + x * 0.08) * 1.2 + Math.sin(z * 0.144 - 0.09 * x) * 0.95
  return mix(
    -3.2,
    hill + (crag + wind) * smooth(Math.hypot(x, z + span), 25, 44),
    smooth(inlet(x, z), 0.86, 1.2)
  )
}

export function chairPose(progress: number, aspect: number, low: boolean) {
  const u = clamp(progress, 0, 1)
  const s = mix(3, span, u - Math.sin(2 * Math.PI * u) * 0.09)
  const h = cable(s) - 3
  const glance = smooth(u, 0.08, 0.22) * (1 - smooth(u, 0.3, 0.47))
  const height = smooth(u, 0.22, 0.62)
  // With reduced motion cut from a fixed front view to a fixed rear
  // view. Otherwise track around the open side, clear of the pylons.
  const forward = low ? +(u >= 0.69) : smooth(u, 0.53, 0.904)
  const angle = low ? -0.54 - 2.28 * forward : -0.42 + 0.36 * glance - 2.49 * forward
  const distance = (low ? 6.3 : 5.03 + 4.03 * height - 2.6 * forward) * Math.max(1, 0.88 / aspect)
  const tilt = low ? 0.28 - 0.22 * forward : 0.134 + 0.34 * height - 0.41 * forward
  const eye = {
    x: Math.sin(angle) * distance,
    y: h + 0.29 + tilt * distance,
    z: -s - Math.cos(angle) * distance
  }
  return { s, h, glance, height, eye, aimY: h + 0.29 + 0.41 * forward }
}

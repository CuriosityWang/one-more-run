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

// In the valley view the cable turns around a wheel above each station.
// -Z follows the line uphill. The axis of the lower wheel sits on the roof.
export const liftYaw = -0.87
export const wheelRadius = 4.2
export const terminalX = -2 * wheelRadius
export const terminalZ = Math.sin(liftYaw) * wheelRadius
export const cabinScale = 1.16
const turn = Math.PI * wheelRadius
export const circuit = 2 * (span + turn)
export const wireHeight = (s: number) => cable(s) + 8.75 * (1 - smooth(s, 0, span))

export function gondolaAt(distance: number) {
  const d = distance % circuit
  const returning = d >= span + turn
  const t = returning ? d - span - turn : d
  const sign = returning ? -1 : 1
  const u = returning ? 0 : span
  const angle = Math.max(0, t - span) / wheelRadius
  const x = wheelRadius * (1 - sign * Math.cos(angle))
  const s = u + sign * (Math.min(0, t - span) + wheelRadius * Math.sin(angle))
  const y = wireHeight(clamp(s, 0, span)) - 2.8 * cabinScale
  return { x, s, y, yaw: -angle + (returning ? Math.PI : 0) }
}

// A low shoulder under the upper station. Leave a shelf for the cabin and
// lower the spur towards the trail, keeping the distant horn as the summit.
export function shoulder(x: number, s: number) {
  const lateral = terminalX + x * Math.cos(liftYaw) - s * Math.sin(liftYaw)
  const flank = Math.abs(x - wheelRadius)
  const rise = deck * clamp(s / span, 0, 1) ** 2.78
  // Two irregular crests share a saddle. A shorter spur steps down
  // towards the valley, keeping the mesh edges below the snow surface.
  const lateralFold = x + 0.13 * (s - 130) + 4.3 * Math.sin(0.053 * s + 0.042 * x)
  const ribs =
    2.27 * Math.sin(0.19 * lateralFold - 0.043 * s) +
    0.83 * Math.sin(0.44 * lateralFold + 0.17 * s) +
    0.37 * Math.sin(0.87 * x - 0.23 * s)
  const crest = Math.max(
    73 - 0.72 * Math.abs(lateralFold - 53) - 0.78 * Math.abs(s - 123),
    104 - 1.04 * Math.abs(lateralFold - 116) - 0.67 * Math.abs(s - 144),
    56 - 0.81 * Math.abs(lateralFold - 147) - 0.72 * Math.abs(s - 93),
    24 - 0.79 * Math.abs(lateralFold - 174) - 0.41 * Math.abs(s - 66)
  )
  const outer = x > wheelRadius ? crest : rise + 0.64 * x
  const ledge = mix(rise, outer + ribs, smooth(flank, 19, 46))
  const edge =
    smooth(lateral, 14, 44) *
    smooth(x, -96, -25) *
    smooth(s, 244, 158) *
    smooth(s, -64, 15) *
    smooth(x, 245, 182)
  return mix(-124, ledge, edge)
}

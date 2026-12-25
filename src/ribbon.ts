import * as T from 'three'
import { Paint } from './paint.ts'
import { mix, smooth } from './course.ts'

// Both sleds wear the same knot. The tow model faces +Z, the downhill model -Z.
export function silkRibbon(material: T.Material, aft: 1 | -1) {
  const knot = new Paint()
  const gold = 0xffb21c
  for (const side of [-1, 1]) {
    knot.curved(
      [
        [0, 0, 0],
        [0.035, 0.12, side * 0.1],
        [0.025, 0.09, side * 0.18],
        [0, 0.018, side * 0.095],
        [0, 0.015, 0]
      ],
      0.032,
      gold,
      7
    )
  }
  knot.oval([0, 0.036, 0], [0.086, 0.061, 0.072], 0xff8411)
  knot.oval([0, 0.085, 0.006], [0.068, 0.024, 0.054], 0xffda62)
  const root = knot.draw(material)
  const spans = 44,
    across = 6
  const streamers = [2.48, 0.93].map((length, k) => {
    const cloth = new T.PlaneGeometry(1, 1, across, spans)
    const pos = cloth.getAttribute('position')
    const color = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
    cloth.setAttribute('color', color)
    const strip = new T.Mesh(cloth, material)
    strip.frustumCulled = false
    root.add(strip)
    return { length, k, cloth, pos, color }
  })
  // Integrate a fixed length of silk along the local wind, so the knot stays
  // put and the wave reaches the free end later, without stretching the hem.
  function fly(t: number, wind: number, gust = 0, portrait = 0) {
    for (const { length, k, cloth, pos, color } of streamers) {
      let x = 0,
        y = 0.05,
        z = 0
      for (let j = 0; j <= spans; j++) {
        const u = j / spans,
          v = u * length
        const phase = t * 6.2 - v * 3.98 + 1.3 * k
        const wave = Math.sin(phase) + 0.24 * Math.cos(1.65 * phase)
        const out = smooth(v, 0, 0.49)
        const rise = mix(0.36, -1.11, out) + 0.078 * wave
        const pitch =
          mix(rise, 0.81 - 0.87 * out + 0.61 * wave * (0.46 + 0.54 * u) - 0.18 * k, wind) +
          gust * (0.31 + 0.15 * Math.cos(phase))
        const yaw =
          mix(0.17, (aft === 1 ? 0.82 - 0.19 * gust + 0.265 * portrait * (1 - gust) : 1.09) - 0.17 * k, out) +
          (0.095 + 0.28 * wind) * Math.sin(phase * 0.73)
        const dx = Math.cos(yaw),
          dz = aft * Math.sin(yaw)
        const along = Math.cos(pitch),
          vertical = Math.sin(pitch)
        if (j > 0) {
          x += (length / spans) * dx * along
          y += (length / spans) * vertical
          z += (length / spans) * dz * along
          if (y < -1.17) y = -1.17
        }
        const twist = 0.71 + wind * 0.52 * Math.cos(phase * 0.87) + k * 0.38
        const w = (k ? 0.065 : 0.105) * (1 + 0.28 * gust) * (0.56 + 0.44 * smooth(u, 0, 0.15))
        for (let h = 0; h <= across; h++) {
          const a = (2 * h) / across - 1,
            p = j * (across + 1) + h
          const cross = w * a * Math.cos(twist)
          const up = w * (a * Math.sin(twist) + 0.19 * (1 - a * a))
          const notch = j === spans ? -0.094 * (1 - Math.abs(a)) : 0
          const f = notch * along - up * vertical
          pos.setXYZ(p, x + dx * f - dz * cross, y + up * along + notch * vertical, z + dz * f + dx * cross)
          const hem = h === 0 || h === across
          const sheen = 0.5 + 0.5 * Math.cos(phase - 0.46 * a)
          color.setXYZ(p, 1, hem ? 0.914 : 0.634 + sheen * 0.151, hem ? 0.346 : 0.019 + sheen * 0.058)
        }
      }
      pos.needsUpdate = color.needsUpdate = true
      cloth.computeVertexNormals()
    }
  }
  return { root, fly }
}

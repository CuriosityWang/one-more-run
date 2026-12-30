import { random, smooth } from './course.ts'
import {
  lanternAt,
  lightAt,
  range,
  season,
  sector,
  stationMetres,
  sectionLength,
  type ZenCourse
} from './zenCourse.ts'

const spacing = 5
const count = (range.ahead + range.behind) / spacing
type Birch = { x: number; y: number; yaw: number; tilt: number; size: number }

// Keep absolute course coordinates, including across a 4 km origin shift.
// A slot changes only when its old row is already behind both cameras.
export function winterForest(course: ZenCourse) {
  const trees = Array.from({ length: count * 4 }, () => ({ x: 0, y: 0, z: 0, size: 0 }))
  const slots = Array.from({ length: count }, () => ({
    s: NaN,
    birches: [] as Birch[],
    arch: false
  }))
  const rows = slots.slice()
  let last = -Infinity

  function update(progress: number) {
    const cell = Math.floor(progress / spacing)
    if (last === cell) return false
    last = cell
    for (let i = 0; i < count; i++) {
      const step = cell + range.ahead / spacing - 1 - i
      const slot = ((step % count) + count) % count
      const s = step * spacing
      const row = slots[slot]
      rows[i] = row
      if (row.s === s) continue
      row.s = s
      row.birches.length = 0
      row.arch = lanternAt(s)
      const dawn = lightAt(s, 0),
        cloud = lightAt(s, 1)
      const profile = course.shape(sector(s))
      let n = slot * 4
      if (
        (Math.abs(s - profile.lip) < 66 && cloud > 0.6) ||
        (season(sector(s)) === 2 && Math.abs(s - profile.iceLip) < 48)
      ) {
        for (let j = 0; j < 4; j++) trees[n + j].size = 0
        continue
      }

      // Open the banks beside the inlet, then taper into the birches.
      const clearing = s < 80
      const gap = 1 - smooth(s, 70, 124)
      const rng = random((clearing ? 1989 : course.seed) + Math.imul(step, 31051))
      const off = course.width(s)
      for (const side of [-1, 1]) {
        if (side > 0 && Math.abs((s % sectionLength) - stationMetres) < 40) {
          trees[n].size = trees[n + 1].size = 0
          continue
        }
        if (!clearing && rng() < dawn * 0.73) {
          const x = side * (off + 1.29 + 4 * rng() + 18 * gap)
          row.birches.push({
            x: course.center(s) + x,
            y: course.surface(s, x),
            yaw: 2 * Math.PI * rng(),
            tilt: rng() * 0.11 - 0.055,
            size: (0.76 + 0.51 * rng()) * (1 - 0.72 * gap)
          })
        }
        for (let layer = 0; layer < 2; layer++) {
          const u = s + rng() * 4.8
          const bank = clearing ? 2.3 + rng() * 5.6 + 6.1 * layer : 4.7 + 12 * layer + 8.2 * rng() + dawn * 5
          const x = side * (off + bank)
          const tree = trees[n++]
          tree.x = course.center(u) + x
          tree.z = -u
          tree.y = course.surface(u, x)
          tree.size = clearing
            ? (3.6 + 5.25 * rng()) * (layer ? 1 : 0.8)
            : (9.7 + 10 * rng()) * (1 - cloud * 0.57) * (1 - gap * 0.67)
        }
      }
    }
    return true
  }
  return { rows, trees, update }
}

import * as T from 'three'
import { Paint, type XYZ } from './paint'
import { cableX, floorY, liftSpan, lookout, sheaves, station, summit } from './snowPark'
import { cableY, hanger } from './chairlift'
import type { MeadowPlay } from './meadowPlay'

const iron = 0x343f52,
  red = 0xbc3d2f,
  brass = 0xffb748,
  cedar = 0x915339,
  cream = 0xffebbf,
  snow = 0xfffaf1

// The return line is offset from the carriers so a seated pair can
// actually pass the other chairs. All seats hang vertically at the clamp.
function chair(mat: T.Material) {
  const p = new Paint()
  p.box([0, 0.72, -0.03], [2.65, 0.19, 0.74], red)
  p.box([0, 0.61, -0.09], [2.67, 0.11, 0.63], iron)
  for (const s of [-1, 1]) {
    p.box([0.65 * s, 1.1, -0.38], [1.26, 0.71, 0.17], red, [-0.11, 0, 0])
    p.box([0.65 * s, 1.4, -0.48], [1.21, 0.073, 0.09], cream)
    p.curved(
      [
        [1.31 * s, 0.67, 0.13],
        [1.31 * s, 0.98, -0.38],
        [1.31 * s, 2.46, -0.39],
        [0.19 * s, 2.91, -0.32]
      ],
      0.042,
      iron
    )
    p.pole([1.31 * s, 0.99, -0.38], [1.31 * s, 0.99, 0.31], 0.052, brass)
    p.pole([1.31 * s, 0.99, 0.31], [1.31 * s, 0.7, 0.32], 0.038, iron)
  }
  p.curved(
    [
      [-0.19, 2.91, -0.32],
      [0, 2.96, -0.29],
      [0, 3.52, -0.12],
      [0, hanger, 0]
    ],
    0.066,
    iron
  )
  p.pole([0.19, 2.91, -0.32], [0, 2.96, -0.29], 0.059, iron)
  p.box([0, hanger, 0], [0.29, 0.2, 0.62], iron)
  p.box([0, hanger + 0.05, 0], [0.36, 0.16, 0.23], brass)
  return p.draw(mat)
}

function terminal(mat: T.Material) {
  const p = new Paint()
  for (const side of [-1, 1]) {
    const x = side * 7.4
    p.box([x, 2.42, 0], [0.59, 6.1, 0.65], cedar)
    p.box([x, 0.44, 0], [0.88, 1.44, 0.88], iron)
    p.box([x, 1.26, 0], [0.95, 0.22, 0.95], snow)
    p.pole([x, 3.35, 0], [x - 1.74 * side, 5.28, 0], 0.19, cedar)
    for (const z of [-2.74, 2.74]) {
      p.box([x, 5.24, z], [0.27, 1.02, 0.28], iron)
      p.oval([x, 4.69, z], [0.23, 0.35, 0.24], brass)
    }
  }
  p.box([0, 5.63, 0], [16.7, 0.86, 6.1], red)
  p.box([0, 5.36, 0], [16.83, 0.15, 6.21], cream)
  for (const s of [-1, 1]) {
    p.box([0, 6.4, 1.7 * s], [17.4, 0.25, 3.85], iron, [0.26 * s, 0, 0])
    p.box([0, 6.7, 1.7 * s], [17.62, 0.41, 3.89], snow, [0.26 * s, 0, 0])
    // Enamel roundel with a suspended chair, visible from either side.
    const z = 3.23 * s
    p.pole([0, 5.05, z], [0, 5.05, z + 0.13 * s], 1.01, cream, 1.01, 24)
    p.pole([0, 5.05, z + 0.14 * s], [0, 5.05, z + 0.19 * s], 0.88, 0x244964, 0.88, 24)
    p.pole([-0.58, 5.43, z + 0.21 * s], [0.58, 5.63, z + 0.21 * s], 0.052, cream)
    p.pole([0, 5.54, z + 0.21 * s], [0, 5.16, z + 0.21 * s], 0.06, cream)
    p.box([0, 4.96, z + 0.21 * s], [0.92, 0.43, 0.05], cream)
    p.box([0, 4.79, z + 0.23 * s], [0.99, 0.13, 0.05], brass)
    for (const x of [-0.31, 0.31]) p.pole([x, 4.78, z + 0.23 * s], [x, 4.48, z + 0.23 * s], 0.05, cream)
  }
  return p.draw(mat)
}

function lookoutBench(mat: T.Material) {
  const p = new Paint()
  for (const s of [-1, 1]) {
    p.box([0, 0.4, 2.61 * s], [0.95, 0.83, 0.21], iron)
    p.box([-0.45, 0.84, 2.61 * s], [0.14, 1.66, 0.2], iron)
    p.pole([-0.18, -0.6, 3.32 * s], [-0.18, 2.43, 3.32 * s], 0.105, cedar)
    p.oval([-0.18, 2.6, 3.32 * s], [0.2, 0.36, 0.18], brass)
    p.oval([-0.18, 2.89, 3.32 * s], [0.29, 0.168, 0.28], snow)
  }
  for (let i = 0; i < 3; i++) {
    p.box([0.34 - 0.32 * i, 0.83, 0], [0.3, 0.13, 5.65], cedar)
    p.box([-0.43, 1.03 + 0.23 * i, 0], [0.165, 0.207, 5.8], cedar)
  }
  p.box([-0.43, 1.685, 0], [0.35, 0.21, 5.95], snow)
  p.oval([0.09, 0.91, -1.84], [0.48, 0.115, 1.01], snow)
  p.oval([0.02, 0.92, 2.38], [0.51, 0.17, 0.58], snow)
  return p.draw(mat)
}

export function parkLift(scene: T.Scene, mat: T.Material, model: MeadowPlay) {
  const bench = lookoutBench(mat)
  const bx = lookout.x - 6.5
  bench.position.set(bx, floorY(bx, lookout.z), lookout.z)
  scene.add(bench)
  const cables = new Paint()
  let z0 = station.z
  for (const z of [...sheaves, summit.z]) {
    const x = cableX(z),
      y = cableY(z)
    if (z !== summit.z) {
      const foot = floorY(x + 3.6, z)
      cables.pole([x + 3.6, foot - 1, z], [x + 3.6, y + 0.58, z], 0.38, iron, 0.16)
      cables.pole([x + 3.6, foot - 1, z], [x + 3.6, foot + 1.83, z], 0.54, red)
      cables.box([x + 3.6, y + 0.55, z], [8.65, 0.19, 0.24], iron)
      for (const side of [-1, 1]) {
        const wing = x + 3.6 + side * 3.6
        cables.pole([x + 3.6, y - 2.4, z], [wing - 0.6 * side, y + 0.49, z], 0.095, iron)
        cables.box([wing, y + 0.33, z], [0.28, 0.27, 1.65], red)
        for (const offset of [-0.6, 0, 0.6])
          cables.pole([wing - 0.19, y + 0.17, z + offset], [wing + 0.19, y + 0.17, z + offset], 0.18, iron)
      }
    }
    for (const dx of [0, 7.2]) {
      const p = (w: number): XYZ => [cableX(w) + dx, cableY(w), w]
      for (let i = 0; i < 16; i++)
        cables.pole(p(z0 + ((z - z0) * i) / 16), p(z0 + ((z - z0) * (i + 1)) / 16), 0.047, iron, 0.047, 5)
    }
    z0 = z
  }
  scene.add(cables.draw(mat))
  const canopy = terminal(mat)
  const wheel = new Paint()
  wheel.add(new T.TorusGeometry(2.9, 0.14, 6, 28).rotateX(Math.PI / 2), iron)
  for (let j = 0; j < 6; j++) {
    const a = (j * Math.PI) / 3
    wheel.pole([0, 0, 0], [Math.cos(a) * 2.92, 0, Math.sin(a) * 2.92], 0.11, brass)
  }
  wheel.pole([0, -0.31, 0], [0, 0.55, 0], 0.33, iron)
  const drive = wheel.draw(mat)
  const wheels = [station, summit].map((end) => {
    const y = floorY(end.x, end.z)
    const roof = canopy.clone(),
      hub = drive.clone()
    roof.position.set(end.x, y, end.z)
    hub.position.set(end.x + 2.9, y + 4.62, end.z)
    scene.add(roof, hub)
    return hub
  })
  const lane = new Paint()
  // The two bays use the same symbols as the light on the next ride.
  for (const sign of [-1, 1]) {
    const x = station.x + sign * 4.47,
      y = floorY(station.x, station.z) + 4.73,
      z = station.z + 3.2
    lane.box([x, y, z], [1.83, 1.43, 0.18], cream)
    lane.box([x, y, z + 0.1], [1.66, 1.27, 0.049], 0x244964)
    if (sign < 0) {
      lane.oval([x, y, z + 0.15], [0.302, 0.302, 0.05], brass)
      for (let k = 0; k < 8; k++) {
        const theta = (Math.PI * k) / 4
        lane.pole(
          [x + 0.39 * Math.cos(theta), y + 0.39 * Math.sin(theta), z + 0.17],
          [x + 0.52 * Math.cos(theta), y + 0.52 * Math.sin(theta), z + 0.17],
          0.039,
          cream
        )
      }
    } else {
      lane.oval([x - 0.08, y, z + 0.158], [0.463, 0.463, 0.04], cream)
      lane.oval([x + 0.105, y + 0.146, z + 0.216], [0.407, 0.407, 0.026], 0x244964)
      lane.oval([x + 0.46, y + 0.13, z + 0.27], [0.071, 0.071, 0.041], brass)
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 10; i++) {
      const x = station.x + s * 6.23,
        z = station.z + 10.6 - i * 2.06
      const p = (z: number): XYZ => [x, floorY(x, z) + 0.05, z]
      lane.pole(p(z), p(z - 2.06), 0.086, i % 2 ? cream : red)
    }
  }
  scene.add(lane.draw(mat))
  const seat = chair(mat)
  scene.add(seat)
  const chairs = Array.from({ length: 18 }, () => {
    const other = seat.clone()
    scene.add(other)
    return other
  })
  return () => {
    const { lift, run, chuan } = model
    const phase = run.time * 0.006 + lift.travel
    for (const [i, c] of chairs.entries()) {
      const u = (phase + (i / chairs.length) * 2) % 2
      const returning = u >= 1
      const z = station.z + liftSpan * (returning ? 2 - u : u)
      c.visible =
        z > station.z + 9 &&
        z < summit.z - 11 &&
        Math.abs(z - chuan.z) < 175 &&
        (returning || Math.abs(z - lift.z) > 8)
      if (!c.visible) continue
      c.position.set(cableX(z) + (returning ? 7.2 : 0), cableY(z) - hanger, z)
      c.rotation.set(
        0.014 * Math.sin(run.time * 1.7 + i),
        returning ? Math.PI - 0.038 : -0.038,
        0.019 * Math.sin(run.time * 1.74 + i)
      )
    }
    for (const w of wheels) w.rotation.y = (phase * liftSpan) / 2.9
    const z = lift.riding ? lift.z : lift.phase > 0 && chuan.z > summit.z - 170 ? summit.z : station.z
    seat.visible = Math.abs(chuan.z - z) < 155
    seat.position.set(cableX(z), cableY(z) - hanger, z)
    seat.rotation.y = -0.038
  }
}

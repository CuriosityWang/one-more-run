import * as T from 'three'
import { Paint, type XYZ } from './paint'
import { floorY, sledLine, toboggan } from './snowPark'
import type { MeadowPlay } from './meadowPlay'

const cedar = 0xa95330,
  honey = 0xe99649,
  edge = 0x633225,
  ferrule = 0xe9b965,
  iron = 0x354962,
  ivory = 0xfff4d3

export function woodenSled(scene: T.Scene, mat: T.Material, field: MeadowPlay) {
  const p = new Paint()
  // A pair of staggered seats. Each pair of skis has a full-length
  // clear channel under its own bench, between the two outer runners.
  for (const side of [-1, 1]) {
    const x = side * 1.1
    const strip = (y: number): XYZ[] => [
      [x, y + 0.16, 1.42],
      [x, y, 1.1],
      [x, y, -1.31],
      [x, y + 0.2, -1.74],
      [x, y + 0.6, -1.87],
      [x, y + 0.7, -1.56]
    ]
    p.curved(strip(0.027), 0.047, iron, 7, 26)
    p.curved(strip(0.12), 0.079, cedar, 8, 26)
    p.pole([x, 0.78, -1.59], [x, 0.81, -1.37], 0.091, ferrule)
    p.pole([x, 0.19, 1.1], [x, 0.87, 0.55], 0.086, cedar)
    p.pole([x, 0.13, -1.1], [x, 0.77, -0.6], 0.078, cedar)
    p.pole([x, 0.76, -1.39], [x, 0.76, 0.91], 0.069, honey)
    for (const z of [-0.73, 0.75]) p.oval([x + side * 0.08, 0.76, z], [0.04, 0.052, 0.048], ferrule)
    const cx = side * 0.61,
      z = side * 0.24
    const leather = side === 1 ? 0xb74326 : 0x245889
    for (let j = -2; j <= 2; j++)
      p.box([cx, 0.724, z + 0.17 + j * 0.114], [1.02, 0.1, 0.107], j % 2 ? honey : cedar)
    p.box([cx, 0.815, z + 0.14], [0.94, 0.092, 0.54], leather)
    p.box([cx, 0.84, z + 0.366], [0.92, 0.073, 0.047], ivory)
    for (const u of [-0.4, 0.4]) {
      p.pole([cx + u, 0.68, z + 0.38], [cx + u, 1.06, z + 0.46], 0.053, edge)
      p.oval([cx + u, 1.015, z + 0.51], [0.032, 0.032, 0.034], ferrule)
    }
    p.box([cx, 1, z + 0.46], [0.96, 0.171, 0.092], honey, [-0.12, 0, 0])
    p.box([cx, 0.995, z + 0.509], [0.66, 0.057, 0.015], leather)
  }
  for (const z of [-1.52, 1.15]) p.pole([-1.1, 0.42, z], [1.1, 0.42, z], 0.055, edge)
  p.curved(
    [
      [-1.09, 0.78, -1.63],
      [-0.4, 0.66, -1.48],
      [0.56, 0.68, -1.6],
      [1.08, 0.77, -1.62]
    ],
    0.038,
    0xcb342c
  )
  p.box([0, 0.48, 0.23], [0.15, 0.73, 0.38], cedar)
  const craft = p.draw(mat)
  const course = new Paint()
  for (const side of [-1, 1]) {
    for (let j = 0; j <= 11; j++) {
      const d = j * 7,
        x = toboggan.x - d,
        z = sledLine(d) + side * 8.9
      const y = floorY(x, z)
      const color = j % 2 ? 0xbd4126 : 0xef9c40
      course.pole([x, y - 0.14, z], [x, y + 1.02, z], 0.081, edge)
      course.pole([x, y + 0.58, z], [x, y + 1.14, z], 0.089, color)
      course.oval([x, y + 1.16, z], [0.116, 0.086, 0.114], ivory)
      if (j === 0 || j === 11) {
        course.pole([x, y + 1, z], [x, y + 3.6, z], 0.062, edge)
        course.box([x - 0.45, y + 3.04, z], [0.99, 0.69, 0.051], color)
        course.box([x - 0.6, y + 3.03, z], [0.12, 0.69, 0.055], ivory)
      }
    }
    for (const at of toboggan.waves) {
      for (let j = 0; j < 10; j++) {
        const x = toboggan.x - at + Math.sin(j * 0.6) * 0.5,
          z = sledLine(at) + side * (4.1 + 0.38 * j)
        course.oval(
          [x, floorY(x, z), z],
          [0.73, 0.17 + 0.055 * j, 0.59],
          j % 2 ? 0xfaffff : 0xe3f4fe,
          [0, 0, 0],
          6
        )
      }
    }
  }
  const marks = course.draw(mat)
  scene.add(craft, marks)
  return () => {
    const sled = field.sled
    marks.visible = craft.visible = (field.options.sled || sled.riding) && field.chuan.s > 427
    if (!craft.visible) return
    craft.position.set(sled.x, sled.y + 0.022, sled.z)
    craft.rotation.set(sled.tilt, -sled.heading, 0, 'YXZ')
  }
}

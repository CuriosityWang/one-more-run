import * as T from 'three'
import { Paint, type XYZ } from './paint'
import { steamTrain } from './railway'
import { beams, floorY, rail, roof, roofY, pipe } from './snowPark'
import type { MeadowPlay } from './meadowPlay'
import { random } from './course'

const walnut = 0x64382d,
  oak = 0x9e583e,
  straw = 0xf6ca8a,
  orange = 0xde4729,
  snow = 0xf9fbff,
  ink = 0x274262
const stone = 0x947b70

// One timber snow shed, open on both ends. The curved sheet follows
// the landing equation exactly so the traversable roof has no invisible lip.
function shed() {
  const p = new Paint()
  const { front, eave, x, half } = roof
  const length = eave - front
  const slope = new T.PlaneGeometry(1, 1, 2, length)
  const vertices = slope.getAttribute('position')
  for (let row = 0; row <= length; row++)
    for (let col = 0; col <= 2; col++) {
      const w = x + (1 - col) * half,
        s = front + row
      vertices.setXYZ(3 * row + col, w, roofY(w, s), -s)
    }
  slope.computeVertexNormals()
  p.add(slope, snow)
  for (const post of beams) {
    const along = -post.z
    const y = roofY(post.x, along) - 0.6
    const base = floorY(post.x, post.z) - 0.65
    const side = post.x < x ? -1 : 1
    p.pole([post.x, base, post.z], [post.x, y, post.z], 0.52, walnut, 0.44)
    p.box([post.x, base + 1.54, post.z], [1.36, 3.25, 1.5], stone)
    p.box([post.x, y - 0.44, post.z], [1.33, 0.36, 1.28], straw)
    p.pole([post.x, y - 3.74, post.z], [post.x - side * 3.9, y - 0.17, post.z], 0.26, oak)
    if (side === 1) p.box([x, y - 0.09, post.z], [half * 2.06, 0.93, 0.71], walnut)
    if (along !== eave) {
      const z = post.z - 4.5
      const y2 = roofY(post.x, along + 9)
      p.pole([post.x, y - 0.09, post.z], [post.x, y2 - 0.59, post.z - 9], 0.42, oak)
      for (const j of [-1, 1])
        p.pole([post.x, y - 5.6, z - 4 * j], [post.x, y - 1.23, z + 4 * j], 0.176, walnut)
      p.box([post.x, y - 1.3, z], [0.45, 1.68, 8.9], oak)
      for (let j = -1; j <= 1; j++) p.box([post.x, y - 1.08, z + 2.4 * j], [0.51, 0.91, 1.4], 0xffc760)
    }
  }
  for (const side of [-1, 1]) {
    const w = x + side * half
    for (let d = front; d < eave; d++) {
      const h = roofY(w, d),
        h2 = roofY(w, d + 1)
      p.pole([w, h - 0.2, -d], [w, h2 - 0.2, -d - 1], 0.32, snow)
      p.box([w, h - 0.69, -d - 0.5], [0.36, 0.56, 1.03], oak)
      if (d % 5 === 0)
        p.box([w + side * 0.02, h + 0.035, -d - 0.5], [0.47, 0.12, 1.8], orange, [Math.atan(h2 - h), 0, 0])
    }
    for (const d of [front, eave]) {
      for (const [down, c] of [
        [0.72, walnut],
        [0.35, oak],
        [0.04, snow]
      ]) {
        p.pole([x, roofY(x, d) - down, -d], [w, roofY(w, d) - down, -d], 0.28, c)
      }
    }
  }
  // Painted timber fascia below the snow, with a gallery of narrow lit
  // windows and warm lamps under the eaves. The through passage stays open.
  for (let s = front; s < eave; s += 3) {
    const y = roofY(x, s + 1.5) - 1.94
    p.box([x, y, -s - 1.5], [half * 2 - 0.46, 0.34, 3.07], walnut)
    for (const side of [-1, 1]) {
      const edge = x + side * (half - 0.45)
      const z = -s - 1.5
      p.box([edge, y - 2, z], [0.22, 3.6, 3.02], oak)
      p.box([edge, y - 0.77, z], [0.39, 1.06, 2.18], walnut)
      p.box([edge, y - 0.77, z], [0.43, 0.84, 1.85], straw)
      p.box([edge, y - 0.77, z], [0.5, 0.9, 0.087], walnut)
      p.box([edge, y - 1.52, z], [0.52, 0.18, 3.04], snow)
      if (s % 9 === 0) {
        p.pole([edge, y - 0.2, z], [edge, y - 4.4, z], 0.11, walnut)
        p.oval([edge, y - 4.4, z], [0.27, 0.39, 0.27], 0xffb73e)
      }
    }
  }
  for (let side of [-1, 1]) {
    const w = x + side * (half - 0.33)
    for (let s = roof.fence; s <= eave; s += 3) {
      const y = roofY(w, s),
        end = Math.min(eave, s + 3)
      p.pole([w, y - 0.3, -s], [w, y + 1.76, -s], 0.079, oak)
      p.oval([w, y + 1.8, -s], [0.16, 0.12, 0.16], snow)
      if (s === end) break
      for (const h of [0.24, 0.66, 1.24, 1.71])
        p.pole([w, y + h, -s], [w, roofY(w, end) + h, -end], 0.065, h > 1.6 ? orange : walnut)
    }
  }
  // A lead-in of parallel, sunken tracks points up the bank.
  for (const side of [-1, 1]) {
    for (let s = roof.lip - 23; s < roof.lip; s++) {
      const w = x + side * 7.6
      p.pole([w, floorY(w, -s) - 0.016, -s], [w, floorY(w, -s - 1) - 0.016, -s - 1], 0.07, 0x809bbb, 0.07, 4)
    }
    for (const s of [roof.lip - 20, roof.lip - 10, roof.lip, eave]) {
      const w = x + side * (half - 0.1)
      const y = s === eave ? roofY(w, s) : floorY(w, -s)
      const top: XYZ = [w + side * 0.29, y + 2.5, -s]
      p.pole([w, y - 0.12, -s], top, 0.065, walnut)
      p.pole([w + side * 1.74, y + 2.29, -s + 0.64], top, 0.011, orange, 0.46, 3)
      p.oval(top, [0.126, 0.14, 0.126], straw)
    }
  }
  return p
}

function aqueduct() {
  const p = new Paint(),
    rand = random(259)
  const dz = rail.s,
    w = rail.spacing,
    span = rail.arch
  const side = new T.Shape()
  side.moveTo(-w / 2, -17)
  side.lineTo(-span, -17)
  side.lineTo(-span, -rail.spring)
  side.absellipse(0, -rail.spring, span, rail.rise, Math.PI, 0, true)
  side.lineTo(span, -17)
  side.lineTo(w / 2, -17)
  side.lineTo(w / 2, -0.41)
  side.lineTo(-w / 2, -0.41)
  side.closePath()
  for (let i = 0; i < rail.count; i++) {
    const x = rail.start + w * (i + 0.5)
    p.add(
      new T.ExtrudeGeometry(side, { depth: 3.85, curveSegments: 14, bevelEnabled: false }).translate(
        x,
        rail.y,
        -dz - 1.925
      ),
      stone
    )
    for (const sign of [-1, 1]) {
      const z = -dz + sign * 1.97
      for (let j = 0; j < 25; j++) {
        const theta = ((j + 0.5) * Math.PI) / 25
        const k = (4.25 * Math.cos(theta)) / (-span * Math.sin(theta))
        const size = (Math.hypot(span * Math.sin(theta), 4.25 * Math.cos(theta)) * Math.PI) / 25
        p.box(
          [x + (span + 0.28) * Math.cos(theta), rail.y - 5.8 + 4.53 * Math.sin(theta), z],
          [size * 0.96, j === 12 ? 0.95 : 0.62, 0.24],
          rand() < 0.5 ? 0xdbc1a0 : 0xc59d84,
          [0, 0, Math.atan(k)]
        )
      }
      for (const h of [-0.48, -0.13, 0.19]) {
        p.box(
          [x, rail.y + h, z],
          [w + 0.035, 0.28, 0.55],
          h === 0.19 ? snow : h === -0.13 ? 0xa3583f : walnut
        )
      }
      p.pole([x - w / 2, rail.y + 1, z], [x + w / 2, rail.y + 1, z], 0.079, ink)
      for (let j = -11; j <= 11; j += 2) p.box([x + j, rail.y + 0.55, z], [0.15, 0.91, 0.15], ink)
    }
    for (let j = -11; j < 12; j++) p.box([x + j, rail.y, -dz], [0.24, 0.12, 2.35], walnut)
    for (const s of [-1, 1]) p.box([x, rail.y + 0.12, -dz + 0.79 * s], [w, 0.16, 0.12], ink)
  }
  for (let i = 0; i <= rail.count; i++) {
    const x = rail.start + i * w
    p.box([x, rail.y - 8.7, -dz], [3.32, 15.65, 4.22], 0x886951)
    p.box([x, rail.y - 5.8, -dz], [3.64, 0.55, 4.76], 0xc49d7d)
    p.box([x, rail.y - 5.52, -dz], [3.78, 0.23, 4.86], snow)
    p.oval([x, rail.y - 1.96, -dz + 2.32], [0.28, 0.34, 0.24], 0xffac48)
  }
  return p
}

export function crossing(scene: T.Scene, mat: T.Material, model: MeadowPlay) {
  const gallery = shed().draw(mat),
    viaduct = aqueduct().draw(mat)
  const rolling = steamTrain(mat)
  const group = rolling.group
  group.position.set(0, rail.y, -rail.s)
  scene.add(gallery, viaduct, group)
  const p = new Paint()
  for (let s = pipe.start + 12; s < pipe.end - 8; s += 12) {
    for (let side of [-1, 1]) {
      const x = pipe.x + (pipe.wall + 1.52) * side,
        y = floorY(x, -s)
      p.pole([x, y - 0.27, -s], [x + side * 0.28, y + 1.66, -s], 0.07, walnut)
      p.pole([x + side * 0.16, y + 1, -s], [x + side * 0.28, y + 1.62, -s], 0.12, side === 1 ? orange : ink)
      p.oval([x + side * 0.26, y + 1.66, -s], [0.196, 0.12, 0.2], snow)
      for (let k = 0; k < 10; k++) {
        const edge = pipe.x + pipe.wall * side,
          d = s + k
        p.pole(
          [edge, floorY(edge, -d) + 0.014, -d],
          [edge, floorY(edge, -d - 1) + 0.014, -d - 1],
          0.07,
          0x81a1bd,
          0.07,
          5
        )
      }
    }
  }
  const bowl = p.draw(mat)
  scene.add(bowl)
  return () => {
    const x = model.trainX
    group.visible = Math.abs(x) < 145
    if (group.visible) rolling.move(model.run.time, x)
  }
}

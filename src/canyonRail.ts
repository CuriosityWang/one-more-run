import * as T from 'three'
import { smooth } from './course'
import { Paint, type XYZ } from './paint'
import { locomotive, plume, railPortal } from './railway'
import { bendEnd, railEnd, railExit, railPose, railStart, trainCrossing, trainSteam } from './starlightCourse'
import type { MeadowPlay } from './meadowPlay'

const basalt = 0x776879,
  snow = 0xfff7e7,
  brick = 0xb68872,
  steel = 0x383949
const gauge = 0.82

// Build the masonry in railway coordinates. Bend the fixed mesh once;
// the coaches stay rigid and follow the track on their own axles.
function viaduct() {
  const p = new Paint()
  const first = trainCrossing.turn + 3
  const span = 14
  const arches = Math.ceil((railExit - first) / span)
  for (let i = 0; i < arches; i++) {
    const x = first + (i + 0.5) * span
    const arch = new T.Shape()
    arch.moveTo(-7, -64)
    arch.lineTo(-5.95, -64)
    arch.lineTo(-5.95, -8.1)
    arch.absarc(0, -8.1, 5.95, Math.PI, 0, true)
    arch.lineTo(5.95, -64)
    arch.lineTo(7, -64)
    arch.lineTo(7, -0.57)
    arch.lineTo(-7, -0.57)
    arch.closePath()
    p.add(
      new T.ExtrudeGeometry(arch, { depth: 3.54, bevelEnabled: false, curveSegments: 12 }).translate(
        x,
        0,
        -1.77
      ),
      brick
    )
    for (const side of [-1, 1]) {
      for (let j = 0; j < 19; j++) {
        const a = (Math.PI * (j + 0.5)) / 19
        p.box(
          [x + 6.25 * Math.cos(a), -8.1 + 6.25 * Math.sin(a), 1.78 * side],
          [j === 9 ? 1 : 0.64, 1.04, 0.19],
          j % 2 ? 0xe0bf95 : 0xf1d6b4,
          [0, 0, a]
        )
      }
      p.box([x - 7, -8.05, 1.78 * side], [2.75, 0.48, 0.52], basalt)
      p.box([x - 7, -7.78, 1.78 * side], [2.82, 0.15, 0.56], snow)
    }
  }
  for (let s = trainCrossing.emerge + 4; s < first; s += 12) {
    p.pole([s, -21, 0.6], [s, -0.45, 0.6], 1.12, basalt, 0.8)
    p.pole([s, -3, 0.52], [s, -0.43, -1.65], 0.25, brick)
  }
  for (let s = railStart; s < railEnd; s++) {
    p.box([s + 0.5, -0.41, 0], [1.02, 0.65, 4.12], basalt)
    p.box([s + 0.5, -0.05, 0], [1.02, 0.15, 4.17], snow)
    p.box([s, 0.073, 0], [0.19, 0.11, 2.4], 0x714c3d)
    for (const side of [-1, 1]) {
      p.box([s + 0.5, 0.14, side * gauge], [1.02, 0.14, 0.13], steel)
      if (s > first - 12 && s < railExit) {
        p.box([s + 0.5, 0.71, side * 1.94], [1.02, 0.09, 0.11], steel)
        if (s % 2 === 0) p.box([s, 0.35, side * 1.94], [0.11, 0.72, 0.11], steel)
      }
    }
  }
  for (const side of [-1, 1]) {
    const gate = side < 0 ? trainCrossing.emerge : railExit
    railPortal(p, side, gate, trainCrossing.tunnel)
    p.box([gate + side * 20, 5.9, 0], [40, 0.5, 6.8], snow)
    p.box([gate + side * 39.8, 2, 0], [0.16, 6.4, 4.2], 0x142136)
  }
  // The far portal is in the opposite cliff, outside the skiable gorge.
  for (const side of [-1, 1]) {
    for (let n = 0; n < 5; n++) {
      const x = railExit + 7 + n * 8
      const h = 7 + 2.7 * n + 1.4 * Math.sin(n * 4)
      p.oval([x, -25, side * (10 + 2 * n)], [9, 25 + h, 7 + n], basalt, undefined, 9)
      p.oval([x, h - 0.65, side * (10 + 2 * n)], [9.3, 1.95, 7.3 + n], snow, undefined, 9)
    }
  }
  p.oval([railExit + 21, 6.45, 0], [21, 2.65, 8.25], snow, undefined, 12)
  const g = p.geometry()
  const position = g.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const r = railPose(position.getX(i)),
      off = position.getZ(i)
    position.setXYZ(i, r.x + off * Math.sin(r.yaw), r.y + position.getY(i), -r.s + off * Math.cos(r.yaw))
  }
  g.computeVertexNormals()
  return g
}

function coach(mat: T.Material) {
  const p = new Paint(),
    lights = new Paint()
  p.box([0, 0.94, 0], [8.63, 0.36, 1.94], steel)
  p.box([0, 2.07, 0], [7.88, 2.1, 2.23], 0xc62d26)
  p.box([0, 3.19, 0], [8.18, 0.24, 2.47], 0x682826)
  p.box([0, 3.34, 0], [8.12, 0.13, 2.26], snow)
  for (const side of [-1, 1]) {
    p.box([0, 1.84, 1.12 * side], [7.86, 0.1, 0.08], 0xf6c388)
    for (let i = -3; i <= 3; i++) {
      const x = 1.08 * i
      p.box([x, 2.42, 1.13 * side], [0.94, 0.96, 0.06], 0x61232a)
      p.box([x, 2.42, 1.17 * side], [0.78, 0.78, 0.038], i % 3 === 1 ? 0xffb350 : 0x82525a)
      lights.box([x, 2.42, 1.197 * side], [0.79, 0.78, 0.022], 0xffda65)
    }
    p.box([side * 4.17, 1.29, 0], [0.78, 0.24, 0.5], steel)
    for (const x of [2.22, 3.04]) {
      const at = side * x
      p.pole([at, 0.64, -1.06], [at, 0.64, 1.06], 0.43, steel, 0.43, 12)
    }
  }
  const body = p.draw(mat),
    windows = lights.draw(mat)
  body.add(windows)
  return { body, windows }
}

export function canyonRail(scene: T.Scene, mat: T.Material) {
  const bridge = new T.Mesh(viaduct(), mat)
  scene.add(bridge)
  const engine = locomotive().draw(mat),
    steam = plume()
  const wheel = new Paint()
  for (const side of [-1, 1]) {
    wheel.pole([0, 0, side * 0.7], [0, 0, side * 1.07], 0.565, steel, 0.565, 18)
    const centre: XYZ = [0, 0, side * 1.08]
    for (let i = 0; i < 4; i++) wheel.box(centre, [0.94, 0.071, 0.06], 0xe6682d, [0, 0, (Math.PI * i) / 4])
  }
  const wheels = new T.InstancedMesh(wheel.geometry(), mat, 5)
  wheels.frustumCulled = false
  engine.add(wheels, steam)
  const train = new T.Group()
  train.add(engine)
  const cars = Array.from({ length: 3 }, () => coach(mat))
  for (const { body } of cars) train.add(body)
  scene.add(train)
  const axle = new T.Matrix4()
  function place(obj: T.Object3D, u: number) {
    const r = railPose(u)
    obj.position.set(r.x, r.y, -r.s)
    obj.rotation.set(0, r.yaw, r.pitch, 'YXZ')
  }
  return (m: MeadowPlay, low: boolean) => {
    const u = m.engineS
    bridge.visible = u > trainCrossing.emerge - 265 && u < railExit + 212
    train.visible = u > trainCrossing.emerge - 6 && u < railExit + 35
    if (!train.visible) return
    const t = m.run.time
    place(engine, u)
    const lit = m.director.trainLitAt
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i]
      place(car.body, u - 8.6 - 8.85 * i)
      car.windows.visible = lit >= 0 && t >= lit + 0.12 * i
    }
    for (let j = 0; j < 5; j++)
      wheels.setMatrixAt(j, axle.makeRotationZ(-u / 0.565).setPosition(1.34 * (j - 2), 0.775, 0))
    wheels.instanceMatrix.needsUpdate = true
    const uniforms = steam.material.uniforms
    uniforms.density.value = trainSteam(u)
    uniforms.seconds.value = t
    uniforms.whistle.value =
      (low ? 0.48 : 1) * smooth(u, bendEnd - 28, bendEnd - 4) * (1 - smooth(u, bendEnd + 11, bendEnd + 37))
  }
}

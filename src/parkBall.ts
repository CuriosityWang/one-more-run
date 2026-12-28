import * as T from 'three'
import { smooth, random } from './course'
import { Paint, tau, type XYZ } from './paint'
import { floorY, chute, chuteX } from './snowPark'
import type { MeadowPlay } from './meadowPlay'

export function snowChute(scene: T.Scene, mat: T.Material, model: MeadowPlay, shadow: T.Vector3) {
  const ball = model.ball
  const rand = random(655)
  const ballArt = new Paint()
  ballArt.oval([0, 0, 0], [1, 0.981, 1], 0xe3f5ff, [0, 0, 0], 28)
  for (let i = 0; i < 58; i++) {
    const angle = rand() * tau,
      y = rand() * 1.72 - 0.86
    const cross = Math.sqrt(0.85 - y * y)
    const r = 0.095 + rand() * 0.135
    ballArt.oval(
      [Math.sin(angle) * cross, y, Math.cos(angle) * cross],
      [r, r, r],
      i % 4 ? 0xfffcf9 : 0xb2cfe5,
      [0, 0, 0],
      6
    )
  }
  const core = ballArt.draw(mat)
  const fault = new Paint()
  for (let i = 0; i < 35; i++) {
    const a = (i * tau) / 35,
      b = ((i + 1) * tau) / 35
    const seam = (n: number): XYZ => [0.17 * Math.sin(13 * n), Math.sin(n) * 1.01, Math.cos(n) * 1.01]
    fault.pole(seam(a), seam(b), 0.032, 0x386180, 0.012, 5)
  }
  const crack = fault.draw(mat)
  core.add(crack)
  scene.add(core)

  // Snow carried up the outer bank marks the shortcut without arrows.
  const edge = new Paint()
  for (let i = 0; i < 34; i++) {
    const s = chute.turn + 3 + i * 1.47,
      x = chuteX(s) + 5 + 0.72 * rand()
    const y = floorY(x, -s)
    edge.oval([x, y, -s], [1.26, 0.33 + rand() * 0.52, 1.23], i % 3 ? 0xf7f8ff : 0xe1ecff, [0, 0, 0], 7)
  }
  for (let i = 0; i < 25; i++) {
    const x = chute.x + (rand() - 0.5) * 10,
      z = -chute.wall + (rand() - 0.5) * 3
    edge.oval([x, floorY(x, z), z], [1.1, 0.57, 1.43], 0xf2f8ff, [0, 0, 0], 7)
  }
  // A deliberately rough little wind lip alongside the straight exit.
  for (let i = 0; i < 15; i++) {
    const x = chute.x - 2.97 + rand() * 2.16,
      z = -chute.lip + rand() * 0.48
    edge.oval([x, floorY(x, z), z], [0.32, 0.14, 0.32], 0xfffff7, [0, 0, 0], 6)
  }
  scene.add(edge.draw(mat))
  const n = 96
  const snow = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), mat, n)
  const p = new T.Object3D()
  snow.frustumCulled = false
  scene.add(snow)
  const grains = Array.from({ length: n }, () => [rand(), rand(), rand(), rand()])
  return () => {
    const time = model.run.time
    const age = time - ball.burstAt
    const { x, z, radius: r } = ball
    const y = ball.y
    core.visible = !ball.broken
    if (core.visible) {
      shadow.set(x, z, r)
      core.position.set(x, y, z)
      core.rotation.set(-ball.angle, -ball.heading, 0.13, 'YXZ')
      core.scale.setScalar(r)
      crack.visible = ball.cracked
    } else shadow.setScalar(0)
    snow.visible = ball.rolling || age < 1.15
    if (!snow.visible) return
    const count = ball.rolling ? 38 : n
    const angle = ball.heading
    for (let j = 0; j < count; j++) {
      const [a, b, c, d] = grains[j]
      if (ball.rolling) {
        const drift = (time * 3 + a) % 1
        const along = 0.42 * r + ball.speed * 0.23 * drift,
          across = (b - 0.5) * r * (1.95 + 1.3 * drift)
        p.position.set(
          x - Math.sin(angle) * along + Math.cos(angle) * across,
          y - r + 0.06 + drift * (1 - drift) * 3 * r * c,
          z + Math.cos(angle) * along + Math.sin(angle) * across
        )
        p.scale.setScalar((0.12 + 0.14 * d) * r * (1 - drift))
      } else {
        const dist = (1.32 + 6.43 * age) * a
        const dx = x + Math.sin(b * tau) * dist,
          dz = z + Math.cos(b * tau) * dist - age * 3.6
        const high = y + (c - 0.55) * 2.45 + (3 * c + 2.4 - 9 * age) * age
        p.position.set(dx, Math.max(floorY(dx, dz), high), dz)
        p.scale.setScalar((0.042 + 0.215 * d) * (1 - smooth(age, 0.19, 0.62 + 0.49 * d)))
      }
      p.rotation.set(b + time * 3, c + time * 6, d)
      p.updateMatrix()
      snow.setMatrixAt(j, p.matrix)
    }
    snow.count = count
    snow.instanceMatrix.needsUpdate = true
  }
}

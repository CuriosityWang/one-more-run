import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { centre, height, surface } from '../src/course.ts'
import { clearNightSnow, nightPass, pairFraming, pairWeight } from '../src/framing.ts'
import { Run } from '../src/race.ts'

function rider({ s, x }) {
  const root = new T.Group(),
    head = new T.Group(),
    skis = new T.Group()
  root.position.set(centre(s, 2) + x, surface(s, x, 2), -s)
  head.position.y = 1.45
  root.add(head, skis)
  return { root, head, skis }
}

test('暮松镇连续压弯和末弯同线超车时，镜头不贴地，两人都在画面中', () => {
  // Recorded after steering to alternating ±4 m targets every 25 m, and
  // after taking Xiaoman's line on the exit from the water.
  const passes = [
    [268.07, 4.65, 1.18, 0.07],
    [645, 5.34, -2.36, -2.36]
  ]
  for (const [s, lead, x, otherX] of passes) {
    const run = new Run(2)
    Object.assign(run.blue, { s, x })
    Object.assign(run.orange, { s: s - lead, x: otherX })
    const player = rider(run.blue),
      pal = rider(run.orange)
    for (const narrow of [0, 1]) {
      const camera = new T.PerspectiveCamera(76, narrow ? 390 / 844 : 16 / 9)
      const behind = s - 5.46 - narrow * 2.44
      camera.position.set(centre(behind, 2) + x, height(behind, 2) + 1.95, -behind)
      const target = new T.Vector3(centre(s + 13, 2), height(s + 13, 2) + 1.59, -s - 13)
      nightPass(camera, target, run, narrow, 0, false)
      camera.lookAt(target)
      const fit = pairFraming()
      fit(camera, player, pal, 1 / 60, pairWeight(run.gap))
      clearNightSnow(camera)
      camera.updateMatrixWorld()

      const eye = camera.position
      assert.ok(eye.z - pal.root.position.z > 4)
      assert.ok(eye.y - surface(-eye.z, eye.x - centre(-eye.z, 2), 2) >= 1.59)
      const a = player.head.getWorldPosition(new T.Vector3())
      const b = pal.head.getWorldPosition(new T.Vector3())
      assert.ok(new T.Ray(eye, a.clone().sub(eye).normalize()).distanceToPoint(b) > 0.4)
      for (const point of [a, b, player.root.position.clone(), pal.root.position.clone()]) {
        point.project(camera)
        assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1)
      }
    }
  }
})

test('暮松镇大幅领先时镜头从小满上方越过，随后回到阿川身后', () => {
  const run = new Run(2)
  run.blue.s = 618
  run.blue.x = run.orange.x = -2.36
  const camera = new T.PerspectiveCamera()
  const behind = run.blue.s - 5.46
  let passedOver = false
  for (let lead = 11; lead <= 23; lead += 0.25) {
    run.orange.s = run.blue.s - lead
    camera.position.set(centre(behind, 2) + run.blue.x, height(behind, 2) + 1.95, -behind)
    nightPass(camera, new T.Vector3(), run, 0, 0, false)
    const eye = camera.position
    if (Math.abs(eye.z + run.orange.s) < 2) {
      passedOver = true
      assert.ok(eye.y - height(-eye.z, 2) > 3)
    }
  }
  assert.ok(passedOver)
  assert.equal(camera.position.z, -behind)
})

test('暮松镇取景移到雪堤上方时，按当地雪面高度抬升镜头', () => {
  const camera = new T.PerspectiveCamera()
  camera.position.set(centre(268, 2) + 5, height(268, 2) - 0.11, -268)
  clearNightSnow(camera)
  assert.ok(camera.position.y > surface(268, 5, 2) + 1.59)
})

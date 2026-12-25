import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { centre, surface } from '../src/course.ts'
import { snowFan } from '../src/snowFan.ts'

// Exercise the rendered spray independently of the race outcome flags.
function setup(result) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(42, 16 / 9)
  function skier(x) {
    const root = new T.Group(),
      skis = new T.Group(),
      head = new T.Group()
    root.position.set(centre(149, 1) + x, surface(149, x, 1), -149)
    head.position.y = 1.55
    root.add(head, skis)
    scene.add(root)
    return { root, skis, head }
  }
  const gap = result === 'dodge' ? 3.54 : 2.1
  const blue = skier(gap),
    orange = skier(0)
  const run = {
    index: 1,
    blue: { x: gap },
    orange: { x: 0, speed: 29 },
    prank: { fanSide: result === 'counter' ? -1 : 1, result, since: 0 }
  }
  const draw = snowFan(scene, blue, orange)
  const fan = scene.getObjectByName('snow-fan')
  function shot(t) {
    run.prank.since = t
    draw(run, camera, 720)
    if (!fan.visible) return []
    const { attributes, drawRange } = fan.geometry
    return Array.from({ length: drawRange.count }, (_, j) =>
      new T.Vector3().fromBufferAttribute(attributes.position, j)
    )
  }
  return { run, shot, blue, orange }
}

test('青年躲开后切回原线，落空的雪仍在原轨迹后方消散', () => {
  const hold = setup('dodge'),
    turn = setup('dodge')
  for (const frame of [hold, turn]) frame.shot(0)
  // Move both skiers, including the emitter, to detect any retargeting.
  turn.blue.root.position.x -= 3
  turn.orange.root.position.x += 1
  turn.run.blue.x -= 3
  turn.run.orange.x += 1
  for (const t of [0.15, 1 / 3, 0.4]) {
    const after = turn.shot(t)
    assert.ok(after.length > 0)
    assert.deepEqual(after, hold.shot(t))
    if (t >= 1 / 3) assert.ok(after.every((p) => p.z > -149 - 29 * t + 2.5))
  }
  assert.equal(turn.shot(0.5).length, 0)
})

test('命中和回敬的雪浪从不同板刃扫到对方肩高，结束后不残留', () => {
  for (const result of ['hit', 'counter']) {
    const { shot, blue, orange } = setup(result)
    const source = result === 'hit' ? orange : blue
    const receiver = result === 'hit' ? blue : orange
    const front = shot(0.03)
    assert.ok(front.length > 0 && front.every((p) => Math.abs(p.x - source.root.position.x) < 0.65))
    const wave = shot(0.41)
    assert.ok(
      wave.filter(
        (p) => p.y > receiver.root.position.y + 1 && Math.abs(p.x - receiver.root.position.x) < 0.52
      ).length > 60
    )
    assert.equal(shot(1.08).length, 0)
  }
})

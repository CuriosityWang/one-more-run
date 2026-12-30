import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Raycaster, Scene, Vector3 } from 'three'
import { MeadowPlay } from '../src/meadowPlay.ts'
import { alpineRange } from '../src/alpineRange.ts'
import {
  baseHeight,
  courseLength,
  finishLine,
  railExit,
  railPose,
  skyHeight,
  skyways,
  towerS,
  trackCenter,
  trackHalf,
  trainCrossing
} from '../src/starlightCourse.ts'
import { snowyOwls, owlPass } from '../src/snowyOwls.ts'
import { festivalLanterns } from '../src/lanterns.ts'

const idle = { steer: 0, tuck: false }
const both = { blue: idle, orange: idle }

function onSlope(s, gap) {
  const m = new MeadowPlay(() => {})
  m.place(m.chuan, s, -gap)
  m.place(m.xiao, s, gap)
  return m
}

test('雪峰留出雪道和上层灯环，列车越过峡谷进入隧道前不穿山', () => {
  const range = alpineRange({ value: 0 })
  const points = range.geometry.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const s = -points.getZ(i)
    if (s < 0 || s > courseLength) continue
    assert.ok(Math.abs(points.getX(i) - trackCenter(s)) > trackHalf(s) + 5, `雪道 ${s} m`)
  }
  const exit = railPose(railExit)
  for (const dz of [-2, 0, 2]) {
    const from = new Vector3(trainCrossing.x, exit.y + 3.5, -exit.s + dz)
    const deck = new Raycaster(from, new Vector3(-1, 0, 0), 0, from.x - exit.x)
    assert.equal(deck.intersectObject(range).length, 0)
  }
})

test('竖屏跟拍两侧有近壁，灯廊正前方能看到远峰和峰顶上方的极光', () => {
  const range = alpineRange({ value: 1 })
  for (const s of [8, 710, 1150, 1450, 1597, 1660, 1710, 1790]) {
    const eye = new Vector3(trackCenter(s), baseHeight(s) + 6, -s + 9)
    const hit = (x, y) => {
      const ray = new Raycaster(eye, new Vector3(x, y, -1).normalize())
      return ray.intersectObject(range)[0]?.distance
    }
    // At 722 × 881 with a 64° lens these rays fall inside both screen edges.
    assert.ok(hit(-0.4, -0.045) < 500 && hit(0.4, -0.045) < 500, `两侧山壁 ${s} m`)
    if (s >= 1597) {
      assert.ok(hit(0, 0.013) > 900, `远峰 ${s} m`)
      assert.equal(hit(0, 0.16), undefined, `极光 ${s} m`)
    }
  }
})

test('钟响后两只雪鸮先后起飞，越过雪顶再俯冲，滑翔后从两侧飞离', () => {
  const m = onSlope(814, 2)
  const scene = new Scene()
  const update = snowyOwls(scene)
  update(m, false)
  const [left, right] = scene.children
  const perches = scene.children.map((bird) => bird.position.clone())
  const towerX = trackCenter(towerS) - 21.8
  const point = new Vector3()
  let staggered = false
  for (let frame = 0; frame < 720 && m.progressS < towerS + owlPass; frame++) {
    m.tick(1 / 60, both)
    update(m, false)
    if (m.director.tollAt < 0) {
      assert.ok(left.position.equals(perches[0]) && right.position.equals(perches[1]))
      continue
    }
    if (left.position.equals(perches[0]) && !right.position.equals(perches[1])) staggered = true
    if (m.progressS > towerS + 8) continue
    // The clock's snowy roof is a 7.2 m high, square pyramid, radius 5.1 m.
    scene.updateMatrixWorld()
    for (const bird of scene.children) {
      const vertices = bird.geometry.getAttribute('position')
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(bird.matrixWorld)
        const d = Math.max(Math.abs(point.x - towerX), Math.abs(point.z + towerS)) / (5.1 / Math.SQRT2)
        if (d <= 1) assert.ok(point.y >= baseHeight(towerS) + 21.8 - 7.2 * d)
      }
    }
  }
  assert.ok(staggered)
  assert.ok(!left.visible && !right.visible)
  assert.ok(right.position.x - left.position.x > 20)
})

test('极光弹弓让雪鸮分开伴飞，上层越过星环，下层仍陪在雪道旁', () => {
  const m = onSlope(skyways[2].start - 52, 3.2)
  const scene = new Scene()
  const update = snowyOwls(scene)
  for (let i = 0; i < 42; i++)
    m.tick(1 / 120, { blue: { steer: -1, tuck: true }, orange: { steer: 1, tuck: false } })
  m.tick(1 / 120, { blue: { ...idle, released: true }, orange: idle })
  const [upper, lower] = scene.children
  let seen = false
  for (let i = 0; i < 360; i++) {
    m.tick(1 / 60, both)
    update(m, true)
    if (!upper.visible || m.chuan.upper !== 2) continue
    assert.ok(lower.visible)
    assert.ok(upper.position.y > skyHeight(2, -upper.position.z) + 2)
    assert.ok(lower.position.y < skyHeight(2, -lower.position.z))
    if (Math.abs(-upper.position.z - skyways[2].nodes[0]) < 1) {
      assert.ok(upper.position.y > skyHeight(2, -upper.position.z) + 6)
      seen = true
    }
  }
  assert.ok(seen)
})

test('终点放灯按同行互动数量分批升空，明信片拍摄后不会突然掉回雪地', () => {
  const m = onSlope(finishLine + 25, 2)
  const scene = new Scene()
  const update = festivalLanterns(scene)
  const [paper, glow] = scene.children
  const pose = new Matrix4()
  m.finishedAt = 0
  for (const count of [14, 60]) {
    m.director.wonder = count === 14 ? 0 : 1
    const previous = new Float64Array(count)
    for (let t = 2.61; t < 19; t += 0.25) {
      m.run.time = t
      update(m, false)
      assert.equal(paper.count, count)
      assert.equal(glow.count, count)
      assert.equal(glow.instanceMatrix, paper.instanceMatrix)
      for (let i = 0; i < count; i++) {
        paper.getMatrixAt(i, pose)
        const y = pose.elements[13]
        assert.ok(y > previous[i])
        previous[i] = y
      }
    }
  }
  m.restart()
  update(m, false)
  assert.ok(!paper.visible && !glow.visible)
})

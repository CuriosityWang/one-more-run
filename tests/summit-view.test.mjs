import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Scene, Texture, Vector3, Vector4 } from 'three'
import { followLift, flightPitch } from '../src/fieldView.ts'
import { groundY, trackCenter, villageStart } from '../src/starlightCourse.ts'
import { crestCamera, summitView, sunrise } from '../src/sunrise.ts'
import { firstSun, fullSun } from '../src/zenCourse.ts'

test('第一段凸坡不截断鞋板，窄屏退后的镜头也能看见两人的固定器', () => {
  for (const aspect of [390 / 844, 320 / 568, 768 / 900, 844 / 780, 16 / 9]) {
    for (let s = villageStart.s; s <= 32; s += 0.25) {
      const mid = trackCenter(s)
      const { back, eyeX, eyeY } = crestCamera(s, mid, groundY(s, mid - villageStart.offset), aspect)
      for (const x of [mid - villageStart.offset, mid + villageStart.offset]) {
        const binding = groundY(s, x) + 0.06
        for (let i = 1; i <= 36; i++) {
          const u = i / 36
          const snow = groundY(s - back * u, x + (eyeX - x) * u)
          assert.ok(binding + (eyeY - binding) * u > snow, '坡顶遮住雪板 ' + s + ' m / ' + aspect)
        }
      }
    }
  }
})

test('山脚从峰尖开始受光，减少动态效果时只停流云，晨光仍按同一时钟推进', () => {
  const scene = new Scene()
  const sun = sunrise(scene, new Texture())
  const { rise, time, morning, day } = scene.children[0].material.uniforms
  sun.light(0, 0, 1, false)
  assert.ok(rise.value < 0 && morning.value === 0)
  sun.light(firstSun + 1, 0, 1, false)
  const tip = rise.value
  assert.ok(tip > 0 && tip < 0.1)
  sun.light(fullSun, 0, 1, true)
  assert.ok(rise.value > tip && morning.value === 1)
  assert.equal(time.value, 0)
  sun.light(38, 1, 1, false)
  assert.equal(day.value, 1)
  assert.equal(time.value, 38)
})

test('分屏按各自镜头还原山谷视线，入村停用深度合成，重滑后恢复', () => {
  const paint = new Texture()
  for (const width of [421, 422]) {
    const cam = new PerspectiveCamera(62, width / 390, 0.31, 1000)
    cam.position.set(width === 421 ? 7 : 13, 590, -8)
    cam.lookAt(16, 585, -28)
    cam.rotateZ(0.031)
    cam.updateMatrixWorld()
    const post = summitView(paint)
    post.resize(width, 390)
    const layer = post.scene.children.find((obj) => obj.material.uniforms.mountain)
    const u = layer.material.uniforms
    assert.equal(post.outlook(cam, 15, 0.35, true), 1)
    assert.equal(u.depth.value, post.target.depthTexture)
    const point = new Vector3(63, 529, -109)
    const ndc = point.clone().project(cam)
    const ray = new Vector4(ndc.x, ndc.y, ndc.z, 1).applyMatrix4(u.unproject.value)
    const view = new Vector3(ray.x, ray.y, ray.z).divideScalar(ray.w)
    assert.ok(view.distanceTo(point.sub(cam.position)) < 1e-8)
    assert.equal(post.outlook(cam, 230, 8, false), 0)
    assert.ok(!layer.visible && !post.target.resolveDepthBuffer)
    post.outlook(cam, 8, 0, false)
    assert.ok(layer.visible && post.target.resolveDepthBuffer)
    post.target.dispose()
  }
})

test('同一里程起跳只能移动机位，不能把主峰和太阳一起带动', () => {
  for (const aspect of [390 / 844, 568 / 640, 16 / 9]) {
    const cam = new PerspectiveCamera(68, aspect, 0.31, 1000)
    const post = summitView(new Texture())
    const layer = post.scene.children.find((o) => o.material.uniforms.mountain)
    const { centre, elevation, span } = layer.material.uniforms
    const angles = () => [centre.value, elevation.value, span.value]
    post.outlook(cam, villageStart.s, 0, false)
    const skyline = angles()
    for (let s = 8; s <= 165; s += 0.5) {
      const x = trackCenter(s)
      const ground = groundY(s, x)
      const base = crestCamera(s, x, ground, aspect)
      const lift = s < 92 ? 2.5 : 24
      const air = crestCamera(s, x, ground + lift, aspect)
      assert.equal(base.pitch, air.pitch)
      assert.equal(base.heading, air.heading)
      assert.equal(base.back, air.back)
      assert.ok(air.eyeY >= base.eyeY && air.eyeY - base.eyeY < lift)
      post.outlook(cam, s, s / 25, false)
      assert.deepEqual(angles(), skyline)
    }
    post.target.dispose()
  }
})

test('普通小跳在画面里升起，大跳不会在最高点锁住人物高度', () => {
  assert.equal(followLift(0, 5), 0)
  for (const room of [5, 8]) {
    const separation = (rise) => rise - followLift(rise, room)
    assert.ok(separation(2.4) > 1.5)
    for (let i = 1; i <= 32; i++) {
      assert.ok(separation(i) > separation(i - 1))
      assert.ok(separation(i) < room)
    }
  }
})

test('刚离地时板尾不会瞬间下压，落雪前回到雪坡倾角', () => {
  const snow = -0.42,
    flight = 0.48
  const tilt = (airTime) => flightPitch({ airTime, airDuration: 1.39 }, snow, flight)
  assert.equal(tilt(0), snow)
  assert.ok(Math.abs(tilt(1 / 60) - snow) < 0.03)
  assert.ok(Math.abs(tilt(0.5) - flight) < 1e-10)
  assert.ok(Math.abs(tilt(1.39 - 1 / 60) - snow) < 0.03)
  assert.equal(tilt(1.39), snow)
})

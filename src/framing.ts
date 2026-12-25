import * as T from 'three'
import { clamp, damp } from './course'
import type { skier } from './skier'

// Frame the actual head, binding and both ends of the skis, including
// different flight phases. Solve in camera space after roll and FOV changes.
// Slide the view first: pull back only if both skiers can't fit at this size.
export function pairFraming() {
  const point = new T.Vector3()
  const inverse = new T.Quaternion()
  let retreat = 0,
    shiftX = 0,
    shiftY = 0

  return (
    camera: T.PerspectiveCamera,
    a: ReturnType<typeof skier>,
    b: ReturnType<typeof skier>,
    dt: number,
    weight: number
  ) => {
    if (!weight) {
      retreat = shiftX = shiftY = 0
      return
    }
    const slope = Math.tan((camera.fov * Math.PI) / 360)
    const side = slope * camera.aspect * 0.9
    const top = slope * 0.87
    inverse.copy(camera.quaternion).invert()
    let left = Infinity,
      right = -Infinity,
      bottom = Infinity,
      upper = -Infinity
    function enclose(matrix: T.Matrix4, z: number, radius: number) {
      point.set(0, 0, z).applyMatrix4(matrix).sub(camera.position).applyQuaternion(inverse)
      left = Math.min(left, point.x - point.z * side - radius)
      right = Math.max(right, point.x + point.z * side + radius)
      bottom = Math.min(bottom, point.y - point.z * top - radius)
      upper = Math.max(upper, point.y + point.z * top + radius)
    }
    for (const { head, root, skis } of [a, b]) {
      head.updateWorldMatrix(true, false)
      skis.updateWorldMatrix(false, false)
      const blade = skis.visible ? skis : root
      enclose(head.matrixWorld, 0, 0.51)
      enclose(blade.matrixWorld, -1.28, 0.39)
      enclose(blade.matrixWorld, 0, 0.56)
      enclose(blade.matrixWorld, skis.visible ? 1.2 : 1.48, 0.42)
    }
    // Fast enough to catch a sideways dash; ease slowly out of the wide shot.
    retreat = Math.max(0, damp(retreat, 0, 3, dt), (right - left) / (2 * side), (upper - bottom) / (2 * top))
    shiftX = clamp(damp(shiftX, 0, 4, dt), right - retreat * side, left + retreat * side)
    shiftY = clamp(damp(shiftY, 0, 4, dt), upper - retreat * top, bottom + retreat * top)
    camera.translateZ(retreat * weight)
    camera.translateX(shiftX * weight)
    camera.translateY(shiftY * weight)
  }
}

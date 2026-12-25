import * as T from 'three'
import { centre, clamp, damp, height, mix, smooth, surface } from './course.ts'
import type { Run } from './race.ts'
import type { skier } from './skier'

export const pairWeight = (gap: number) => 1 - smooth(Math.abs(gap), 11, 22)

// A landing or water boost can put Xiaoman behind the usual chase camera.
// Back up along the slope and look between the skiers before fitting the skis.
export function nightPass(
  camera: T.PerspectiveCamera,
  target: T.Vector3,
  run: Run,
  narrow: number,
  peek: number,
  low: boolean
) {
  const lead = -run.gap
  if (lead <= 0) return
  const { blue, orange } = run
  const eye = camera.position
  const pass = smooth(lead, 0, 2.5)
  const together = pass * pairWeight(lead)
  const behind = mix(-eye.z, Math.min(-eye.z, orange.s - 5.2 - 2.4 * narrow), together)
  const focus = (blue.s + orange.s) / 2
  const mid = (blue.x + orange.x) / 2
  // An oblique angle keeps the leader visible even on the same track.
  const offset = (low ? 1.6 : 2.85) * (1 - smooth(Math.abs(blue.x - orange.x), 1, 4))
  eye.x = mix(eye.x, centre(behind, 2) + mid + offset, together * (1 - peek))
  // Stay high while the camera passes over Xiaoman on its way back to Chuan.
  eye.y = mix(eye.y, height(behind, 2) + 3.3, pass * (1 - smooth(lead, 19, 22)))
  eye.z = -behind
  target.x = mix(target.x, centre(focus, 2) + mid, together)
  target.y = mix(target.y, height(focus, 2) + 1, together)
  target.z = mix(target.z, -focus, together)
}

// The final framing adjustment can lower the eye or slide it onto a snowbank.
export function clearNightSnow(camera: T.PerspectiveCamera) {
  const eye = camera.position
  const s = -eye.z
  eye.y = Math.max(eye.y, surface(s, eye.x - centre(s, 2), 2) + 1.6)
}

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

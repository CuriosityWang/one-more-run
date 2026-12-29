import * as T from 'three'
import { centre, clamp, surface } from './course'
import { followTape, recordedSpray, type GhostTape } from './memories'
import type { Run, Skier } from './race'
import type { skier } from './skier'
import { pairFraming } from './framing'
import type { vignette } from './paint'

export type Exposure = { blue?: GhostTape; orange?: GhostTape; time: number; preview?: boolean }
type Rider = ReturnType<typeof skier>

// Re-expose one instant on the actual slope after racing stops. Both
// riders use the very same race clock. No repositioning the far rider
// into a photo, and no simulation step, audio or wall time is consumed.
export function posePrint(shot: Exposure, r: Run, blue: Rider, orange: Rider, holder: T.Group) {
  const { time } = shot
  const route = (shot.blue ?? shot.orange)!
  const i = route.stage
  r.time = r.startAt + time
  const exact = (track: GhostTape, pose: Skier, root: T.Group) => {
    const action = followTape(track, pose, time)
    const s = pose.s,
      x = pose.x
    const pitch = pose.lift ? pose.pitch : Math.atan((surface(s + 0.4, x, i) - surface(s - 0.4, x, i)) / 0.8)
    root.position.set(centre(s, i) + x, surface(s, x, i) + 0.022 + pose.lift, -s)
    root.rotation.set(
      pitch,
      -Math.atan(
        (centre(s + 1, i) - centre(s - 1, i)) * 0.5 +
          clamp(pose.lateral / Math.max(12, pose.speed), -0.48, 0.48)
      ),
      0,
      'YXZ'
    )
    return action
  }
  // Competition colours are reversed in a challenge: the player is
  // orange (the blue physics slot), and the recorded friend is blue.
  const gesture = exact(shot.blue ?? route, r.orange, holder)
  exact(shot.orange ?? route, r.blue, orange.root)
  holder.visible = !!shot.blue
  orange.root.visible = !!shot.orange
  const move = route.move
  r.echoFan = undefined
  const p = r.prank
  p.result = undefined
  p.since = -10
  p.cut = p.fan = p.flinch = 0
  if (shot.preview && move?.kind === 'spray') {
    r.echoFan = recordedSpray(route, move.time, move.side)
    p.since = time - move.time
    p.fanSide = p.side = move.side
    p.cut = p.fan = 0.94
  }
  r.salute.watch = gesture === 2 ? 1 : 0
  r.salute.orange.lift = r.salute.orange.look = gesture === 3 ? 1 : 0
  const inAir = (person: Skier) => clamp(person.lift / 1.1, 0, 1)
  blue.pose(r, r.time, 0.36, inAir(r.orange), 0)
  orange.pose(r, r.time, -0.38, inAir(r.blue), 0)
  const two = shot.orange && shot.blue
  const target = (shot.blue ? holder : orange.root).position.clone()
  if (two) target.lerp(orange.root.position, 0.5)
  target.y += 0.94
  const lens = new T.PerspectiveCamera(40, 1.55, 0.065, 1100)
  const distance = two ? 5 : 4.74
  const side = two
    ? Math.sign(
        (holder.position.x - orange.root.position.x) * (holder.position.z - orange.root.position.z)
      ) || 1
    : target.x - centre(-target.z, i) > 0
      ? 1
      : -1
  // Previews look down-course so left and right match the recipient's
  // perspective. Keepsakes look back from the photographer's side.
  const along = shot.preview ? 1 : -1
  lens.position.copy(target)
  lens.position.z += distance * along
  lens.position.x += side * (two ? 2.9 : 2.1) * along + (move?.side ?? 0) * 0.5
  lens.position.y += shot.preview ? 2.22 : 0.12
  if (shot.preview && move?.kind === 'spray') target.x += 0.9 * move.side
  const eye = -lens.position.z
  lens.position.y = Math.max(lens.position.y, surface(eye, lens.position.x - centre(eye, i), i) + 1.1)
  lens.lookAt(target)
  const left = shot.blue ? blue : orange,
    right = shot.orange ? orange : blue
  pairFraming()(lens, left, right, 0, 1)
  lens.updateProjectionMatrix()
  return lens
}

export function developPrint(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  lens: T.PerspectiveCamera,
  post: ReturnType<typeof vignette>,
  index: number
) {
  const width = 1116,
    height = 720
  const output = new T.WebGLRenderTarget(width, height, { depthBuffer: false })
  const w = post.target.width,
    h = post.target.height
  const u = post.u
  u.sunset.value = +(index === 1)
  u.night.value = index === 2 ? 0.81 : 0
  u.era.value = index
  u.cold.value =
    u.steam.value =
    u.gliding.value =
    u.fog.value =
    u.memory.value =
    u.glow.value =
    u.rush.value =
    u.powder.value =
    u.speed.value =
      0
  post.resize(width, height)
  renderer.setRenderTarget(post.target)
  renderer.render(scene, lens)
  renderer.setRenderTarget(output)
  renderer.render(post.scene, post.camera)
  const pixels = new Uint8Array(width * height * 4)
  renderer.readRenderTargetPixels(output, 0, 0, width, height, pixels)
  renderer.setRenderTarget(null)
  post.resize(w, h)
  output.dispose()
  const photo = document.createElement('canvas')
  photo.width = width
  photo.height = height
  const ctx = photo.getContext('2d')!
  const image = ctx.createImageData(width, height)
  for (let j = 0; j < height; j++) {
    const offset = 4 * width * (height - j - 1)
    image.data.set(pixels.subarray(offset, offset + width * 4), j * width * 4)
  }
  ctx.putImageData(image, 0, 0)
  return photo.toDataURL('image/jpeg', 0.92)
}

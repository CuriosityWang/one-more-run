import * as T from 'three'
import { mix, smooth } from './course'
import { Paint } from './paint'
import type { skier } from './skier'
import type { Tow } from './tow'

type Rider = ReturnType<typeof skier>

// Work from both posed gloves. Using the skiers' centres would put the
// basket through a jacket on the inside edge and leave it behind on turns.
export function sharedPole(scene: T.Scene, mat: T.Material, a: Rider, b: Rider) {
  const p = new Paint()
  p.pole([0, 0, -0.13], [0, 0, 1.18], 0.035, 0x243c54, 0.026)
  p.pole([0, 0, 0.08], [0, 0, 0.88], 0.038, 0xfdb62b, 0.03)
  p.pole([0, 0, 0.85], [0, 0, 1.06], 0.05, 0x502923)
  p.oval([0, 0, 1.1], [0.11, 0.11, 0.03], 0xf45f1f)
  const bar = p.draw(mat)
  scene.add(bar)
  const elbow = new T.Vector3(),
    dir = new T.Vector3()
  const z = new T.Vector3(0, 0, 1)
  return (pole: Tow) => {
    bar.visible = pole.active
    if (!pole.leader) return
    const leader = pole.leader.side > 0 ? a : b
    const rear = leader === a ? b : a
    const grip = leader.pole(pole.hand)
    grip.visible = false
    grip.getWorldPosition(bar.position)
    rear.pole(-pole.hand).getWorldPosition(elbow)
    dir.subVectors(elbow, bar.position)
    const span = dir.length()
    const bound = smooth(pole.clasp, 0, 0.18)
    bar.scale.z = mix(1.35, span, bound)
    bar.quaternion.setFromUnitVectors(z, dir.normalize())
  }
}

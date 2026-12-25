import { mix, smooth } from './course.ts'
import { funeral } from './funeral.ts'

export const axleY = 0.72,
  eyeZ = -2.02
const wheelbase = 2.28

// The ridge passes under the front roller, the belly, then the rear roller.
// Snow compacts between the two belts. The rear bogie drops off the hard lip.
function tracks(t: number) {
  const { bump, impact } = funeral
  const rock = smooth(t, bump + 0.07, impact - 0.095)
  const front = 0.43 * smooth(t, bump - 0.335, bump + 0.03) * (1 - rock)
  const rear =
    (0.32 * rock + 0.16 * smooth(t, impact - 0.17, impact)) * (1 - smooth(t, impact + 0.025, impact + 0.215))
  return { front, rear }
}

// Integrate the two sprung supports once, in seconds, independently of render
// rate. Repainting a paused frame or seeking to the insert must give the same pose.
const hz = 240
const start = funeral.bump - 0.4
function spring() {
  let height = 0,
    speed = 0
  return (road: number) => {
    const omega = 2 * Math.PI * 2.5,
      damping = 0.22
    speed += (omega * omega * (road - height) - 2 * damping * omega * speed) / hz
    height += speed / hz
    return height
  }
}
const nose = spring(),
  tail = spring()
const ride = Array.from({ length: Math.ceil((funeral.wide - start) * hz) + 2 }, (_, i) => {
  const wheels = tracks(start + i / hz)
  const front = nose(wheels.front),
    rear = tail(wheels.rear)
  return { lift: (front + rear) / 2, pitch: Math.atan2(rear - front, wheelbase) }
})

export function suspension(t: number) {
  const wheels = tracks(t)
  const u = (t - start) * hz
  let lift = 0,
    pitch = 0
  if (u > 0 && t < funeral.wide) {
    const i = Math.floor(u),
      a = ride[i],
      b = ride[i + 1]
    lift = mix(a.lift, b.lift, u - i)
    pitch = mix(a.pitch, b.pitch, u - i)
  }
  return {
    trackLift: (wheels.front + wheels.rear) / 2,
    trackPitch: Math.atan2(wheels.rear - wheels.front, wheelbase),
    lift,
    pitch,
    hookY: axleY + lift - eyeZ * Math.sin(pitch),
    hookZ: eyeZ * Math.cos(pitch)
  }
}

const launch = suspension(funeral.pin).hookY
// The loose pin inherits the speed of the rising fork, then coasts when
// the springs arrest the chassis. No additional launch impulse.
const speed = (launch - suspension(funeral.pin - 1 / hz).hookY) * hz
const ground = 0.054
const gravity = 9.81
// The shaft has to slide through the upper plate before it can tumble.
export const clearPlate = funeral.pin + 0.22
export function pinFlight(age: number) {
  const t = age - funeral.pin
  return Math.max(ground, launch + t * (speed - (gravity * t) / 2))
}

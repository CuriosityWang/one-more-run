// Shot boundaries in the supplied 30 fps reference. Frame 50 is the
// first unobstructed view of the handle, 218 the last loss of contact.
export const gripFrames = {
  fps: 30,
  first: 50,
  caught: 60,
  brake: 72,
  edge: 84,
  pull: 119,
  pine: 151,
  eyes: 168,
  return: 186,
  unclasp: 191,
  rim: 197,
  empty: 218,
  fork: 218 + 0.45 * 30
} as const

export function gripShot(frame: number) {
  const g = gripFrames
  if (frame < g.first) return 'approach'
  if (frame < g.brake) return 'handle'
  if (frame < g.edge) return 'wedge'
  if (frame < g.pull) return 'skis'
  if (frame < g.pine) return 'strain'
  if (frame < g.eyes) return 'pine'
  if (frame < g.return) return 'eyes'
  if (frame < g.empty) return 'slip'
  if (frame < g.fork) return 'slip_hand'
  return 'fork'
}

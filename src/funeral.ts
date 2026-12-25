// Time is counted from the gold medal cut. The three vehicle shots share
// one trajectory, including the short interval when only the hitch is in view.
export const funeral = {
  mourners: 0.89,
  empty: 1.55,
  tow: 4.45,
  bump: 5.12,
  impact: 6.21,
  close: 6.38,
  pin: 6.68,
  release: 6.84,
  drop: 7.38,
  wide: 7.62,
  crowd: 11.65,
  turn: 12.48,
  glance: 13.05,
  skis: 13.45,
  resolve: 14.28,
  prompt: 15.02
} as const

export const departure = { buckle: 0.48, push: 0.88, chase: 1.6 } as const

export function funeralShot(time: number) {
  if (time < funeral.mourners) return 'gold'
  if (time < funeral.empty) return 'mourners'
  if (time < 2.48) return 'empty_seat'
  if (time < 3.94) return 'silver'
  if (time < funeral.tow) return 'breath'
  if (time < funeral.close) return 'tow'
  if (time < funeral.wide) return 'hitch'
  if (time < funeral.crowd) return 'split'
  if (time < funeral.turn) return 'alarm'
  if (time < funeral.glance) return 'turn'
  if (time < funeral.skis) return 'silver'
  if (time < funeral.resolve) return 'skis'
  return 'resolve'
}

export function departureShot(time: number) {
  if (time < departure.buckle) return 'grab_skis'
  if (time < departure.push) return 'buckle'
  return 'push_off'
}

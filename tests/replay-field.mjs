// Diagnostic runner only. The public game has no route selectors or debug URLs.
// node --experimental-strip-types tests/replay-field.mjs roof 60 > roof.json
import { MeadowPlay } from '../src/meadowPlay.ts'
import { angleDelta, pineLine, pipe, roof } from '../src/snowPark.ts'

const [name = 'hat', arg = '60'] = process.argv.slice(2)
const hz = Number(arg)
const durations = {
  hat: 11,
  idle: 12,
  miss: 11,
  clash: 11,
  decline: 50,
  lake: 17,
  wide: 17,
  trees: 17,
  roof: 35,
  bridge: 26,
  short: 27,
  ball: 28,
  dodge: 28,
  friend: 28,
  lift: 44,
  lever: 16,
  leverSlow: 33,
  joint: 13,
  pass: 14,
  pull: 19,
  save: 19,
  escape: 18,
  flurry: 18,
  wood: 45,
  woodMiss: 45,
  off: 40,
  sunrise: 52,
  watch: 20
}
if (!Object.hasOwn(durations, name) || ![20, 30, 60, 90, 120, 144].includes(hz))
  throw Error('请选择 ' + Object.keys(durations).join(' / ') + ' 及 20、30、60、90、120、144 Hz')
const inputs = [],
  events = [],
  paths = []
const round = (n) => Math.round(n * 1000) / 1000
const at = (p) => [round(p.x), round(p.s), round(p.y)]
const field = new MeadowPlay((cue, run, pan) => {
  if (cue === 'roll') return
  const shot = cue === 'powder_sweep' ? field.duel.throws.find((q) => q.started && !q.outcome) : null
  events.push({
    t: round(run.time),
    cue,
    hat: field.hat,
    chuan: at(a),
    xiaoman: at(b),
    pan,
    target: shot ? [round(shot.goal.x), round(-shot.goal.z)] : undefined
  })
})
const a = field.chuan,
  b = field.xiao
const aim = (x, reach = 14, k = 1.95) =>
  Math.max(-1, Math.min(1, angleDelta(Math.atan2(x - a.x, reach), a.heading) * k))
let held = false,
  tossed = false,
  answer = -10,
  turnUntil = -1,
  side = 1,
  old = '',
  kicked = false,
  loaded = -1,
  boarded = false
for (let i = 0; i < hz * durations[name]; i++) {
  const t = i / hz,
    s = a.s
  let steer = 0,
    tuck = false,
    prank = false
  switch (name) {
    case 'lever':
    case 'leverSlow':
      steer = aim(s < 39 ? 1.54 : s < 55 ? -30 : -54.76, 13, 1.86)
      tuck = name === 'lever'
      break
    case 'joint':
    case 'pass': {
      const swing = field.tow
      const entry = name === 'joint' ? 29 : 54
      steer = swing.active
        ? swing.joined
          ? swing.turn * 0.59
          : 0
        : aim(s < entry ? 1.54 : s < 87 ? -19 : -24, 13, 1.93)
      if (swing.charged && loaded < 0) loaded = t
      tuck = loaded < 0 || t - loaded < 0.115
      break
    }
    case 'pull':
    case 'save':
    case 'escape':
    case 'flurry': {
      const age = t - field.slide.started
      const h = a.x < 43 ? 1.55 : Math.atan2(58 - a.x, Math.max(10, 32 - s))
      steer = field.slide.running
        ? name === 'escape' && age > 0.55
          ? Math.max(-1, Math.min(1, angleDelta(1.25, a.heading) * 2.14))
          : 0
        : Math.max(-1, Math.min(1, angleDelta(h, a.heading) * 1.96))
      if (field.slide.running)
        tuck = name === 'save' ? age > 1.18 : name === 'pull' && (age < 1.05 || age > 1.45)
      break
    }
    case 'wood':
    case 'woodMiss':
    case 'off': {
      const sled = field.sled
      if (sled.riding) {
        boarded = true
        tuck = name === 'wood' && sled.raised > 0.21
        prank = name === 'off' && sled.progress > 32
      } else if (!boarded) {
        steer = s > 600 ? 0 : aim(s < 245 ? 1.54 : s < 404 ? 7 : s < 511 ? -3 : 8)
        if (sled.ready && loaded < 0) loaded = t
        tuck = s < 539 || (loaded >= 0 && t - loaded > 0.72)
      }
      break
    }
    case 'watch':
      steer = s > 131 ? 0 : aim(s < 44 ? 1.54 : s < 92 ? -32 : -42, 12)
      tuck = s < 70
      break
    case 'sunrise':
      if (field.lift.riding) boarded = true
      else if (boarded) {
        tuck = true
        steer = aim(s < 44 ? 1.54 : s < 84 ? -25 : -40, 12)
      } else {
        steer = s > 593 ? 0 : aim(s < 248 ? 1.54 : s < 400 ? 7 : s < 505 ? -3 : s < 566 ? 6 : 18.5)
        tuck = s < 543
      }
      break
    case 'hat':
    case 'miss':
    case 'clash':
      if (t >= 3.17 && !tossed && field.canSpray) prank = tossed = true
      if (field.duel.warning && answer < 0) answer = t
      if (name === 'miss') tuck = answer >= 0 && t - answer < 0.88
      if (name === 'clash' && t - answer > 0.88 && field.duel.warning && !kicked) prank = kicked = true
      break
    case 'decline':
      if (field.friend.offering && t > turnUntil + 1) turnUntil = t + 3.8
      steer = t <= turnUntil ? -1 : Math.max(-1, Math.min(1, angleDelta(0, a.heading) * 1.9))
      break
    case 'lake':
    case 'wide':
    case 'trees': {
      const v = s + 16
      const ice = v < 75 ? 0 : v < 121 ? -13 : v < 161 ? -11 : v < 193 ? -7 : -2
      const wide = v < 75 ? 0 : v < 159 ? -11 : v < 199 ? -43 : -2
      steer = aim(name === 'trees' ? pineLine(v) : name === 'wide' ? wide : ice, 12, 1.85)
      tuck = true
      if (s > 218 && !tossed && field.canSpray) prank = tossed = true
      break
    }
    case 'roof':
    case 'bridge':
    case 'short':
    case 'lift': {
      const high = name === 'roof' || name === 'short'
      const target = s < 248 ? 1.54 : s < 400 ? (high ? -14 : 7) : s < 505 ? -3 : s < 566 ? 6 : 22
      steer = s > 594 ? 0 : aim(target)
      tuck = (s < 543 || name === 'roof') && (name !== 'short' || s < 258 || s > 326)
      if (a.onRoof && s > roof.eave - 1.6 && !kicked) tuck = false
      if (!tuck && a.onRoof) kicked = true
      if (a.jump === 'roof' && a.airborne && a.pose.airTime > 0.12) steer = 1
      if (name === 'roof' && s > 413 && s < 547) {
        if (a.airborne && a.jump === 'wall') side = Math.sign(pipe.x - a.x)
        steer = side
      }
      if (field.lift.riding) {
        steer = 0
        tuck = false
      }
      break
    }
    case 'ball':
    case 'friend':
    case 'dodge': {
      const route = name === 'ball' ? 22 : name === 'friend' ? 28 : 20.18
      const goal = s < 213 ? 1.54 : s < 230 ? 14 : s < 249 ? 22.42 : s < 281 ? 22 : route
      steer = aim(goal, s < 249 ? 11 : 8, 2)
      tuck = s < 188
      break
    }
  }
  inputs.push([steer, +tuck, +prank])
  field.tick(1 / hz, { steer, tuck, prank, pressed: tuck && !held, released: !tuck && held, grab: false })
  held = tuck
  const status = [
    field.hat,
    field.friend.intent,
    field.duel.throws.at(-1)?.outcome || '',
    a.airborne ? a.jump : a.onRoof ? 'deck' : 'snow',
    field.ball.hit,
    field.lift.riding,
    field.tow.joined,
    field.sled.riding,
    field.slide.result || '',
    field.park.light,
    field.rockers.decks.map((d) => d.launched).join(':'),
    field.lift.atStop || ''
  ].join('/')
  if (status !== old || i % Math.round(hz / 10) === 0) {
    paths.push([round(field.run.time), ...at(a), ...at(b), round(a.pose.speed), round(a.pose.spin), status])
    old = status
  }
}
console.log(JSON.stringify({ name, hz, seed: 655, events, paths, inputs }))

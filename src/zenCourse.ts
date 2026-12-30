import { clamp, damp, mix, random, smooth } from './course.ts'
import { launchPelt, movePelt, type Pelt } from './snowball.ts'
import { FieldSkier } from './fieldSkier.ts'
import type { DualInput, MeadowAction, PlayerInput } from './meadowPlay.ts'
import { Run } from './race.ts'

export const sectionLength = 600
export const stationMetres = 520
export const summitTime = 12
export const firstSun = 2.5
export const fullSun = 10.5
export const rideDuration = summitTime + 2.4
const invitation = [
  '小满：看见那座山了吗？',
  '阿川：怎么？',
  '小满：敢从上面滑下来吗？',
  '阿川：你先别摔了。'
]
export const originSpacing = 4000
export const range = { behind: 80, ahead: 360 }
export const zenNames = ['晨雾白桦林', '落日金云岭', '星夜蓝冰湖', '极光破晓谷'] as const
export const season = (index: number) => ((index % 4) + 4) % 4
export const sector = (s: number) => Math.floor(s / sectionLength)
export const originAt = (s: number) => Math.floor(s / originSpacing) * originSpacing
export const ease = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * t * (10 + t * (-15 + t * 6))
}
export const archSpacing = 25
export const lanternAt = (s: number) => s % archSpacing === 0 && lightAt(s, 3) > 0.42
const hillocks = [
  [132, 282],
  [156, 250, 428],
  [108, 353, 450]
]
const wonders = ['clouds', 'herd', 'shower'] as const
// Shuffle the three looks in blocks. Each comes round before it repeats,
// and visiting a chunk early for the camera never consumes a random draw.
function pick(seed: number, lap: number) {
  const first = Math.floor(random(seed)() * 3)
  const reverse = random(seed ^ Math.imul(Math.floor(lap / 3) + 1, 0x9e3779b9))() < 0.5
  return (((first + (reverse ? -lap : lap)) % 3) + 3) % 3
}
// The slowest skier in a split view must clear the chimney as well.
export const winterRail = { beyondLip: 24, deck: 4.4 }
const grade = 0.151
export const lakeGrade = 0.014
// A thin sheet of ice in the first clearing shares the glacial lake's
// grade, so the same reflection plane works for the two skiers.
export const inletEnd = 32
const inletPlane = (s: number) => 0.59 - lakeGrade * s
const tau = Math.PI * 2
const winterSlope = (s: number) => -grade * s + 0.59 * Math.cos(s * 0.022)
export const iceFall = { drop: 24, depth: 12, flight: 2.55, end: 430 }
const lakePlane = (s: number, lip: number) =>
  winterSlope(lip) - 2.6 + 2.3 - iceFall.drop - lakeGrade * (s - lip - iceFall.depth)

// The day turns before a boundary, and only the landscape changes. The
// random contribution and its first two derivatives vanish at both ends.
export function lightAt(s: number, kind: number) {
  // Behind the first clearing there is no preceding winter night.
  if (s < 56) return +(kind === 0)
  const i = sector(s + 56)
  const u = ease(s, i * sectionLength - 56, i * sectionLength + 56)
  if (season(i) === kind) return u
  if (season(i - 1) === kind) return 1 - u
  return 0
}

interface Shape {
  index: number
  variation: number
  wonder: (typeof wonders)[number] | undefined
  lip: number
  hops: number[]
  iceLip: number
  amplitude: number
  phase: number
  hill: number
}
export class ZenCourse {
  readonly seed: number
  private readonly cache: (Shape | undefined)[] = new Array(4)
  constructor(seed = 351962) {
    this.seed = seed
  }
  shape(index: number) {
    const slot = index & 3
    const cached = this.cache[slot]
    if (cached?.index === index) return cached
    const rng = random(this.seed + Math.imul(57413, index))
    const lap = Math.floor(index / 4),
      kind = season(index)
    const variation = pick(this.seed + Math.imul(10847, kind + 1), lap)
    const feature = pick(this.seed ^ 0x71c2f, lap)
    const chunk = {
      index,
      variation,
      wonder: feature + 1 === kind ? wonders[feature] : undefined,
      lip: index * sectionLength + 249 + variation * 47,
      hops: hillocks[variation],
      iceLip: index * sectionLength + 78 + variation * 14,
      amplitude: 7 + rng() * 5,
      phase: rng() * tau,
      hill: 1.25 + 1.6 * rng()
    }
    this.cache[slot] = chunk
    return chunk
  }
  center(s: number) {
    const i = sector(s),
      p = this.shape(i),
      u = s / sectionLength - i
    const wave = Math.sin(Math.PI * u) ** 4
    const bend =
      p.variation === 0
        ? Math.sin(tau * u + p.phase)
        : p.variation === 1
          ? 0.87 * Math.sin(tau * 2 * u + p.phase)
          : Math.sin(tau * u + p.phase) + 0.36 * Math.sin(3 * tau * u - p.phase)
    return 8.3 * Math.sin(s * 0.014) + 4.1 * Math.sin(s * 0.025) + p.amplitude * wave * bend
  }
  heading(s: number) {
    return this.center(s + 0.5) - this.center(s - 0.5)
  }
  polishAt(s: number) {
    if (s < inletEnd) return 1 - smooth(s, 19, inletEnd)
    const i = sector(s)
    if (season(i) !== 2) return 0
    const lip = this.shape(i).iceLip
    return smooth(s, lip - 10, lip + 2) * (1 - smooth(s - i * sectionLength, iceFall.end - 12, iceFall.end))
  }
  mirrorHeight(s: number) {
    if (s <= inletEnd) return inletPlane(s)
    return lakePlane(s, this.shape(sector(s)).iceLip)
  }
  height(s: number) {
    if (s <= inletEnd) return inletPlane(s)
    const i = sector(s),
      d = s - i * sectionLength,
      kind = season(i),
      p = this.shape(i)
    const envelope = Math.sin((Math.PI * d) / sectionLength) ** 4
    const base = winterSlope(s)
    if (kind === 2) {
      const lip = p.iceLip
      const plane = lakePlane(s, lip)
      if (s >= lip + iceFall.depth) return mix(plane, base, ease(d, iceFall.end, sectionLength))
      // The cubic run-in leaves both boundary derivatives alone. Its
      // growing grade absorbs the upsweep without any uphill lip.
      const approach = base - 2.6 * (d / (lip - i * sectionLength)) ** 3 + 2.3 * ease(s, lip - 28, lip)
      return mix(approach, plane, ease(s, lip, lip + iceFall.depth))
    }
    if (kind === 1) {
      // A rounded lip, a real fourteen-metre step, then a long gentle receiving slope.
      const ridge = p.lip - i * sectionLength
      const lip = ease(d, ridge - 34, ridge) * (1 - ease(d, ridge, ridge + 10))
      const descent = ease(d, ridge, ridge + 13) * (1 - ease(d, ridge + 21, sectionLength))
      return (
        base +
        2.46 * lip -
        (13.4 + 1.1 * p.variation) * descent +
        envelope * Math.sin(d * 0.027 + p.phase) * 0.54
      )
    }
    let ripple = 0
    if (kind === 0) {
      for (const jump of p.hops) ripple += 1.25 * ease(d, jump - 24, jump) * (1 - ease(d, jump, jump + 26))
    } else ripple = envelope * 0.52 * Math.sin(d * (0.023 + 0.009 * p.variation) + p.phase)
    const y = base + envelope * p.hill * Math.cos(d * 0.033 + p.phase) + ripple
    return s < 103 ? mix(inletPlane(s), y, ease(s, inletEnd, 103)) : y
  }
  width(s: number) {
    return 13 + 11 * lightAt(s, 2) + 4 * lightAt(s, 3)
  }
  ice(s: number, x: number) {
    const i = sector(s)
    const p = this.shape(i)
    const wave = Math.sin(Math.PI * (s / sectionLength - i)) ** 4
    const lane = 5.1 * Math.sin(s * 0.039) + wave * (p.variation - 1) * 3.2 * Math.sin(s * 0.019)
    const distance =
      p.variation === 2
        ? mix(Math.abs(x - lane), Math.min(Math.abs(x - lane), Math.abs(x + lane)), wave)
        : Math.abs(x - lane)
    const cover =
      lightAt(s, 2) * (1 - smooth(Math.abs(x) - wave * (p.variation - 1) * 2 * Math.sin(s * 0.025), 15, 21)) +
      lightAt(s, 0) * (1 - smooth(distance, 1.9, 4.2)) * smooth(Math.sin(0.024 * s), -0.85, -0.15)
    if (s >= inletEnd) return cover
    const shore = Math.abs(x + 0.74 * Math.sin(s * 0.38))
    const frozen = (1 - smooth(shore, 5.1, 10.3)) * (1 - smooth(s, 13, inletEnd))
    return Math.max(frozen, cover)
  }
  surface(s: number, x: number) {
    const off = Math.max(0, Math.abs(x) - this.width(s))
    const bank = (smooth(off, 0, 12) * 2.9 + smooth(off, 7, 36) * 3.22) * mix(0.39, 1, smooth(s, 25, 90))
    const abyss = lightAt(s, 1) * smooth(Math.abs(x), 12, 57) * 32
    // Give the lodge a level apron outside the skiable half-width.
    const at = sector(s) * sectionLength + stationMetres
    const terrace = x > 0 ? smooth(off, 0, 2) * smooth(off, 24, 14) * smooth(Math.abs(s - at), 21, 7) : 0
    const height = this.height(s) + bank - abyss
    return terrace ? mix(height, this.height(at), terrace) : height
  }
  get cacheSize() {
    return this.cache.filter(Boolean).length
  }
}

const gravity = 9.81
const step = 1 / 120
const shortJump = 1.39
const motion = () => ({ steer: 0, tuck: false, pressed: false, released: false, action: false })
const capture = (out: PlayerInput, input: PlayerInput) => {
  out.steer = input.steer
  out.tuck = input.tuck
  out.pressed ||= !!input.pressed
  out.released ||= !!input.released
  out.action ||= !!input.action
}
const clear = (out: PlayerInput) => {
  out.pressed = out.released = out.action = false
}

export class ZenPlay {
  readonly course: ZenCourse
  readonly run = new Run(1)
  readonly chuan = new FieldSkier(1, this.run.blue, -1.85)
  readonly xiao = new FieldSkier(-1, this.run.orange, 1.85)
  readonly pair = [this.chuan, this.xiao]
  readonly pelts: Pelt[] = []
  soloAssist = true
  origin = 0
  originY = 0
  ribbonStrength = 1
  charge = 0
  private remainder = 0
  private carve = 0
  private sign = 0
  // At the foot of the mountain the light keeps moving, the skis do not.
  // Waiting never advances the course clock or consumes any of the ski tutorial.
  atFoot = false
  waited = 0
  get morningTime() {
    return this.waited + this.run.time + Math.max(0, this.liftTime)
  }
  get daylight() {
    return smooth(this.morningTime, 22, 38)
  }
  get firstView() {
    return this.station === stationMetres ? 1 - smooth(this.run.time, 0, 1.85) : 0
  }
  get vistaName() {
    if (this.atSummit) return '雪山之巅'
    if (this.riding) return '上山缆车'
    if (this.atFoot) {
      if (this.waited < firstSun) return '雪山之下'
      if (this.daylight === 1) return '清晨雪山'
      return '日照金山'
    }
    return zenNames[season(sector(this.progressS))]
  }
  get quietView() {
    return this.atFoot ? this.waited < fullSun : this.stopped
  }
  watchDawn() {
    this.atFoot = true
    this.ribbonStrength = 0
    for (const f of this.pair) {
      f.pose.speed = 0
      f.rest = true
    }
  }
  depart() {
    this.atFoot = false
    this.chuan.rest = this.xiao.rest = false
  }
  viewing = false
  liftTime = -1
  get riding() {
    return this.liftTime >= 0
  }
  get atSummit() {
    return this.liftTime >= summitTime
  }
  get disembark() {
    return this.liftTime >= rideDuration
  }
  get station() {
    return sector(this.progressS) * sectionLength + stationMetres
  }
  get boarding() {
    if (this.viewing || this.riding) return false
    const gate = this.station
    const entered = (f: FieldSkier) =>
      gate - f.s <= 10 &&
      gate - f.s >= -5 &&
      f.offset >= this.course.width(f.s) - 8 &&
      f.steeredS >= gate - 130
    return entered(this.chuan) || (!this.soloAssist && entered(this.xiao))
  }
  // Hear the invitation once. People setting off immediately will hear it
  // at the original clearing instead, with Xiaoman pointing above the trees.
  private get invitationPhase() {
    return this.waited >= fullSun ? (this.morningTime - fullSun - 0.8) / 2.65 : (this.progressS - 222) / 39
  }
  get peakGesture() {
    const phase = this.invitationPhase
    if (!this.soloAssist || this.viewing || this.run.time - this.waveAt <= 1.5) return 0
    // The summit is between us on the ice and to our right in the trees.
    // Keep the same hand if we push off halfway through the gesture.
    const hand = this.waited >= fullSun ? -1 : 1
    return hand * smooth(phase, 0, 0.18) * (1 - smooth(phase, 0.72, 1))
  }
  get banner() {
    if (this.viewing || this.riding) return ''
    const s = this.progressS
    const line = Math.floor(this.invitationPhase)
    if (line >= 0 && line < invitation.length) return invitation[line]
    const ahead = this.station - s
    if (ahead > 130 || ahead < 42) return ''
    return s < sectionLength ? '向右滑进缆车站　→' : '缆车站　→'
  }
  private braking = false
  panorama = 0
  breeze = 0
  drift = 0
  glance = 0
  private lastControl = 0
  private sideBySide = 0
  private pointedSector = -1
  private pointAt = -10
  private waveAt = -10
  private iceAt = -10
  private turnAt = -10
  private degree = 0
  private initiator = 1
  private linkedAt = -10
  private action: MeadowAction
  private left = motion()
  private right = motion()
  constructor(action: MeadowAction, seed?: number, section = 0) {
    this.course = new ZenCourse(seed)
    this.action = action
    const start = section * sectionLength + 8
    this.origin = originAt(start)
    this.originY = this.course.height(this.origin)
    for (const f of this.pair) {
      f.pose.speed = section === 0 ? 17 : 20
      f.s = f.pose.s = start
      f.x = this.course.center(f.s) + f.offset
      f.z = this.origin - f.s
      f.y = f.ground = this.course.surface(f.s, f.offset) - this.originY
    }
  }
  get progressS() {
    return (this.chuan.s + this.xiao.s) * 0.5
  }
  get meteorShower() {
    const s = this.progressS
    if (this.course.shape(sector(s)).wonder !== 'shower') return 0
    const d = s % sectionLength
    return smooth(d, 90, 146) * (1 - smooth(d, 354, 405))
  }
  get nearby() {
    const minutes = Math.floor((this.run.time + step / 2) / 60)
    return minutes ? '这一趟，陪你滑了 ' + minutes + ' 分钟' : '这一趟，陪你滑了不到一分钟'
  }
  get stopped() {
    return this.chuan.rest && this.xiao.rest
  }
  toggleView() {
    this.viewing = !this.viewing
    this.braking = false
    this.resetControls()
    this.lastControl = this.run.time
    this.chuan.rest = this.xiao.rest = false
  }

  // Never interrupt a solved flight or lose the speed needed to cross
  // the rail / ice falls. Wait for both boards to reach an open runout.
  private clearToStop(f: FieldSkier) {
    if (f.airborne) return false
    const i = sector(f.s)
    const shape = this.course.shape(i)
    const ahead = (s: number) => s > f.s && s - f.s < 34
    if (season(i) === 0) return !shape.hops.some((h) => ahead(h + i * sectionLength))
    if (season(i) === 1) return !ahead(shape.lip)
    if (season(i) === 2) return !ahead(shape.iceLip)
    return true
  }

  toggleSoloAssist() {
    this.resetControls()
    return (this.soloAssist = !this.soloAssist)
  }
  resetControls() {
    clear(this.left)
    clear(this.right)
    this.chuan.steeredS = this.xiao.steeredS = -100
    this.carve = this.chuan.charge = this.xiao.charge = 0
  }
  tick(dt: number, input: DualInput) {
    if (this.atFoot) {
      this.waited += dt
      return
    }
    if (this.riding) {
      this.liftTime += dt
      return
    }
    if (
      input.blue.steer ||
      input.blue.tuck ||
      input.blue.action ||
      input.blue.released ||
      input.orange.steer ||
      input.orange.tuck ||
      input.orange.action ||
      input.orange.released
    )
      this.lastControl = this.run.time
    this.remainder += dt
    capture(this.left, input.blue)
    capture(this.right, input.orange)
    while (this.remainder + 1e-9 >= step) {
      this.advance(step)
      this.remainder -= step
      clear(this.left)
      clear(this.right)
    }
  }
  private advance(dt: number) {
    const { chuan: a, xiao: b, run, course } = this
    run.time += dt
    const t = run.time
    const startS = this.progressS
    this.breeze = smooth(Math.sin(t * 0.33 - 1.05), 0.08, 0.92)
    this.drift += this.breeze * dt * 5.6
    const wide = this.stopped || t - this.lastControl >= 7.5
    this.panorama = damp(this.panorama, +wide, wide ? 0.73 : 4, dt)
    if (this.viewing) {
      this.braking ||= this.clearToStop(a) && this.clearToStop(b)
      this.left.steer = this.right.steer = 0
      this.left.tuck = this.right.tuck = this.left.released = this.right.released = false
    }
    // Only a player's right-hand turn on this approach counts. The guide
    // may line up under the flags without booking the other skier a ride.
    if (this.left.steer > 0.18) a.steeredS = a.s
    if (!this.soloAssist && this.right.steer > 0.18) b.steeredS = b.s
    if (this.soloAssist) {
      const side = b.offset >= a.offset ? 1 : -1
      const edge = course.width(b.s) - 1.6
      const target = clamp(a.offset + side * (3.64 - 1.55 * this.breeze), -edge, edge)
      const ahead = this.station - this.progressS
      const follow = clamp(this.left.steer * 0.91 + (target - b.offset) * 0.29, -1, 1)
      const guide = smooth(ahead, 0, 15) * (1 - smooth(ahead, 78, 130))
      const approach = edge - 1.6 - 2.4 * smooth(a.offset, edge - 4, edge - 1)
      this.right.steer = mix(follow, clamp((approach - b.offset) * 0.38, -1, 1), guide)
      this.right.tuck = this.left.tuck
      this.right.pressed = this.left.pressed
      this.right.released = this.left.released
      if (this.viewing) this.right.steer = 0
    }
    if ((this.left.action || this.right.action) && t - this.waveAt > 1.5) {
      this.waveAt = t
      this.initiator = this.left.action ? 1 : -1
      this.pointAt = -10
      this.action('winter_wave', run, -0.45 * this.initiator)
    }
    this.ski(a, b, this.left, dt)
    this.ski(b, a, this.right, dt)
    const delta = b.offset - a.offset
    if (Math.abs(a.s - b.s) < 1.24 && Math.abs(delta) < 1.36) {
      const push = (1.36 - Math.abs(delta)) * 0.5 * Math.sign(delta || 1)
      a.offset -= push
      b.offset += push
    }
    // Both people, geometry, the snow and the camera use the same origin.
    // Simulation distances and animation clocks remain continuous.
    const origin = originAt(this.progressS)
    if (origin !== this.origin) {
      const y = course.height(origin)
      for (const f of this.pair) {
        f.y += this.originY - y
        f.ground += this.originY - y
      }
      for (const p of this.pelts) {
        p.z += origin - this.origin
        p.y += this.originY - y
      }
      this.originY = y
      this.origin = origin
    }
    for (const f of this.pair) {
      f.x = course.center(f.s) + f.offset
      f.z = this.origin - f.s
      f.pose.x = f.offset
    }
    if (this.left.action) this.toss(a, b)
    if (this.soloAssist ? b.hitAt > b.thrownAt && t - b.hitAt > 1.07 : this.right.action) this.toss(b, a)
    for (const f of this.pair) {
      const side = (b.x < a.x ? -1 : 1) * f.side
      f.tap = side * Math.sin(Math.PI * clamp((t - f.thrownAt) / 0.5, 0, 1))
    }
    for (let i = this.pelts.length - 1; i >= 0; i--) {
      const p = this.pelts[i]
      if (p.hit) {
        if (t - p.burstAt > 0.55) this.pelts.splice(i, 1)
        continue
      }
      const mate = p.owner === 1 ? b : a
      const contact = movePelt(p, mate, dt, t)
      if (contact === 'hit') {
        mate.buriedAt = mate.hitAt = t
        this.action('snowball_hit', run, -0.45 * mate.side)
      } else {
        const s = this.origin - p.z
        if (p.y + this.originY <= course.surface(s, p.x - course.center(s)) + 0.12) {
          p.hit = true
          p.burstAt = t
        }
      }
    }
    const span = Math.hypot(b.x - a.x, b.y - a.y, a.s - b.s)
    this.ribbonStrength = damp(this.ribbonStrength, (1 - smooth(span, 10, 17)) * 0.86, 5, dt)
    // The glance follows time spent side by side. A sighting belongs
    // to its actual section, even if we stop here or change cameras.
    this.sideBySide = this.soloAssist && span < 6 && Math.abs(a.s - b.s) < 2.5 ? this.sideBySide + dt : 0
    const glanceAge = this.sideBySide % 12
    this.glance = smooth(glanceAge, 6.1, 6.6) * (1 - smooth(glanceAge, 7.4, 8))
    const section = sector(this.progressS)
    const sight = course.shape(section).wonder
    const metres = this.progressS % sectionLength
    if (
      this.soloAssist &&
      this.pointedSector !== section &&
      t - this.waveAt > 1.8 &&
      ((sight === 'herd' && metres >= 184 && metres < 385) ||
        (sight === 'shower' && this.meteorShower > 0.56))
    ) {
      this.pointedSector = section
      this.pointAt = t
    }
    const pointing = t - this.pointAt
    b.point = this.soloAssist ? smooth(pointing, 0, 0.36) * (1 - smooth(pointing, 1, 1.45)) : 0
    const together = a.pose.lean * b.pose.lean > 0.21 && span < 13
    this.charge = damp(this.charge, +together, 3, dt)
    if (together && this.charge > 0.9 && t - this.linkedAt > 3.8) {
      this.linkedAt = t
      run.flow.hit('near')
    }
    const lead = !this.soloAssist && Math.abs(b.pose.lean) > Math.abs(a.pose.lean) ? b : a
    const lean = lead.pose.lean
    if (Math.abs(lean) > 0.44 && !lead.airborne) {
      if (this.sign !== Math.sign(lean)) {
        this.carve = 0
        this.sign = Math.sign(lean)
      }
      const before = this.carve
      this.carve += dt
      if (before < 0.45 && this.carve >= 0.45 && t - this.turnAt > 0.78) {
        this.turnAt = t
        this.playNote('winter_carve', lean * 0.55, 2)
      }
    } else if (Math.abs(lean) < 0.24) {
      if (this.carve >= 0.41) run.flow.hit('carve')
      this.carve = 0
    }
    run.ice = a.ice
    // The two riders share one phrase. Use a crossing, not the number
    // of rendered frames in the light, so the arch only sounds once.
    const gate = Math.floor(this.progressS / archSpacing) * archSpacing
    if (startS < gate && lanternAt(gate)) this.playNote('winter_arch', clamp(a.offset / 18, -0.6, 0.6), 1)
    const ice = (!a.airborne && a.ice > 0.62) || (!this.soloAssist && !b.airborne && b.ice > 0.62)
    if (ice && !this.viewing && t - this.iceAt > 2.05) {
      this.iceAt = t
      this.playNote('winter_ice', a.ice >= b.ice ? -0.31 : 0.31, 3)
    }
    run.flow.tick(dt, a.airborne ? 0 : a.ice, 0, 0, 0)
    run.salute.blue.side = delta > 0 ? 1 : -1
    run.salute.orange.side = -run.salute.blue.side
    run.salute.blue.pose(t - this.waveAt, this.initiator === 1 ? 0 : 0.42, 1)
    run.salute.orange.pose(t - this.waveAt, this.initiator === -1 ? 0 : 0.42, 1)
  }

  private toss(from: FieldSkier, mate: FieldSkier) {
    const t = this.run.time
    if (t - from.thrownAt < 0.72) return
    from.thrownAt = t
    const distance = Math.hypot(mate.x - from.x, mate.z - from.z)
    const flight = clamp(distance / 18, 0.42, 1.5)
    const s = mate.s + mate.pose.speed * flight
    const offset = mate.offset + mate.vx * flight * 0.65
    const x = this.course.center(s) + offset
    const ground = this.course.surface(s, offset) - this.originY
    const y = mate.airborne
      ? Math.max(ground, mate.y + mate.vy * flight - 0.5 * gravity * flight ** 2)
      : ground
    this.pelts.push(launchPelt(from, flight, x, y, this.origin - s, distance < 36))
    this.action('snowball_throw', this.run, -0.35 * from.side)
  }
  private playNote(cue: 'winter_ice' | 'winter_carve' | 'winter_arch', pan: number, step: number) {
    this.action(cue, this.run, pan, this.degree)
    this.degree = (this.degree + step) % 5
  }

  private ski(f: FieldSkier, partner: FieldSkier, input: PlayerInput, dt: number) {
    const { run: r, course: c } = this
    const a = f.pose,
      prev = f.s
    const angle = c.heading(f.s)
    const gap = partner.s - f.s
    a.tuck = damp(a.tuck, +input.tuck, 6, dt)
    f.ice = c.ice(f.s, f.offset)
    a.stomp = Math.max(0, a.stomp - dt)
    const wind = r.flow.tier * 0.46 + 2.4 * smooth(a.stomp, 0, 1.2)
    const together = this.soloAssist && f === this.xiao
    // Keep enough momentum to glide away after stopping, then ease into
    // the birches. The approach to the railway retains its original speed.
    const morning = (3 + 4.25 * smooth(f.s, 56, 110)) * (1 - smooth(f.s, 482, 595))
    const speed = together
      ? partner.pose.speed + clamp((gap + 0.48) * 1.86, -5, 5)
      : 20 -
        morning +
        6.7 * a.tuck +
        wind +
        2.15 * f.ice +
        clamp(gap * 0.76, -3.4, 5.6) +
        0.64 * Math.sin(r.time * 0.7 + f.side * 0.43)
    if (this.braking) {
      a.speed = Math.max(0, a.speed - 26 * dt)
      f.rest = a.speed === 0
    } else if (!f.airborne) a.speed = damp(a.speed, speed, together ? 6.2 : 2.94, dt)
    a.lean = damp(a.lean, input.steer, 7.9, dt)
    f.vx = damp(f.vx, input.steer * (f.airborne ? 4.7 : 10.6), f.airborne ? 4.8 : 9.1 - 3.2 * f.ice, dt)
    if (f.rest) f.vx = 0
    const edge = c.width(f.s) - 0.92
    f.offset = clamp(f.offset + f.vx * dt, -edge, edge)
    if (Math.abs(f.offset) >= edge && f.vx * f.offset > 0) f.vx = 0
    a.lateral = f.vx
    f.heading = damp(f.heading, Math.atan(angle + f.vx / Math.max(1, a.speed)), 10, dt)
    f.s = a.s = prev + a.speed * dt
    const ground = c.surface(f.s, f.offset) - this.originY
    const i = sector(prev)
    const shape = c.shape(i)
    const lake = season(i) === 2
    const lip = lake ? shape.iceLip : shape.lip
    const cliff = (lake || season(i) === 1) && prev <= lip && f.s >= lip
    const freeJump = input.released && f.charge > 0.17 && !f.airborne
    a.landing = Math.max(0, a.landing - dt * 3.5)
    const start = i * sectionLength
    const springs = season(i) === 0 && shape.hops.some((h) => prev < start + h && f.s >= start + h)
    f.charge = input.tuck && !f.airborne ? f.charge + dt : 0
    if (!f.airborne && (cliff || freeJump || springs)) {
      // When the lip is within a normal jump, use the far landing slope
      // for one continuous flight. A short arc aimed into the void would
      // fire the rider down through the approach, then launch them twice.
      const approach = (lip - prev) / a.speed
      // Count the contact tick: a jump landing on the very same tick as
      // the lip crossing can't make a second takeoff from the crest.
      const overValley = (lake || season(i) === 1) && approach >= 0 && approach <= shortJump + dt + 1e-8
      f.overIce = lake && overValley
      if (overValley && f === this.chuan) {
        this.action('launch', r)
        if (lake) this.action('ice_fall', r)
      }
      const duration = overValley ? (lake ? iceFall.flight : 2.53) + approach : freeJump ? shortJump : 0.89
      const next = c.height(prev + a.speed * duration) - this.originY
      f.vy = (next - f.y) / duration + 0.5 * gravity * duration
      a.airDuration = duration
      a.airTime = 0
      a.launchS = f.s
      a.pop = !!freeJump
      if (f === this.chuan && freeJump) r.flow.hit('pop')
    }
    if (f.airborne) {
      a.airTime += dt
      f.y += dt * (f.vy - 0.5 * gravity * dt)
      f.vy -= gravity * dt
      a.lift = Math.max(0, f.y - ground)
      a.pitch = Math.atan2(f.vy, a.speed)
      a.trick = Math.sin(Math.PI * clamp(a.airTime / a.airDuration, 0, 1)) * 0.49
      if (f.y <= ground || a.airTime >= a.airDuration - 1e-8) {
        if (f.overIce && input.tuck) {
          a.speed += 2.4
          a.stomp = 1.2
          if (f === this.chuan) this.action('ice_touch', r)
        }
        f.overIce = false
        a.airTime = a.airDuration = a.lift = a.pitch = a.trick = f.vy = 0
        a.landing = 1
        if (f === this.chuan && input.tuck) r.flow.hit('stomp')
      }
    }
    f.ground = ground
    if (!f.airborne) f.y = ground
  }
}

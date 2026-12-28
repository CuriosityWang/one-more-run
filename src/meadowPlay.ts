import { clamp, damp, mix, smooth } from './course.ts'
import { Run, type Change } from './race.ts'
import { FieldSkier } from './fieldSkier.ts'
import {
  actAt,
  buildScenicLamps,
  canyonRoof,
  courseLength,
  finishLine,
  groundY,
  lakeIceAt,
  overCanyonRoof,
  roofSurfaceY,
  scenicJumps,
  starGates,
  trackCenter,
  trackHalf,
  trackSlopeX,
  trainCrossing,
  type ScenicLamp
} from './starlightCourse.ts'

export type MeadowCue =
  | Change
  | 'flag_lit'
  | 'bell_ring'
  | 'ice_chime'
  | 'arch_break'
  | 'high_five'
  | 'zone_lit'
  | 'festival'
  | 'snowball_throw'
  | 'snowball_hit'
  | 'whistle'
  | 'train'

export type MeadowAction = (event: MeadowCue, body: Run, pan?: number, weight?: number) => void

export interface PlayerInput {
  steer: number
  tuck: boolean
  pressed?: boolean
  released?: boolean
  action?: boolean
}

export interface DualInput {
  blue: PlayerInput
  orange: PlayerInput
}

export interface LampState extends ScenicLamp {
  lit: boolean
  litAt: number
  byRibbon: boolean
}

export interface Pelt {
  owner: 1 | -1
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  at: number
  burstAt: number
  hit: boolean
}

export interface HighFiveBurst {
  at: number
  x: number
  y: number
  z: number
}

const zeroInput = (): PlayerInput => ({
  steer: 0,
  tuck: false,
  pressed: false,
  released: false,
  action: false
})

function distPointToSegment2D(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax,
    dz = bz - az
  const lenSq = dx * dx + dz * dz
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az)
  const u = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1)
  return Math.hypot(px - (ax + dx * u), pz - (az + dz * u))
}

export class MeadowPlay {
  readonly run = new Run(1)
  readonly chuan = new FieldSkier(1, this.run.blue, -4.2)
  readonly xiao = new FieldSkier(-1, this.run.orange, 4.2)
  readonly lamps: LampState[] = buildScenicLamps().map((l) => ({ ...l, lit: false, litAt: -100, byRibbon: false }))
  readonly gatesLit: boolean[] = starGates.map(() => false)
  readonly pelts: Pelt[] = []

  litCount = 0
  syncedJumps = 0
  snowballHits = 0
  ribbonActive = true
  ribbonSpan = 8.4
  ribbonStrength = 1
  highFive: HighFiveBurst = { at: -100, x: 0, y: 0, z: 0 }
  soloAssist = false

  banner = ''
  bannerUntil = -100
  finishedAt = -100
  trainAt = -100
  private trainWhistled = false
  private currentActName = ''
  private remainder = 0
  private chargeBlue = 0
  private chargeOrange = 0
  private lastThrowBlue = -10
  private lastThrowOrange = -10
  private lastLaunchBlue = -10
  private lastLaunchOrange = -10
  private lastSyncedAt = -10
  private pendingBlue = { press: false, jump: false, action: false }
  private pendingOrange = { press: false, jump: false, action: false }
  private noteIndex = 0
  readonly action: MeadowAction

  constructor(action: MeadowAction) {
    this.action = action
    this.restart()
  }

  restart() {
    this.run.time = 0
    this.litCount = 0
    this.syncedJumps = 0
    this.snowballHits = 0
    this.pelts.length = 0
    this.gatesLit.fill(false)
    for (const l of this.lamps) {
      l.lit = false
      l.litAt = -100
      l.byRibbon = false
    }
    this.finishedAt = -100
    this.trainAt = -100
    this.trainWhistled = false
    this.highFive = { at: -100, x: 0, y: 0, z: 0 }
    this.currentActName = ''
    this.chargeBlue = this.chargeOrange = 0
    this.lastThrowBlue = this.lastThrowOrange = -10
    this.lastLaunchBlue = this.lastLaunchOrange = -10
    this.lastSyncedAt = -10
    this.noteIndex = 0
    this.resetControls()
    this.placeSkier(this.chuan, 8, -4.2)
    this.placeSkier(this.xiao, 8, 4.2)
    this.announce('雪人村薄暮 · 并肩拉开光带，把沿途风景全点亮！', 4.0)
  }

  private placeSkier(skier: FieldSkier, s: number, offset: number) {
    skier.s = s
    skier.offset = offset
    skier.x = trackCenter(s) + offset
    skier.z = -s
    skier.y = skier.ground = groundY(s, skier.x)
    skier.vx = skier.vy = skier.heading = skier.ice = skier.boost = skier.powder = skier.recovery = skier.waving = 0
    skier.onRoof = skier.finished = false
    skier.buriedAt = -10
    skier.pose.s = s
    skier.pose.speed = 13.5
    skier.pose.tuck = skier.pose.lean = skier.pose.stomp = skier.pose.landing = 0
    skier.pose.airDuration = skier.pose.airTime = skier.pose.lift = skier.pose.spin = skier.pose.trick = skier.pose.pitch = 0
  }

  get progressS() {
    return (this.chuan.s + this.xiao.s) * 0.5
  }
  get totalLamps() {
    return this.lamps.length
  }
  get finished() {
    return this.finishedAt >= 0
  }
  get mergedView() {
    return this.finished
  }
  get trainX() {
    if (this.trainAt < 0) return -180
    return trackCenter(trainCrossing.s) - 70 + (this.run.time - this.trainAt) * 26
  }
  get summary() {
    const pct = Math.round((this.litCount / this.lamps.length) * 100)
    return `点亮风景灯 ${this.litCount} / ${this.lamps.length}（${pct}%） · 同频飞跃 ${this.syncedJumps} 次`
  }
  get nearby() {
    return `当前路段：${actAt(this.progressS).name} · 已点亮 ${this.litCount}/${this.lamps.length} 盏风景灯。两人保持并肩拉起光带扫过路灯，过蓝/橙星门给搭子铺设金色跳台。`
  }

  announce(text: string, duration = 2.8) {
    this.banner = text
    this.bannerUntil = this.run.time + duration
  }

  toggleSoloAssist() {
    this.soloAssist = !this.soloAssist
    this.announce(
      this.soloAssist
        ? '单人自测已开启：橙衣自动在右侧伴滑拉光带（方向键随时接管）'
        : '已切回标准本地双人分屏',
      2.6
    )
    return this.soloAssist
  }

  jumpToAct(actIndex: number) {
    const starts = [8, 295, 650, 1030, 1415]
    const s = starts[clamp(actIndex, 0, starts.length - 1)]
    this.finishedAt = -100
    this.trainAt = -100
    this.trainWhistled = false
    this.placeSkier(this.chuan, s, -4.5)
    this.placeSkier(this.xiao, s, 4.5)
    this.currentActName = actAt(s).name
    this.announce(`已切至 · ${this.currentActName}`, 2.2)
  }

  hintFor(side: 1 | -1): string {
    const t = this.run.time
    if (this.finished) return '按 R 再来一趟 · 按 C 保存双人合影 · 按 G 返回'
    if (t < 6.5) {
      return side > 0
        ? 'A / D 转向 · W 俯身松手跳 · E 扔雪球（靠近搭子拉起光带点亮风景）'
        : '← / → 转向 · ↑ 俯身松手跳 · / 扔雪球（靠近搭子拉起光带点亮风景）'
    }
    const me = side > 0 ? this.chuan : this.xiao
    if (me.s > 405 && me.s < 462) {
      return side > 0 ? '穿过左侧蓝色星门，为小满点亮金色跳台！' : '穿过右侧橙色星门，为阿川点亮金色跳台！'
    }
    if (me.s > 715 && me.s < 770) {
      return side > 0 ? '过左侧蓝门，召唤蒸汽列车！' : '过右侧橙门，为阿川点亮木屋屋顶跳道！'
    }
    if (me.s > 800 && me.s < 878) {
      return '左侧冲上木屋屋顶飞越蒸汽列车，右侧穿越峡谷桥洞！'
    }
    if (!this.ribbonActive) return '稍微靠拢一点，重新牵起双人光带！'
    return ''
  }

  resetControls() {
    this.chargeBlue = this.chargeOrange = 0
    this.pendingBlue = { press: false, jump: false, action: false }
    this.pendingOrange = { press: false, jump: false, action: false }
  }

  private resolveOrange(b: PlayerInput, o: PlayerInput): PlayerInput {
    if (!this.soloAssist) return o
    const manual = Math.abs(o.steer) > 0.05 || o.tuck || o.pressed || o.released || o.action
    if (manual) return o

    const { chuan: blue, xiao: orange } = this
    // Pick a scenic target offset opposite Blue so the ribbon naturally sweeps wide!
    let targetOff = blue.offset < 0 ? clamp(-blue.offset + 2.5, 4.5, 10.5) : clamp(-blue.offset - 2.5, -10.5, -4.5)
    // Steer cleanly through Orange Star Gates when approaching!
    for (const g of starGates) {
      if (g.side === -1 && orange.s > g.s - 65 && orange.s < g.s + 6) targetOff = g.offset
    }
    // Aim toward the next unlit scenic lamp slightly ahead if nearby.
    const nextLamp = this.lamps.find((l) => !l.lit && l.s > orange.s + 4 && l.s < orange.s + 38)
    if (nextLamp && !(orange.s > 410 && orange.s < 460) && !(orange.s > 720 && orange.s < 768)) {
      if (Math.abs(nextLamp.offset - blue.offset) > 2) targetOff = clamp(nextLamp.offset, -12, 12)
    }
    const steer = clamp((targetOff - orange.offset) * 0.24, -1, 1)
    const behind = blue.s - orange.s
    return {
      steer,
      tuck: b.tuck || behind > 3.5,
      pressed: b.pressed,
      released: b.released && Math.abs(behind) < 10,
      action: false
    }
  }

  tick(dt: number, input: DualInput) {
    const b = input.blue ?? zeroInput()
    const o = this.resolveOrange(b, input.orange ?? zeroInput())
    this.pendingBlue.press ||= !!b.pressed
    this.pendingBlue.jump ||= !!b.released
    this.pendingBlue.action ||= !!b.action
    this.pendingOrange.press ||= !!o.pressed
    this.pendingOrange.jump ||= !!o.released
    this.pendingOrange.action ||= !!o.action
    this.remainder += dt
    const step = 1 / 120
    while (this.remainder + 1e-9 >= step) {
      this.advance(step, b, o)
      this.pendingBlue = { press: false, jump: false, action: false }
      this.pendingOrange = { press: false, jump: false, action: false }
      this.remainder -= step
    }
  }

  private advance(dt: number, inBlue: PlayerInput, inOrange: PlayerInput) {
    const { chuan: blue, xiao: orange, run } = this
    run.time += dt
    const t = run.time

    // Step both skiers downhill.
    this.stepSkier(blue, orange, dt, clamp(inBlue.steer, -1, 1), inBlue.tuck, this.pendingBlue.jump, this.pendingBlue.press, true)
    this.stepSkier(orange, blue, dt, clamp(inOrange.steer, -1, 1), inOrange.tuck, this.pendingOrange.jump, this.pendingOrange.press, false)

    // Soft shoulder cushion so they never clip through each other.
    const dx = orange.x - blue.x,
      dz = orange.z - blue.z
    const dist = Math.hypot(dx, dz)
    if (dist < 1.15 && dist > 0.001 && Math.abs(blue.y - orange.y) < 1.6) {
      const push = (1.15 - dist) * 0.5
      const sx = dx / dist
      blue.offset -= sx * push
      orange.offset += sx * push
      blue.x = trackCenter(blue.s) + blue.offset
      orange.x = trackCenter(orange.s) + orange.offset
    }

    // Playful snowball throws (E / /).
    if (this.pendingBlue.action && !this.finished) this.throwSnowball(blue, orange, t)
    if (this.pendingOrange.action && !this.finished) this.throwSnowball(orange, blue, t)
    this.stepPelts(dt, t)

    // Update the Blue-Orange luminous ribbon!
    const alongGap = Math.abs(blue.s - orange.s)
    this.ribbonSpan = Math.hypot(orange.x - blue.x, orange.z - blue.z)
    this.ribbonActive = !this.finished && this.ribbonSpan <= 22 && alongGap <= 15
    const targetStrength = this.ribbonActive ? 1 - smooth(this.ribbonSpan, 16, 22) : 0
    this.ribbonStrength = damp(this.ribbonStrength, targetStrength, 10, dt)

    // Sweep scenic lamps alight with the ribbon (or direct proximity)!
    for (const lamp of this.lamps) {
      if (lamp.lit) continue
      if (Math.min(Math.abs(lamp.s - blue.s), Math.abs(lamp.s - orange.s)) > 22) continue
      const dBlue = Math.hypot(lamp.x - blue.x, lamp.z - blue.z)
      const dOrange = Math.hypot(lamp.x - orange.x, lamp.z - orange.z)
      const dSeg = this.ribbonActive
        ? distPointToSegment2D(lamp.x, lamp.z, blue.x, blue.z, orange.x, orange.z)
        : Infinity
      if (dSeg <= 2.9 || dBlue <= 3.4 || dOrange <= 3.4) {
        this.lightLamp(lamp, t, dSeg <= 2.9)
      }
    }

    // Partner Star Gates: Blue unlocks Orange's golden ramp & vice versa!
    for (const g of starGates) {
      if (this.gatesLit[g.id]) continue
      const rider = g.side > 0 ? blue : orange
      if (Math.abs(rider.s - g.s) < 3.8 && Math.abs(rider.offset - g.offset) <= g.half) {
        this.gatesLit[g.id] = true
        const partner = g.side > 0 ? orange : blue
        partner.boost = Math.max(partner.boost, 3.6)
        this.action('zone_lit', run, g.side > 0 ? -0.35 : 0.35, 0.85)
        this.announce(g.label, 2.7)
        if (g.id === 2 && this.trainAt < 0) this.triggerTrain(t)
      }
    }

    // Auto-trigger red steam train when approaching the canyon crossing!
    const leadS = Math.max(blue.s, orange.s)
    if (this.trainAt < 0 && leadS >= trainCrossing.s - 105) {
      this.triggerTrain(t)
    }

    // Mid-air close high-five!
    if (
      t - this.highFive.at > 2.0 &&
      blue.airborne &&
      orange.airborne &&
      dist < 6.5 &&
      Math.min(blue.pose.lift, orange.pose.lift) > 1.2
    ) {
      this.highFive = {
        at: t,
        x: (blue.x + orange.x) * 0.5,
        y: (blue.y + orange.y) * 0.5 + 1.5,
        z: (blue.z + orange.z) * 0.5
      }
      this.action('high_five', run, 0, 1)
    }

    // Scenic Act transitions.
    const act = actAt(this.progressS)
    if (act.name !== this.currentActName) {
      this.currentActName = act.name
      if (t > 4.5 && !this.finished) this.announce(act.name, 2.5)
    }

    // Crossing the finish plaza merges into the widescreen Aurora Fireworks finale!
    if (!this.finished && blue.s >= finishLine && orange.s >= finishLine) {
      this.finishedAt = t
      this.announce(`抵达星光广场！${this.summary}`, 8.0)
      this.action('festival', run, 0, 1)
    }

    // Keep Run mirror fields synced for audio layers & skier rig.
    run.blue.x = 0
    run.orange.x = orange.offset - blue.offset
    run.blue.s = blue.s
    run.orange.s = orange.s
    run.ice = Math.max(blue.ice, orange.ice)
    const waving = t - this.highFive.at < 1.3 ? 1 : 0
    run.salute.blue.side = orange.offset >= blue.offset ? 1 : -1
    run.salute.orange.side = -run.salute.blue.side
    run.salute.blue.pose(waving ? t - this.highFive.at : -1, 0, waving)
    run.salute.orange.pose(waving ? t - this.highFive.at : -1, 0, waving)
  }

  private triggerTrain(t: number) {
    this.trainAt = t
    if (!this.trainWhistled) {
      this.trainWhistled = true
      this.action('train', this.run, 0, 1)
    }
  }

  private lightLamp(lamp: LampState, t: number, byRibbon: boolean) {
    lamp.lit = true
    lamp.litAt = t
    lamp.byRibbon = byRibbon
    this.litCount++
    const pan = clamp(lamp.offset / 16, -0.7, 0.7)
    this.action('ice_chime', this.run, pan, this.noteIndex++ % 6)
  }

  private throwSnowball(from: FieldSkier, partner: FieldSkier, t: number) {
    const last = from.side > 0 ? this.lastThrowBlue : this.lastThrowOrange
    if (t - last < 0.42) return
    if (from.side > 0) this.lastThrowBlue = t
    else this.lastThrowOrange = t

    // Aim cleanly toward partner when within 42m, otherwise straight down the slope.
    const dx = partner.x - from.x,
      dz = partner.z - from.z
    const d = Math.hypot(dx, dz)
    let dirX = Math.sin(from.heading),
      dirZ = -Math.cos(from.heading)
    if (d > 1 && d < 42 && partner.s >= from.s - 6) {
      const leadTime = clamp(d / 32, 0.12, 0.75)
      const aimX = partner.x + partner.vx * leadTime * 0.5 - from.x
      const aimZ = partner.z - partner.pose.speed * leadTime - from.z
      const len = Math.hypot(aimX, aimZ) || 1
      dirX = aimX / len
      dirZ = aimZ / len
    }
    const spd = from.pose.speed + 24
    this.pelts.push({
      owner: from.side,
      x: from.x,
      y: from.y + 1.45,
      z: from.z,
      vx: dirX * spd,
      vy: 4.8,
      vz: dirZ * spd,
      at: t,
      burstAt: -100,
      hit: false
    })
    if (this.pelts.length > 16) this.pelts.shift()
    from.waving = 0.85
    this.action('snowball_throw', this.run, from.side > 0 ? -0.35 : 0.35, 1)
  }

  private stepPelts(dt: number, t: number) {
    for (const p of this.pelts) {
      if (p.hit) continue
      if (t - p.at > 2.0) {
        p.hit = true
        p.burstAt = t
        continue
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      p.vy -= 13.5 * dt

      const target = p.owner > 0 ? this.xiao : this.chuan
      if (Math.hypot(p.x - target.x, p.z - target.z) < 1.55 && p.y >= target.y && p.y <= target.y + 2.3) {
        p.hit = true
        p.burstAt = t
        target.powder = 1
        target.buriedAt = t
        this.snowballHits++
        this.action('snowball_hit', this.run, target.side > 0 ? -0.45 : 0.45, 1)
        continue
      }

      // Remote snowball can also light a scenic lamp!
      let litOne = false
      for (const lamp of this.lamps) {
        if (!lamp.lit && Math.hypot(p.x - lamp.x, p.z - lamp.z) < 2.2) {
          this.lightLamp(lamp, t, false)
          p.hit = true
          p.burstAt = t
          litOne = true
          break
        }
      }
      if (litOne) continue

      const gy = groundY(-p.z, p.x)
      if (p.y <= gy + 0.12) {
        p.hit = true
        p.burstAt = t
      }
    }
    while (this.pelts.length && this.pelts[0].hit && t - this.pelts[0].burstAt > 0.65) this.pelts.shift()
  }

  private launch(skier: FieldSkier, vy: number, pop: boolean, isBlue: boolean) {
    const t = this.run.time
    const a = skier.pose
    skier.vy = vy
    a.pop = pop
    a.airTime = 0
    a.airDuration = Math.max(0.65, (2 * vy) / 11.2)
    a.launchS = skier.s
    a.stomp = 0
    this.action('launch', this.run, isBlue ? -0.32 : 0.32)

    if (isBlue) this.lastLaunchBlue = t
    else this.lastLaunchOrange = t
    const otherAt = isBlue ? this.lastLaunchOrange : this.lastLaunchBlue
    if (t - otherAt <= 0.85 && t - this.lastSyncedAt > 1.5 && Math.abs(this.chuan.s - this.xiao.s) < 22) {
      this.lastSyncedAt = t
      this.syncedJumps++
      this.highFive = {
        at: t,
        x: (this.chuan.x + this.xiao.x) * 0.5,
        y: Math.max(this.chuan.y, this.xiao.y) + 2.6,
        z: (this.chuan.z + this.xiao.z) * 0.5
      }
      this.action('high_five', this.run, 0, 1)
    }
  }

  private stepSkier(
    skier: FieldSkier,
    partner: FieldSkier,
    dt: number,
    axis: number,
    tuck: boolean,
    released: boolean,
    pressed: boolean,
    isBlue: boolean
  ) {
    const a = skier.pose
    a.landing = Math.max(0, a.landing - 3 * dt)
    a.stomp = Math.max(0, a.stomp - dt)
    skier.boost = Math.max(0, skier.boost - dt)
    skier.powder = Math.max(0, skier.powder - dt * 1.15)
    skier.recovery = Math.max(0, skier.recovery - dt)
    skier.waving = Math.max(0, skier.waving - dt * 1.6)
    skier.ice = lakeIceAt(skier.s, skier.offset)

    const oldS = skier.s
    const oldOffset = skier.offset
    const flying = skier.airborne

    // Check partner-unlocked golden boost lane!
    let onGoldPad = false
    for (const g of starGates) {
      if (
        this.gatesLit[g.id] &&
        g.boostSide === skier.side &&
        skier.s >= g.boostStart &&
        skier.s <= g.boostEnd
      ) {
        onGoldPad = true
      }
    }

    // Gentle warm draft keeps partners together naturally (zero frustration!).
    const behind = Math.max(0, partner.s - skier.s - 10)
    const catchUp = clamp(behind * 0.34, 0, 6.8)
    const ribbonFlow = this.ribbonActive ? 1.15 : 0
    const finishBrake = smooth(skier.s, finishLine + 6, finishLine + 38)

    if (!flying) {
      a.tuck = damp(a.tuck, +tuck, 9, dt)
      a.lean = damp(a.lean, axis, 9, dt)
      const charge = isBlue ? this.chargeBlue : this.chargeOrange
      if (isBlue) this.chargeBlue = tuck ? charge + dt : 0
      else this.chargeOrange = tuck ? charge + dt : 0

      // Compute comfortable downhill target speed (slows smoothly in finish plaza).
      const baseSpeed = 14.2 + 8.0 * a.tuck + catchUp + ribbonFlow + (skier.boost > 0 || onGoldPad ? 4.8 : 0) + 3.2 * smooth(a.stomp, 0.3, 1.2) + 2.4 * skier.ice
      const targetSpeed = mix(baseSpeed, 0, finishBrake)
      a.speed = damp(a.speed, targetSpeed, finishBrake > 0.1 ? 3.5 : 3.2, dt)

      // Smooth responsive carving with soft snowbank guard rails.
      const limit = trackHalf(skier.s) - 1.1
      const carveRate = 11.2 - 2.2 * a.tuck + 1.8 * skier.ice
      const targetVx = axis * carveRate * (1 - finishBrake)
      skier.vx = damp(skier.vx, targetVx, skier.ice > 0.4 ? 3.8 : 8.5, dt)
      skier.offset += skier.vx * dt
      if (Math.abs(skier.offset) > limit) {
        skier.offset = Math.sign(skier.offset) * limit
        skier.vx *= -0.15
      }

      // Voluntary pop jump on tuck release (when charged > 0.18s).
      if (released && charge > 0.18 && finishBrake < 0.2) {
        this.launch(skier, 6.8, true, isBlue)
      }
    } else {
      a.tuck = damp(a.tuck, +tuck, 6, dt)
      a.lean = damp(a.lean, axis * 0.5, 6, dt)
      skier.offset = clamp(skier.offset + axis * 3.4 * dt, -(trackHalf(skier.s) - 1), trackHalf(skier.s) - 1)
      if (pressed || Math.abs(axis) > 0.4) a.trick = damp(a.trick, 1, 7, dt)
      a.spin += axis * 5.2 * dt
    }

    // Advance along the scenic slope.
    skier.s = Math.min(courseLength - 18, skier.s + a.speed * dt)
    skier.x = trackCenter(skier.s) + skier.offset
    skier.z = -skier.s
    a.s = skier.s
    const slopeAngle = Math.atan(trackSlopeX(skier.s) + skier.vx / Math.max(8, a.speed))
    skier.heading = damp(skier.heading, clamp(slopeAngle, -0.75, 0.75), 10, dt)

    if (!skier.airborne) {
      // Check scenic kicker lips & chalet roof eave for joyous big air!
      for (const j of scenicJumps) {
        if (j.boostOnly !== undefined && !this.gatesLit[j.boostOnly]) continue
        if (oldS < j.s && skier.s >= j.s && skier.offset >= j.minOff && skier.offset <= j.maxOff && a.speed > 10) {
          this.launch(skier, 7.6 + j.height * 1.9 + (tuck ? 1.2 : 0), true, isBlue)
          break
        }
      }
      if (skier.onRoof && !overCanyonRoof(skier.s, skier.offset)) {
        skier.onRoof = false
        if (oldS <= canyonRoof.end && skier.s > canyonRoof.end) {
          this.launch(skier, 10.6, true, isBlue)
        } else {
          this.launch(skier, 2.0, false, isBlue)
        }
      }
    }

    if (skier.airborne) {
      a.airTime += dt
      const prevY = skier.y
      skier.y += skier.vy * dt - 5.6 * dt * dt
      skier.vy -= 11.2 * dt
      const overRoofNow = overCanyonRoof(skier.s, skier.offset)
      const roofY = overRoofNow ? roofSurfaceY(skier.s, skier.offset) : -999
      const catchRoof = overRoofNow && prevY >= roofSurfaceY(oldS, oldOffset) - 0.35 && skier.vy <= 0
      const gy = groundY(skier.s, skier.x)
      skier.ground = catchRoof ? roofY : gy
      if (skier.y <= skier.ground) {
        skier.onRoof = catchRoof
        skier.y = skier.ground
        a.landing = 1
        a.airDuration = a.airTime = a.lift = a.trick = a.spin = a.pitch = 0
        if (tuck) {
          a.stomp = 1.4
          this.action('stomp', this.run, isBlue ? -0.32 : 0.32)
        }
        this.action('land', this.run, isBlue ? -0.32 : 0.32)
      } else {
        a.lift = Math.max(0, skier.y - skier.ground)
        a.pitch = Math.atan2(skier.vy, Math.max(a.speed, 6))
      }
    } else {
      skier.ground = skier.onRoof ? roofSurfaceY(skier.s, skier.offset) : groundY(skier.s, skier.x)
      skier.y = skier.ground
      a.lift = 0
      a.pitch = 0
    }
  }
}

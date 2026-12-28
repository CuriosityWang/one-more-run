import { clamp, damp, smooth } from './course.ts'
import { across, ahead, type FieldSkier } from './fieldSkier.ts'
import { chute, distance, pipe, pipeStrength, station, toboggan } from './snowPark.ts'
import type { Snowball } from './snowball.ts'

// Xiaoman can point or ski a line himself. Neither changes Chuan's steering.
// The signs are in skier coordinates, including the return trip to the bridge.
export class FieldGuide {
  private wall = 0
  private started = -100
  private demo = false
  private target = 0
  private lifted = -10
  frame = 0
  private inbound = 0
  private ridden = false
  private pushed = false
  private jumped = false
  private repeatWall = false
  private passes = 0
  private atPipe = -1
  private lastTip = -10
  private line = ''
  private topic = ''
  private seen = new Set<string>()

  get steering() {
    return this.wall
  }
  get showing() {
    return this.demo
  }
  private tip(t: number, key: string, text: string) {
    if (this.seen.has(key) || t - this.lastTip < 4) return
    this.lastTip = t
    this.topic = key
    this.line = text
    this.seen.add(key)
  }
  hint(t: number) {
    return t - this.lastTip < 2.5 ? this.line : ''
  }

  arrived(wall = false) {
    this.repeatWall = wall
    this.ridden = true
    this.line = ''
    this.demo = false
    this.wall = 0
    this.frame = 0
  }
  step(
    t: number,
    dt: number,
    me: FieldSkier,
    pal: FieldSkier,
    ball: Snowball,
    free: boolean,
    quiet: boolean,
    sledHere: boolean
  ) {
    const forward = -me.dz
    const side = Math.sign(forward)
    const wide = Math.abs(me.x - pipe.x)
    const inBowl = pipeStrength(me.s) > 0.1 && wide < pipe.wall + 2
    if (!inBowl) this.atPipe = -1
    else if (this.atPipe < 0) {
      this.atPipe = t
      this.passes++
    }
    if (ball.rolling) this.pushed = true
    if (me.airborne && me.jump === 'wall') this.jumped = true
    if ((this.pushed && this.topic === 'ball') || (this.jumped && this.topic === 'wall')) this.line = ''
    const d = distance(me, pal)
    let point = 0
    this.wall = 0
    if (this.demo && pal.airborne && pal.jump === 'wall') {
      this.lifted = t
      pal.release()
      pal.style(0, true)
    }
    if (!free || !inBowl || d > 23 || t - this.started > 3.1 || me.airborne || this.inbound !== side)
      this.demo = false
    if (free && !me.airborne && !pal.airborne && d < 9) {
      const next = side > 0 ? pipe.end - me.s : me.s - pipe.start
      if (
        (!this.jumped || this.repeatWall) &&
        !this.demo &&
        !quiet &&
        inBowl &&
        next > 54 &&
        t - this.started > 18 &&
        Math.abs(forward) > 0.78 &&
        -side * pal.dz > 0.68 &&
        ahead(me, pal) > -1.5 &&
        Math.abs(pal.x - pipe.x) < pipe.wall - 1 &&
        pipeStrength(pal.s) > 0.74
      ) {
        this.demo = true
        this.repeatWall = false
        this.started = t
        this.inbound = side
        this.target = Math.sign(pal.x - pipe.x) || side
      }
      if (
        !quiet &&
        forward > 0.5 &&
        !this.pushed &&
        !ball.broken &&
        me.s > chute.seed - 43 &&
        me.s < chute.seed - 5 &&
        me.x > -3
      ) {
        point = Math.sign(across(pal, ball))
      } else if (
        !quiet &&
        !this.ridden &&
        forward > 0.46 &&
        me.s > 549 &&
        me.s < 598 &&
        me.x > -9 &&
        me.x < 33
      ) {
        point = Math.sign(across(pal, sledHere && me.x > 4 && me.x < 12 ? toboggan : station))
      }
    }
    if (this.demo) {
      if (pal.airborne) this.demo = false
      else {
        const age = t - this.started
        const straighten = clamp(-side * pal.dx * 1.6, -1, 1)
        const push = smooth(age, 0.44, 0.82)
        this.wall = side * this.target * push + straighten * (1 - push)
        point = age < 0.79 ? side * this.target : 0
      }
    }
    this.frame = damp(
      this.frame,
      +(
        free &&
        (this.demo || t - this.lifted < 1.38) &&
        inBowl &&
        Math.abs(forward) > 0.78 &&
        !me.airborne &&
        Math.abs(me.pose.lean) < 0.35
      ),
      4.2,
      dt
    )
    pal.point = damp(pal.point, point, 9, dt)
    if (!free || quiet || me.airborne || me.pose.landing || Math.abs(me.pose.lean) > 0.29) return
    if (
      inBowl &&
      !this.jumped &&
      !this.demo &&
      (this.passes > 1 || (t - this.lifted > 1.1 && this.lifted > 0))
    )
      this.tip(t, 'wall', '按住俯身冲上雪墙，腾空后换边')
    if (!this.ridden && forward > 0.56 && me.x > -7 && me.x < 36 && me.s > 561 && me.s < 587)
      this.tip(
        t,
        'chair',
        sledHere && me.x > 4 && me.x < 12 ? '木橇旁松开双手，等小满' : '松开俯身，滑进红白线间等缆车'
      )
    if (!this.pushed && !ball.broken && forward > 0.46 && me.s > 235 && me.s < 251 && me.x > 9)
      this.tip(t, 'ball', '用板尖推一下雪球')
  }

  // Move far enough up the wall for the launch to be visible, even when
  // our companion is only coasting. No artificial take-off or speed snap.
  pace(speed: number) {
    return clamp(speed + 7.5, 15.8, 28)
  }

  nearby(me: FieldSkier) {
    if (me.s > 576) return '红白线里松开方向和俯身，等小满一起坐缆车。'
    if (me.s > pipe.start) return '按住俯身，向一侧雪墙压弯。腾空就换边，落地继续压向对面。'
    if (me.s > 220 && me.x > 12) return '对准雪槽里的小雪球，直接滑过去推它。看它裂开，就得躲了！'
    if (me.s > 218) return '左边俯身冲上屋顶，离开屋檐时松手。也能从桥下走。'
    if (me.s > 64) return '湖面容易打滑，提前收弯能抄近路。松林里能挑落树上的雪。'
    return '滑到小满身边扬雪，抢他的帽子。按住俯身再松开，能跳过他的回击。'
  }
}

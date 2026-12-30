import { aurora, lake, forestGate, trainCrossing } from './starlightCourse.ts'
import type { MeadowPlay } from './meadowPlay.ts'
import type { StarlightDirector } from './starlightDirector.ts'

export function caption(d: Pick<StarlightDirector, 'playCount' | 'throws' | 'rescues'>, lights: number) {
  if (d.playCount >= 3) return '“嘴上喊着看路，其实一路都在坑你。”'
  if (d.throws >= 2) return '“把我甩上天这事，你倒是越来越顺手。”'
  if (d.rescues) return '“放心掉下去，反正你拉得住我。”'
  if (lights >= 0.8) return '“把整座雪谷点亮，刚好够照见我们。”'
  return '“再来一次？这次换我领滑。”'
}

// Four stills, never a frame queue. A better shared moment can replace
// a scenic exposure. Encoding and file I/O happen only on explicit save.
export class StarlightPostcard {
  readonly photos = Array.from({ length: 4 }, () => {
    const canvas = document.createElement('canvas')
    canvas.width = 576
    canvas.height = 360
    return canvas
  })
  readonly paper = document.createElement('canvas')
  private taken = [false, false, false, false]
  private finaleShot = false
  private adventure = 0
  private encounter = 0
  private cliffShot = false
  private fallbackAt = -10
  ready = false

  reset() {
    this.taken.fill(false)
    this.finaleShot = this.cliffShot = this.ready = false
    this.adventure = this.encounter = 0
    this.fallbackAt = -10
  }

  next(m: MeadowPlay) {
    const t = m.run.time,
      s = m.progressS,
      d = m.director
    if (this.ready) return -1
    // A late real high-five can replace a fallback shot, including
    // a slingshot from an earlier act. Keep just the four canvases.
    const contact = t - d.cliffFiveAt
    const final = d.finaleAt >= 0
    if ((!this.cliffShot || (final && !this.finaleShot)) && contact >= 0.24 && contact < 0.55) {
      this.finaleShot = final
      this.cliffShot = true
      return 0
    }
    const spaced = t - (this.fallbackAt ?? -10) >= 1.4
    // Save one landscape and one interaction. A last-minute hit must
    // never displace the hand tap or produce two prints of the same jump.
    const frame = (at: number, after: number) => t - at >= after && t - at < after + 0.32
    const adventure = frame(d.herdAt, 0.85) ? 3 : frame(d.relayAt, 0.85) ? 2 : frame(d.roofAt, 0.34) ? 1 : 0
    const encounter =
      frame(d.ropeAt, 0.42) || frame(d.savedAt, 0.16)
        ? 4
        : frame(d.auroraAt, 0.55)
          ? 3
          : frame(d.pushAt, 0.21) || frame(d.snowHitAt, 0.16)
            ? 2
            : frame(d.iceAt, 0.16) || frame(d.mishapAt, 0.26)
              ? 1
              : 0
    if (adventure > this.adventure) {
      this.adventure = adventure
      this.fallbackAt = t
      return 1
    }
    if (encounter > this.encounter && spaced && !final && s < 1910) {
      this.encounter = encounter
      this.fallbackAt = t
      return 2
    }
    if (!this.taken[2] && s > forestGate - 1 && spaced) {
      this.fallbackAt = t
      return 2
    }
    const slot0Event =
      (t - d.slingAt > 0.83 && t - d.slingAt < 1.6) ||
      (t - m.highFive.at > 0.46 &&
        t - m.highFive.at < 0.85 &&
        Math.min(m.chuan.pose.lift, m.xiao.pose.lift) > 1.5) ||
      (s - d.trainS >= 27 && s - d.trainS < 92)
    if (!this.taken[0] && (slot0Event || (s > trainCrossing.s - 3 && spaced))) {
      if (!slot0Event) this.fallbackAt = t
      return 0
    }
    const lakeBurst =
      s > lake.start + 30 && s < lake.end - 50 && t - d.burstAt >= 0.17 && t - d.burstAt < 0.52
    if (!this.taken[1] && (lakeBurst || (s > aurora.end - 195 && spaced))) {
      if (!lakeBurst) this.fallbackAt = t
      return 1
    }
    if (m.finished && t - m.finishedAt > 2.6 && !this.taken[3]) return 3
    return -1
  }

  capture(slot: number, canvas: HTMLCanvasElement, w: number, h: number) {
    const pen = this.photos[slot].getContext('2d')!
    pen.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, 576, 360)
    this.taken[slot] = true
  }

  develop(m: MeadowPlay) {
    if (!this.taken[3] || this.ready) return
    const c = this.paper,
      d = m.director
    c.width = 1260
    c.height = 982
    const pen = c.getContext('2d')!
    pen.fillStyle = '#fff9e8'
    pen.fillRect(0, 0, c.width, c.height)
    this.photos.forEach((photo, i) => {
      const x = 40 + 604 * (i % 2),
        y = 40 + 384 * Math.floor(i / 2)
      pen.drawImage(photo, x, y)
      pen.strokeStyle = '#6e583f47'
      pen.strokeRect(x - 0.5, y - 0.5, 577, 361)
    })
    pen.fillStyle = '#193754'
    pen.font = '69px Ink, Pines, serif'
    pen.fillText('一起滑雪', 42, 875)
    pen.fillStyle = '#ac542d'
    pen.font = '600 27px Pines, serif'
    const flight = d.highestPair > 0 ? '最高双飞 ' + d.highestPair.toFixed(1) + ' 米' : '并肩滑过雪谷'
    const fun = d.rescues
      ? '甩绳救人 ' + d.rescues + ' 次'
      : d.saves
        ? '救出搭档 ' + d.saves + ' 次'
        : d.snowHits
          ? '雪球命中 ' + d.snowHits + ' 次'
          : d.pushes
            ? '推了搭档 ' + d.pushes + ' 次'
            : '点亮 ' + m.litCount + ' 盏灯'
    const highlights = [
      d.roofAt >= 0 && '风铃金路',
      d.herdAt >= 0 && '与鹿同行',
      d.relayAt >= 0 && '列车接力',
      d.auroraAt >= 0 && '双色极光',
      d.finaleAt >= 0 && '烟花击掌'
    ].filter(Boolean)
    const sling = d.throws ? '甩飞搭子 ' + d.throws + ' 次' : '一起腾空 ' + m.syncedJumps + ' 次'
    pen.textAlign = 'right'
    const credit = m.replay
      ? m.replay.tape.orange
        ? '跨时空合拍 · 35 号的雪迹 × 36 号的此刻'
        : '跨时空合拍 · 36 号的雪迹 × 35 号的此刻'
      : highlights.length
        ? highlights.join('　·　')
        : [flight, sling, fun].join('　·　')
    pen.fillText(credit, 1220, 864, 800)
    pen.fillStyle = '#334d5e'
    pen.font = '500 33px Pines, serif'
    pen.textAlign = 'left'
    pen.fillText(
      d.finaleAt >= 0 ? '“再飞一次？这回我先伸手！”' : caption(d, m.litCount / m.totalLamps),
      38,
      935
    )
    pen.font = '600 22px Pines, serif'
    pen.textAlign = 'right'
    pen.fillText('36  &  35     /     ONE MORE RUN', 1220, 935)
    this.ready = true
  }
}

export function savePicture(canvas: HTMLCanvasElement, name: string) {
  const a = document.createElement('a')
  a.download = name + '.jpg'
  a.href = canvas.toDataURL('image/jpeg', 0.94)
  a.click()
}

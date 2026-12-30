import { clamp, cliffs, jumps, memoryJumps } from './course.ts'
import type { Run } from './race.ts'
import type { Vocal, Voice } from './voices'
import { taunts } from './story.ts'

const orange = (text: string, voice: Voice) => ({ text, voice, blue: false })
const blue = (text: string, voice: Voice) => ({ text, voice, blue: true })
type Cue = [start: number, end: number, line: ReturnType<typeof orange>]

export function retryLine(run: Run) {
  if (run.index === 2) return orange('再来！跟紧我！', 'xm61_retry')
  if (run.blue.tuck > 0.15)
    return orange('你放水啊！再来！', run.index === 0 ? 'xm11_sandbag' : 'xm24_sandbag')
  return orange(taunts[run.index], run.index === 0 ? 'xm11_retry' : 'xm24_retry')
}

// Use the caller's airborne clock, not the player's distance or a wall timer.
// Don't catch up on a missed call after a large gap or another line.
export function flightCall(run: Run): { voice: Vocal; pan: number } | undefined {
  if (run.index > 1 || run.retries || run.done || run.prank.active) return
  const { blue, orange } = run
  const side = clamp((orange.x - blue.x) * 0.14, -0.52, 0.52)
  const close = Math.abs(run.gap) < 10
  const airborne = (skier: typeof blue, lip: number, start: number) =>
    skier.launchS === lip &&
    skier.airTime >= start && skier.airTime < start + 0.18 &&
    skier.airDuration > 1 && skier.lift > 0.15
  if (run.index === 0) {
    if (close && airborne(orange, jumps(0)[2].s, 0.12)) return { voice: 'xm11_hop', pan: side }
    if (airborne(blue, cliffs[0][0].s, 0.22)) return { voice: 'ac11_creek', pan: -0.28 * side }
  } else {
    if (airborne(blue, cliffs[1][0].s, 0.28)) return { voice: 'ac24_bridge', pan: -0.28 * side }
    if (close && airborne(orange, cliffs[1][1].s, 0.32)) return { voice: 'xm24_train', pan: side }
  }
}

const firstJump: Cue[] = [
  [0, 0.7, orange('阿川！看我！', 'xm11_watch')],
  [0.87, 1.47, blue('看路！', 'ac11_look')]
]
const train: Cue[] = [
  [0.15, 1.7, orange('刚才那下，看见没？', 'xm24_saw')],
  [1.87, 2.75, blue('没看。', 'ac24_nope')],
  [2.94, 4.38, orange('那你笑什么？', 'xm24_grin')]
]
const nightStart: Cue[] = [
  [0.5, 2.4, orange('老伙计，还能滑吗？', 'xm61_oldpal')],
  [2.58, 4, blue('赢你够了。', 'ac61_beat')]
]
const snowAgain: Cue[] = [
  [0, 1.34, blue('又灌我一脖子雪！', 'ac24_collar')],
  [1.49, 2.83, orange('你倒是躲啊！', 'xm24_dodgethen')]
]
const finallyHit: Cue[] = [
  [0, 1.38, orange('这回没躲开吧！', 'xm24_got')],
  [1.54, 2.62, blue('你给我等着。', 'ac24_justwait')]
]
const missed: Cue[] = [
  [0, 1.45, blue('你一回头我就知道。', 'ac24_tell')],
  [1.6, 3.08, orange('我看看你还不行啊？', 'xm24_peek')]
]
const creek: Cue[] = [
  [0, 0.61, orange('阿川！', 'xm11_creek')],
  [0.72, 1.6, blue('看着呢。', 'ac11_watching')]
]

function at(lines: Cue[], age: number) {
  return lines.find(([start, end]) => age >= start && age < end)?.[2]
}

// Use the skiers' clock so pauses and slow motion also hold the conversation.
export class RaceDialogue {
  private exchangeAt?: number
  private canopyCall?: number
  private passedAt?: number
  private calledAt?: number
  private retortAt?: number
  private readonly childhood: Run['prank']['result']

  constructor(childhood?: Run['prank']['result']) {
    this.childhood = childhood
  }

  private snowReply(run: Run) {
    const result = run.prank.storyResult
    const t = run.time - run.prank.storyAt - 1.92
    if (t < 0 || t > 3.08) return
    if (result === 'counter' && t < 1.46) return orange('嘿！偷学我的！', 'xm24_move')
    if (result === 'dodge') return at(missed, t)
    if (result !== 'hit') return
    if (this.childhood === 'hit') return at(snowAgain, t)
    if (this.childhood === 'dodge') return at(finallyHit, t)
  }

  current(run: Run) {
    const { time: t, blue: chuan, orange: xiaoman } = run
    if (run.retries || run.done || run.chase || run.cutin) return

    if (Math.abs(run.recognition) > 0.05)
      return { text: run.last ? '这边！还记得吗？' : '别想再偷袭我！', blue: false, voice: undefined }

    if (run.last) {
      // Let the actual landing close the exchange before the last carve.
      if (chuan.launchS !== memoryJumps[2].s || !chuan.airDuration) return
      return at(creek, chuan.airTime)
    }

    if (run.index === 0) {
      if (xiaoman.launchS === jumps(0)[0].s) this.exchangeAt ??= t
      if (this.exchangeAt === undefined) return
      const age = t - this.exchangeAt
      if (run.prank.active && !run.prank.manual) return
      if (age < 1.47) return at(firstJump, age)
      // Save the call for the first actual pass after the prank. No text
      // should compete with the snow, the raised glove or the laugh.
      if (!run.prank.storyResult) return
      if (run.canopyLook && !run.calling && this.passedAt === undefined) this.canopyCall ??= t
      if (this.canopyCall !== undefined && t - this.canopyCall < 1.56)
        return { text: '喂！你从哪上去的？！', blue: false, voice: undefined }
      if (run.overtaken && this.canopyCall === undefined) this.passedAt ??= t
      if (this.passedAt !== undefined) {
        const start = this.passedAt + 0.18
        if (t < start + 1.64) return t >= start ? orange('喂！等等我！', 'xm11_wait') : undefined
      }
      if (run.canopyLook && !run.calling)
        return { text: '喂！你从哪上去的？！', blue: false, voice: undefined }
    } else if (run.index === 1) {
      if (t < 3.14) return orange('十三年了，这回该我赢了吧！', 'xm24_start')
      const rail = cliffs[1][1].s
      if (chuan.s >= rail || xiaoman.s >= rail) {
        if (this.exchangeAt === undefined) {
          if (chuan.launchS !== rail || xiaoman.launchS !== rail || chuan.airDuration || xiaoman.airDuration)
            return
          // Leave room for all three lines before a possible last-bend retry.
          if (run.stage.length - Math.max(chuan.s, xiaoman.s) < 5.2 * run.stage.pace) return
          this.exchangeAt = t
        }
        return at(train, t - this.exchangeAt)
      }
      if (run.prank.active && !run.prank.manual) {
        if (run.prank.result === 'counter' && run.prank.since >= 0.48) return blue('想得美！', 'ac24_counter')
        return
      }
      // Give the first deliberate counter its own voice, without cutting
      // off the childhood exchange or repeating Xiaoman's line.
      if (run.prank.throwing && run.prank.result && run.prank.storyResult !== 'counter' && chuan.s < rail - 75)
        this.retortAt ??= Math.max(t + 0.4, run.prank.storyAt + 5.1)
      const reply = run.remember ? this.snowReply(run) : undefined
      if (reply) return reply
      if (this.retortAt !== undefined && t >= this.retortAt && t < this.retortAt + 1.4)
        return orange('嘿！偷学我的！', 'xm24_move')
    } else {
      if (t < 4.4) return at(nightStart, t)
      if (run.answering) return blue('我看路灯呢。', 'ac61_lamps')
      if (run.teasing) return orange('看什么看，滑你的！', 'xm61_stare')
      if (!xiaoman.launchS || xiaoman.airDuration) return
    }

    if (run.calling && t >= (run.index === 1 ? 3.58 : 3)) this.calledAt ??= t
    if (this.calledAt !== undefined && t - this.calledAt < 1.22) return orange('喂！人呢？', (['xm11_lost', 'xm24_lost', 'xm61_lost'] as const)[run.index])
  }
}

import { cliffs, jumps, memoryJumps } from './course.ts'
import type { Run } from './race.ts'

const orange = (text: string) => ({ text, blue: false })
const blue = (text: string) => ({ text, blue: true })
type Cue = [start: number, end: number, line: { text: string; blue: boolean }]

const firstJump: Cue[] = [
  [0, 0.7, orange('阿川！看我！')],
  [0.87, 1.47, blue('看路！')]
]
const train: Cue[] = [
  [0.15, 1.7, orange('刚才那下，看见没？')],
  [1.87, 2.75, blue('没看。')],
  [2.94, 4.38, orange('那你笑什么？')]
]
const nightStart: Cue[] = [
  [0.5, 2.4, orange('老伙计，还能滑吗？')],
  [2.58, 4, blue('赢你够了。')]
]
const snowAgain: Cue[] = [
  [0, 1.34, blue('又灌我一脖子雪！')],
  [1.49, 2.83, orange('你倒是躲啊！')]
]
const finallyHit: Cue[] = [
  [0, 1.38, orange('这回没躲开吧！')],
  [1.54, 2.62, blue('你给我等着。')]
]
const missed: Cue[] = [
  [0, 1.45, blue('你一回头我就知道。')],
  [1.6, 3.08, orange('我看看你还不行啊？')]
]
const creek: Cue[] = [
  [0, 0.61, orange('阿川！')],
  [0.72, 1.6, blue('看着呢。')]
]

function at(lines: Cue[], age: number) {
  return lines.find(([start, end]) => age >= start && age < end)?.[2]
}

// Use the skiers' clock so pauses and slow motion also hold the conversation.
export class RaceDialogue {
  private exchangeAt?: number
  private passedAt?: number
  private calledAt?: number
  private readonly childhood: Run['prank']['result']

  constructor(childhood?: Run['prank']['result']) {
    this.childhood = childhood
  }

  private snowReply(run: Run) {
    const result = run.prank.result
    const t = run.time - run.prank.sprayedAt - 1.92
    if (t < 0 || t > 3.08) return
    if (result === 'counter' && t < 1.46) return orange('嘿！偷学我的！')
    if (result === 'dodge') return at(missed, t)
    if (result !== 'hit') return
    if (this.childhood === 'hit') return at(snowAgain, t)
    if (this.childhood === 'dodge') return at(finallyHit, t)
  }

  current(run: Run) {
    const { time: t, blue: chuan, orange: xiaoman } = run
    if (run.retries || run.done || run.chase || run.cutin) return

    if (run.last) {
      // Let the actual landing close the exchange before the last carve.
      if (chuan.launchS !== memoryJumps[2].s || !chuan.airDuration) return
      return at(creek, chuan.airTime)
    }

    if (run.index === 0) {
      if (xiaoman.launchS === jumps(0)[0].s) this.exchangeAt ??= t
      if (this.exchangeAt === undefined) return
      const age = t - this.exchangeAt
      if (run.prank.active) return
      if (age < 1.47) return at(firstJump, age)
      // Save the call for the first actual pass after the prank. No text
      // should compete with the snow, the raised glove or the laugh.
      if (!run.prank.result) return
      if (run.overtaken) this.passedAt ??= t
      if (this.passedAt !== undefined) {
        const start = this.passedAt + 0.18
        if (t < start + 1.64) return t >= start ? orange('喂！等等我！') : undefined
      }
    } else if (run.index === 1) {
      if (t < 2.6) return orange('十三年了，这回该我赢了吧！')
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
      if (run.prank.active) {
        if (run.prank.result === 'counter' && run.prank.since >= 0.48) return blue('想得美！')
        return
      }
      const reply = this.snowReply(run)
      if (reply) return reply
    } else {
      if (t < 4.4) return at(nightStart, t)
      if (run.answering) return blue('我看路灯呢。')
      if (run.teasing) return orange('看什么看，滑你的！')
      if (!xiaoman.launchS || xiaoman.airDuration) return
    }

    if (run.calling && t >= 3) this.calledAt ??= t
    if (this.calledAt !== undefined && t - this.calledAt < 1.22) return orange('喂！人呢？')
  }
}

import { cliffs, jumps, memoryJumps } from './course.ts'
import type { Run } from './race.ts'

const orange = (text: string) => ({ text, blue: false })
const blue = (text: string) => ({ text, blue: true })
type Cue = [start: number, end: number, line: { text: string; blue: boolean }]

const firstJump: Cue[] = [
  [0, 1.15, orange('阿川！看我！')],
  [1.33, 2.3, blue('看路！')]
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
const stumble: Cue[] = [
  [0, 2.2, orange('老东西，腰还行不行啊！')],
  [2.38, 3.85, blue('你先站稳了。')]
]
const creek: Cue[] = [
  [0, 0.86, orange('阿川！')],
  [1.04, 2.56, blue('看着呢。')]
]

function at(lines: Cue[], age: number) {
  return lines.find(([start, end]) => age >= start && age < end)?.[2]
}

// Each run has one exchange tied to a physical action. Its pauses belong to
// the same clock as the skiers, so pausing or slowing a jump keeps it in sync.
export class RaceDialogue {
  private exchangeAt?: number
  private passedAt?: number
  private calledAt?: number

  current(run: Run) {
    const { time: t, blue: chuan, orange: xiaoman } = run
    if (run.retries || run.done || run.chase || run.cutin || run.sprintShot) return

    if (run.last) {
      if (t < 1.32) return orange('哈哈哈！来啊！')
      if (chuan.launchS !== memoryJumps[2].s) return
      this.exchangeAt ??= t
      return at(creek, t - this.exchangeAt)
    }

    if (run.overtaken) this.passedAt ??= t
    if (run.index === 0) {
      if (xiaoman.launchS === jumps(0)[0].s) this.exchangeAt ??= t
      if (this.exchangeAt === undefined) return
      const age = t - this.exchangeAt
      if (age < 2.64) return at(firstJump, age)
      // The first pass often happens mid-jump. Let Chuan finish first.
      if (this.passedAt !== undefined) {
        const start = Math.max(this.passedAt + 0.18, this.exchangeAt + 2.64)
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
      if (this.passedAt !== undefined && t - this.passedAt < 2.11) return blue('想得美！')
    } else {
      if (t < 4.4) return at(nightStart, t)
      if (run.teasing) this.exchangeAt ??= t
      if (this.exchangeAt !== undefined) return at(stumble, t - this.exchangeAt)
    }

    if (run.calling && t >= 3) this.calledAt ??= t
    if (this.calledAt !== undefined && t - this.calledAt < 1.22) return orange('喂！人呢？')
  }
}

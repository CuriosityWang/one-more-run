import type { MeadowPlay } from './meadowPlay.ts'

// The five moments already used for postcards are the completion signal.
// Seeing the instructions, passing a landmark or jumping to it never counts.
const lessons = [
  // The first launch has to clear 238 m to reach the roof. Give a
  // player who reacts immediately time to tension the ribbon first.
  { at: 232, mark: 'roofAt', text: '俯身往外拉，变金松手' },
  { at: 580, mark: 'herdAt', text: '蓝左橙右，穿门后会合' },
  { at: 974, mark: 'relayAt', text: '一人穿门，一人走金线' },
  { at: 1372, mark: 'auroraAt', text: '蓝左橙右，轮流穿环' },
  { at: 1827, mark: 'finaleAt', text: '并肩俯身，出洞松手' }
] as const
type Mark = (typeof lessons)[number]['mark']

const storageKey = 'one-more-run/downhill-guides'
let learned: Set<Mark> | undefined

function learnedHints() {
  if (learned) return learned
  learned = new Set()
  try {
    const saved = localStorage.getItem(storageKey)?.split(',')
    for (const { mark } of lessons) if (saved?.includes(mark)) learned.add(mark)
  } catch (error) {
    console.warn('无法读取滑雪提示记录', error)
  }
  return learned
}

export class DownhillHints {
  text = ''
  private next = 0
  private until = 0
  private readonly learned = learnedHints()

  reset() {
    this.text = ''
    this.next = this.until = 0
  }

  tick(m: MeadowPlay) {
    const { director, run, chuan, xiao } = m
    for (const { mark } of lessons) {
      if (director[mark] < 0 || this.learned.has(mark)) continue
      this.learned.add(mark)
      try {
        localStorage.setItem(storageKey, [...this.learned].join(','))
      } catch (error) {
        console.warn('无法保存滑雪提示记录，本次记录仅在当前页面可用。', error)
      }
    }
    // A rescue takes priority. Do not bring back an interrupted line.
    const busy = chuan.wrapped || xiao.wrapped || m.mergedView
    if (busy || run.time + 1e-9 >= this.until) this.text = ''
    const cue = lessons[this.next]
    if (!cue || m.progressS < cue.at) return
    this.next++
    if (busy || this.learned.has(cue.mark) || (m.replay && cue.mark === 'finaleAt')) return
    this.text = cue.text
    this.until = run.time + 2
  }
}

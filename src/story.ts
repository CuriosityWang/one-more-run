import { funeral } from './funeral.ts'
export const chapters = ['promise', 'youth', 'elder', 'again', 'finish_wait'] as const
export const taunts = ['喂！你放水吧？认真滑，重来！', '少装蒜，认真滑！', '老胳膊老腿还敢让着我？重来！']
export const timing = {
  retry: 1.2,
  cheer: 1.1,
  answer: 3.4,
  laugh: 1.6,
  raise: 0.16,
  hand: 1.05,
  silence: 0.8,
  sob: 2,
  caption: 2.8,
  letter: 0.28,
  home: 8,
  coda: 4.5
}
type Next = number | 'funeral' | 'finish' | 'silence' | null
type Beat = { line: string; button: string; offerAt: number; next: Next }
export const story = {
  promise: { line: '不算！刚才雪板卡了一下！再来一次！', button: '奉陪到底', offerAt: 2.42, next: 1 },
  youth: { line: '差零点一秒！再来一次！', button: '随时奉陪', offerAt: 2.02, next: 2 },
  elder: { line: '哈哈哈……下回一定赢你！再来一次！', button: '再来一次', offerAt: 2.36, next: 'funeral' },
  funeral: { line: '', button: '追上去！', offerAt: funeral.prompt, next: 3 },
  again: { line: '哈哈哈！来啊！', button: '', offerAt: 2.4, next: 4 },
  finish_wait: {
    line: '哈哈哈！这回是我先到的！',
    button: '再来一次！',
    offerAt: timing.answer,
    next: 'finish'
  },
  finish: { line: '再来一次！', button: '', offerAt: timing.hand, next: 'silence' },
  silence: { line: '……再来一次。', button: '', offerAt: timing.home, next: null }
} as const satisfies Record<string, Beat>
export type Page = keyof typeof story

export function canAnswer(page: Page, time: number) {
  return story[page].button !== '' && time >= story[page].offerAt
}

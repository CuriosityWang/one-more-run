import { funeral } from './funeral.ts'
export const chapters = ['promise', 'youth', 'elder', 'stunned', 'finish_wait'] as const
export const taunts = ['喂！你放水吧？认真滑，重来！', '少装蒜，认真滑！', '老胳膊老腿还敢让着我？重来！']
export const timing = {
  retry: 1.2,
  protest: 0.64,
  mimic: 0.47,
  retort: 1.62,
  invitation: 1.08,
  glimpse: 0.8,
  recognition: 1.1,
  question: 1.2,
  smile: 0.7,
  answer: 3.4,
  laugh: 1.8,
  white: 0.5,
  raise: 0.16,
  hand: 1.05,
  silence: 0.8,
  sob: 2,
  caption: 2.8,
  letter: 0.22,
  home: 8,
  coda: 4.5
}
type Next = number | 'again' | 'funeral' | 'finish' | 'silence' | null
type Beat = { line: string; reply?: string; button: string; offerAt: number; next: Next }
export const story = {
  promise: { line: '不算！再来一次！', button: '奉陪到底', offerAt: 2.42, next: 1 },
  youth: { line: '再来一次？', reply: '再来一次！！', button: '随时奉陪', offerAt: 2.68, next: 2 },
  elder: { line: '再来一次？', button: '行啊，明年。', offerAt: 2.36, next: 'funeral' },
  funeral: { line: '', button: '追上去！', offerAt: funeral.prompt, next: 3 },
  stunned: { line: '', button: '', offerAt: timing.glimpse + timing.recognition, next: 'again' },
  again: { line: '再来一次？', button: '', offerAt: timing.question + timing.smile, next: 4 },
  finish_wait: { line: '', button: '再来一次！', offerAt: timing.answer, next: 'finish' },
  finish: { line: '再来一次！', button: '', offerAt: timing.hand, next: 'silence' },
  silence: { line: '……再来一次。', button: '', offerAt: timing.home, next: null }
} as const satisfies Record<string, Beat>
export type Page = keyof typeof story

// Keep gestures and subtitles on the same page clock.
export const dialogueShots = {
  promise: [
    { at: 0, art: 'promise_pout' },
    { at: timing.protest, art: 'promise', text: story.promise.line, voice: 'xm11_protest' }
  ],
  youth: [
    { at: 0, art: 'youth_ready' },
    { at: timing.mimic, art: 'youth_steal', text: story.youth.line, voice: 'ac24_mimic' },
    { at: timing.retort, art: 'youth_reply', text: story.youth.reply, voice: 'xm24_reply' }
  ],
  elder: [
    { at: 0, art: 'elder_breath' },
    { at: timing.invitation, art: 'elder_medal', text: story.elder.line, voice: 'xm61_elder' }
  ],
  again: [
    { at: 0, art: 'again', text: story.again.line, voice: 'xm74_again' },
    { at: timing.question, art: 'recognition' }
  ],
  finish_wait: [
    { at: 0, art: 'finish_turn' },
    { at: 0.9, art: 'finish_realize' },
    { at: timing.laugh, art: 'finish_wait' }
  ]
} as const

export function shotAt(page: keyof typeof dialogueShots, time: number) {
  const shots = dialogueShots[page]
  let index = 0
  while (index + 1 < shots.length && shots[index + 1].at <= time + 1e-8) index++
  return shots[index]
}

// A fresh tuck is the only way out of the invitation, never a timed advance.
export function canRespond(page: Page, time: number) {
  return page === 'again' && time >= story.again.offerAt
}

export function canAnswer(page: Page, time: number) {
  return story[page].button !== '' && time >= story[page].offerAt
}

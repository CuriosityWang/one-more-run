import { smooth } from './course.ts'
import { funeral } from './funeral.ts'
import { runs } from './race.ts'

export const meets = [
  { year: 1962, category: '少年赛', banner: '少年滑雪赛', effect: 'start', duration: 0.35 },
  { year: 1975, category: '青年赛', banner: '滑雪锦标赛', effect: 'sunset', duration: 0.75 },
  { year: 2012, category: '大师赛', banner: '大师滑雪赛', effect: 'dusk', duration: 0.85 }
] as const

// Zero is the first unobscured frame on the new slope or medal.
// A negative cue lets the year appear before the exposure settles.
export function chapterFor(destination: number | 'funeral', replay = false) {
  if (replay) return
  if (destination === 'funeral') {
    return {
      effect: 'mourning' as const,
      duration: 0.9,
      title: '2025',
      category: '',
      start: -0.45,
      full: -0.12,
      fade: 0.42,
      end: funeral.mourners
    }
  }
  const meet = meets[destination]
  if (!meet) return
  return {
    ...meet,
    title: `${meet.year} · ${runs[destination].age} 岁`,
    ...(destination === 0
      ? { start: 0.35, full: 0.64, fade: 2.44, end: 2.9 }
      : { start: -0.75 * meet.duration, full: -0.4 * meet.duration, fade: 1.6, end: 2.06 })
  }
}

export type Chapter = NonNullable<ReturnType<typeof chapterFor>>

export function chapterOpacity(cue: Chapter, time: number) {
  return smooth(time, cue.start, cue.full) * (1 - smooth(time, cue.fade, cue.end))
}

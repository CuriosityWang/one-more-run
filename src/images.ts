import skyURL from './art/alps.webp'
import spruceURL from './art/spruce.webp'
import promise from './art/promise.webp'
import promise_pout from './art/promise_pout.webp'
import youth_ready from './art/youth_ready.webp'
import youth_steal from './art/youth_steal.webp'
import youth_reply from './art/youth_reply.webp'
import elder_breath from './art/elder_breath.webp'
import elder_medal from './art/elder_medal.webp'
import empty_seat from './art/empty_seat.webp'
import recognition from './art/recognition.webp'
import finish_turn from './art/finish_turn.webp'
import finish_realize from './art/finish_realize.webp'
import silence_before from './art/silence_before.webp'
import silence_speak from './art/silence_speak.webp'
import gold from './art/gold.webp'
import mourners from './art/mourners.webp'
import silver from './art/silver.webp'
import breath from './art/breath.webp'
import alarm from './art/alarm.webp'
import turn from './art/turn.webp'
import skis from './art/skis.webp'
import resolve from './art/resolve.webp'
import witnesses from './art/witnesses.webp'
import grab_skis from './art/grab_skis.webp'
import buckle from './art/buckle.webp'
import push_off from './art/push_off.webp'
import stunned from './art/stunned.webp'
import strain from './art/strain.webp'
import again from './art/again.webp'
import slip_hand from './art/slip_hand.webp'
import rejuv_old from './art/rejuv_old.webp'
import rejuv_youth from './art/rejuv_youth.webp'
import rejuv_kid from './art/rejuv_kid.webp'
import finish_wait from './art/finish_wait.webp'
import finish from './art/finish.webp'
import silence from './art/silence.webp'

export { skyURL, spruceURL }
// Each batch is fetched during the preceding run. Keep overlapping plates in paint order.
const pictures = {
  promise: { promise_pout, promise },
  youth: { youth_ready, youth_steal, youth_reply },
  elder: {
    elder_breath,
    elder_medal,
    gold,
    empty_seat,
    mourners,
    silver,
    breath,
    witnesses,
    alarm,
    turn,
    skis,
    resolve,
    grab_skis,
    buckle,
    push_off
  },
  chase: { strain, eyes: resolve, slip_hand },
  stunned: { stunned, again, recognition, rejuv_old, rejuv_youth, rejuv_kid },
  finish_wait: { finish_turn, finish_realize, finish_wait, finish, silence_before, silence, silence_speak }
}
export type Batch = keyof typeof pictures
export type Frame = { [B in Batch]: keyof (typeof pictures)[B] }[Batch]

export function gallery(stills: HTMLElement, inserts: HTMLElement, answer: HTMLElement) {
  const frames = {} as Record<Frame, HTMLImageElement>
  const loads = new Map<Batch, Promise<void> | 'ready'>()

  async function decode(batch: Batch) {
    await Promise.all(
      Object.entries(pictures[batch]).map(async ([key, url]) => {
        let img = frames[key as Frame]
        if (!img) {
          img = frames[key as Frame] = new Image()
          img.dataset.art = key
          img.alt = ''
          img.hidden = key !== 'finish'
          if (key === 'finish') {
            answer.style.setProperty('--frame', 'url("' + url + '")')
            answer.append(img)
          } else {
            const layer = batch === 'chase' || key.startsWith('rejuv_') ? inserts : stills
            layer.append(img)
          }
        }
        if (!img.naturalWidth) img.src = url
        await img.decode()
      })
    )
    loads.set(batch, 'ready')
  }

  function prepare(batch: Batch) {
    const existing = loads.get(batch)
    if (existing) return existing
    const task = decode(batch)
    loads.set(batch, task)
    // A prefetch can fail well before the player reaches this cut.
    void task.catch((err) => console.error('剧情图片加载失败', batch, err))
    return task
  }
  function reset(batch: Batch) {
    loads.delete(batch)
  }
  return { frames, prepare, reset }
}

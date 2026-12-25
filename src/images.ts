import skyURL from './art/alps.webp'
import spruceURL from './art/spruce.webp'
import promise from './art/promise.webp'
import youth from './art/youth.webp'
import elder from './art/elder.webp'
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
import sprint_blue from './art/sprint_blue.webp'
import sprint_orange from './art/sprint_orange.webp'
import rejuv_old from './art/rejuv_old.webp'
import rejuv_youth from './art/rejuv_youth.webp'
import rejuv_kid from './art/rejuv_kid.webp'
import finish_wait from './art/finish_wait.webp'
import finish from './art/finish.webp'
import silence from './art/silence.webp'

export { skyURL, spruceURL }
// Fetch each batch during the preceding run.
const pictures = {
  promise: { promise },
  youth: { youth },
  elder: {
    elder,
    gold,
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
  stunned: { stunned, again, rejuv_old, rejuv_youth, rejuv_kid, sprint_blue, sprint_orange },
  finish_wait: { finish_wait, finish, silence }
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
            const layer =
              batch === 'chase' || key.startsWith('rejuv_') || key.startsWith('sprint_') ? inserts : stills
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

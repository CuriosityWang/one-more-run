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
export const pictures = {
  promise,
  youth,
  elder,
  gold,
  mourners,
  silver,
  breath,
  alarm,
  turn,
  skis,
  resolve,
  witnesses,
  grab_skis,
  buckle,
  push_off,
  stunned,
  strain,
  eyes: resolve,
  slip_hand,
  sprint_blue,
  sprint_orange,
  again,
  rejuv_old,
  rejuv_youth,
  rejuv_kid,
  finish_wait,
  finish,
  silence
}
export type Frame = keyof typeof pictures

// Keep the raised hand on its own layer for the final dissolve.
export async function preload(stills: HTMLElement, inserts: HTMLElement, answer: HTMLElement) {
  const frames = {} as Record<Frame, HTMLImageElement>
  await Promise.all(
    (Object.keys(pictures) as Frame[]).map(async (key) => {
      const img = new Image()
      img.dataset.art = key
      img.alt = ''
      img.src = pictures[key]
      img.hidden = key !== 'finish'
      if (key === 'finish') {
        answer.style.setProperty('--frame', 'url("' + img.src + '")')
        answer.append(img)
      } else {
        const layer =
          key.startsWith('rejuv_') ||
          key.startsWith('sprint_') ||
          key === 'eyes' ||
          key === 'slip_hand' ||
          key === 'strain'
            ? inserts
            : stills
        layer.append(img)
      }
      await img.decode()
      frames[key] = img
    })
  )
  return frames
}

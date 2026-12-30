import * as T from 'three'
import type { GhostTape } from './memories'
import { meadow } from './meadow'
import type { MeadowAction } from './meadowPlay'
import { zenMode } from './zenMode'
import summitUrl from './art/sunrise.webp'

// Keep the painting out of the story's initial load and out of downhill
// replays. Only retain the decoded image between visits, not GPU resources.
let summit: HTMLImageElement
export async function prepareSummit() {
  summit ??= await new T.ImageLoader().loadAsync(summitUrl)
}

export type Leg =
  | { kind: 'zen'; solo: boolean; seed: number; section: number }
  | { kind: 'starlight'; solo: boolean; tape?: GhostTape }

// The whole outing loads once. Only the current stretch owns GPU resources.
export function snowfield(
  renderer: T.WebGLRenderer,
  sky: T.Texture,
  trees: T.Texture,
  action: MeadowAction,
  leg: Leg
) {
  const segment =
    leg.kind === 'zen'
      ? zenMode(renderer, sky, trees, action, leg.seed, leg.section, summit)
      : meadow(renderer, sky, trees, action, leg.tape)
  segment.model.soloAssist = leg.solo
  return segment
}

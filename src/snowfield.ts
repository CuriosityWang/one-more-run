import * as T from 'three'
import type { GhostTape } from './memories'
import { meadow } from './meadow'
import type { MeadowAction } from './meadowPlay'
import { zenMode } from './zenMode'
import summitUrl from './art/sunrise.webp'

// Keep the panorama out of the story's initial load. Only the decoded
// image survives the cut between the valley and the descent.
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
  const painting = new T.Texture(summit)
  painting.needsUpdate = true
  const segment =
    leg.kind === 'zen'
      ? zenMode(renderer, sky, trees, action, leg.seed, leg.section, painting)
      : meadow(renderer, sky, trees, action, painting, leg.tape)
  segment.model.soloAssist = leg.solo
  return segment
}

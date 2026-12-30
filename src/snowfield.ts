import type * as T from 'three'
import type { GhostTape } from './memories'
import { meadow } from './meadow'
import type { MeadowAction } from './meadowPlay'
import { zenMode } from './zenMode'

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
      ? zenMode(renderer, sky, trees, action, leg.seed, leg.section)
      : meadow(renderer, sky, trees, action, leg.tape)
  segment.model.soloAssist = leg.solo
  return segment
}

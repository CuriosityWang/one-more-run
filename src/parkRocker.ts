import * as T from 'three'
import { Paint } from './paint'
import type { MeadowPlay } from './meadowPlay'
import { floorY, swings } from './snowPark'

const cream = 0xffefb9,
  cedar = 0xb87042,
  iron = 0x384963,
  gold = 0xf7b941
export function springboards(scene: T.Scene, mat: T.Material, model: MeadowPlay) {
  const frame = new Paint()
  const wood = new Paint()
  for (let i = 0; i < 24; i++) {
    const z = i * 0.5 - 5.75
    const color = [0xd29459, 0xe1a365, 0xc57e45, 0xce8952][i % 4]
    wood.box([0, -0.12, z], [12, 0.24, 0.485], color)
    for (const side of [-1, 1]) {
      const x = side * swings.lane
      const paint = side < 0 ? 0xd64a1e : 0x1b6599
      wood.box([x, 0.002, z], [3.56, 0.022, 0.486], paint)
      for (const edge of [-1.54, 1.54]) wood.box([x + edge, 0.018, z], [0.068, 0.015, 0.485], cream)
      wood.oval([side * 5.6, 0, z], [0.065, 0.029, 0.065], iron, [0, 0, 0], 6)
    }
  }
  for (const side of [-1, 1]) {
    wood.box([side * 4, -0.32, 0], [0.24, 0.22, 12], 0x6b3824)
    wood.box([0, -0.35, side * 5.78], [12, 0.29, 0.32], cedar)
    wood.box([0, -0.4, side * 5.91], [11.97, 0.08, 0.082], gold)
    const x = side * swings.lane
    const ring = new T.RingGeometry(1.03, 1.17, 36).rotateX(-Math.PI / 2)
    wood.add(ring.translate(x, 0.03, 0), cream)
    // Old paired ski insignia, seen again on the chalet bunting.
    for (const angle of [-0.47, 0.47]) {
      wood.box([x, 0.045, 0], [0.116, 0.022, 1.64], cream, [0, angle, 0])
      wood.oval([x - 0.81 * Math.sin(angle), 0.045, -0.81 * Math.cos(angle)], [0.062, 0.021, 0.079], cream)
    }
  }
  wood.box([0, 0.014, 0], [0.19, 0.03, 12], 0x815039)
  const plank = wood.draw(mat)
  const structures = model.rockers.decks.map((deck) => {
    const board = plank.clone()
    board.position.set(swings.x, swings.y, -deck.s)
    scene.add(board)
    for (const side of [-1, 1]) {
      const x = swings.x + side * 6.92,
        z = -deck.s + 3
      const foot = floorY(x, z)
      frame.pole([x, foot - 0.42, z], [x, foot + 3.7, z], 0.095, cedar)
      frame.oval([x, foot + 3.81, z], [0.16, 0.16, 0.16], gold)
      frame.box([x + 0.43 * side, foot + 2.49, z], [0.88, 2.1, 0.065], side > 0 ? 0x135888 : 0xe4561e)
      frame.box([x + 0.43 * side, foot + 1.83, z], [0.89, 0.12, 0.07], cream)
      frame.box([x + 0.43 * side, foot + 1.63, z], [0.89, 0.055, 0.071], cream)
      const z0 = -deck.s + 6.13 * side
      frame.pole(
        [swings.x, swings.y - 0.22, z0 - side * 0.4],
        [swings.x, swings.y - 0.22, z0],
        0.37,
        iron,
        0.37,
        20
      )
      frame.pole([swings.x, swings.y - 0.22, z0], [swings.x, swings.y - 0.22, z0 + 0.08 * side], 0.21, gold)
    }
    return { deck, board }
  })
  const stand = frame.draw(mat)
  scene.add(stand)
  return () => {
    const a = model.chuan
    stand.visible = a.s < 370 && a.x < 70
    for (const { deck, board } of structures) {
      board.visible = stand.visible
      board.rotation.z = deck.angle
    }
  }
}

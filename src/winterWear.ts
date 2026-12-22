import * as T from 'three'
import { Paint, tau } from './paint'
import { mix, smooth, random } from './course'

// Broad, overlapping volumes curl back from the temples and crown. The
// scalp end stays put; wind changes the lay of the free end of each lock.
export function whiteHair(material: T.Material) {
  const hair = new T.Group()
  const spans = 28,
    sides = 56
  const waves = [
    { x: 0, y: 0.068, w: 0.302, h: 0.202, z: 0.239 },
    { x: -0.192, y: 0.033, w: 0.163, h: 0.155, z: 0.284 },
    { x: 0.187, y: 0.021, w: 0.164, h: 0.144, z: 0.242 },
    { x: -0.023, y: 0.211, w: 0.26, h: 0.13, z: 0.3 }
  ].map((lock, k) => {
    const mesh = new T.PlaneGeometry(1, 1, sides, spans)
    const pos = mesh.getAttribute('position')
    const colors = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
    for (let j = 0; j < pos.count; j++) {
      const a = (-(j % (sides + 1)) / sides) * tau - Math.PI / 2,
        v = Math.floor(j / (sides + 1)) / spans
      const lit = 0.5 + 0.5 * Math.sin(a)
      const fibre = a + 0.34 * v + 0.055 * Math.sin(v * 8 + k)
      const c =
        0.647 +
        0.176 * lit +
        0.041 * Math.sin(fibre * 7 + k) +
        0.039 * v +
        0.076 * Math.sin(fibre * 18 + 2 * k) +
        0.029 * Math.sin(fibre * 27)
      colors.setXYZ(j, c, c + 0.038, c + 0.096 - 0.077 * lit)
    }
    mesh.setAttribute('color', colors)
    const piece = new T.Mesh(mesh, material)
    piece.frustumCulled = false
    hair.add(piece)
    return { pos, mesh, lock }
  })
  function sweep(t: number, speed: number, lean: number) {
    const moving = smooth(speed, 0, 19)
    waves.forEach(({ pos, mesh, lock }, k) => {
      for (let row = 0; row <= spans; row++) {
        const v = row / spans,
          curl = v * v,
          wind = t * 5.1 - v * 4.1 + k * 0.84
        const r = Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.61) * (1.19 - 0.34 * v)
        const x =
          lock.x * (0.78 + 0.29 * v) +
          curl * (0.054 + 0.047 * Math.sin(wind) - 0.087 * lean) +
          0.029 * Math.sin(v * 6.3 + k * 0.86)
        const y =
          lock.y +
          0.042 * Math.sin(v * Math.PI * 1.69 + 0.28 * k) -
          curl * (0.095 - 0.048 * moving) +
          0.044 * Math.sin(wind) * moving * curl
        const z = mix(k === 3 ? -0.215 : -0.149, 0.16 + lock.z + 0.107 * moving, v)
        for (let side = 0; side <= sides; side++) {
          const a = (-side / sides) * tau - Math.PI / 2
          const width = r * (1 + 0.025 * Math.sin(4 * a + 4 * v + k) + 0.017 * Math.sin(8 * a + v * 2))
          pos.setXYZ(
            row * (sides + 1) + side,
            x + Math.cos(a) * width * lock.w,
            y + Math.sin(a) * width * lock.h + 0.028 * Math.cos(a) * v,
            z + 0.06 * Math.cos(a + 0.44 * k) * r * v
          )
        }
      }
      pos.needsUpdate = true
      mesh.computeVertexNormals()
    })
  }
  return { hair, sweep }
}

export function greatcoat(material: T.Material) {
  const cloth = new Paint()
  cloth.contour(
    [
      [-0.178, 0.337, 0.25, 0.027],
      [-0.051, 0.326, 0.237],
      [0.196, 0.3, 0.203],
      [0.428, 0.341, 0.217],
      [0.536, 0.382, 0.207],
      [0.584, 0.31, 0.187],
      [0.637, 0.155, 0.147]
    ],
    0x202837,
    36
  )
  cloth.contour(
    [
      [0.51, 0.257, 0.233],
      [0.58, 0.298, 0.243],
      [0.688, 0.243, 0.217]
    ],
    0x172031
  )
  cloth.curved(
    [
      [-0.34, 0.55, 0.119],
      [-0.18, 0.485, 0.186],
      [0, 0.439, 0.218],
      [0.18, 0.485, 0.186],
      [0.34, 0.55, 0.119]
    ],
    0.009,
    0x3a4758
  )
  cloth.curved(
    [
      [0, 0.46, 0.218],
      [0, 0.242, 0.217],
      [0, 0.031, 0.242],
      [0, -0.14, 0.266]
    ],
    0.006,
    0x151d2a
  )
  cloth.contour(
    [
      [-0.02, 0.342, 0.25],
      [0.044, 0.328, 0.244]
    ],
    0x171f2b
  )
  for (const side of [-1, 1]) cloth.oval([0.121 * side, 0.008, 0.237], [0.014, 0.017, 0.008], 0x728092)
  const rng = random(48)
  for (let j = 0; j < 82; j++) {
    const x = (rng() - 0.5) * 0.65,
      y = 0.568 - rng() * 0.055
    const z = 0.207 * Math.sqrt(Math.max(0, 1 - (x / 0.367) ** 2))
    cloth.oval(
      [x, y, z],
      [0.006 + 0.019 * rng(), 0.005 + 0.009 * rng(), 0.014],
      j % 3 ? 0x96adbe : 0xd1dfeb,
      undefined,
      5
    )
  }
  const top = cloth.draw(material)
  // The coat has two sewn panels, overlapping at the belt with an open
  // centre vent. Each panel has one broad fold and a weighted hem.
  const tails = new T.Group()
  const across = 13,
    along = 18
  const panels = [-1, 1].map((sign) => {
    const g = new T.PlaneGeometry(1, 1, across, along)
    const p = g.getAttribute('position')
    const colors = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
    for (let n = 0; n < p.count; n++) {
      const u = (n % (across + 1)) / across,
        v = Math.floor(n / (across + 1)) / along
      const tone = 0.122 + 0.023 * Math.sin(u * 5 + 0.5) - 0.026 * v - (u === 0 || v === 1 ? 0.028 : 0)
      colors.setXYZ(n, tone, tone + 0.035, tone + 0.093)
    }
    g.setAttribute('color', colors)
    const piece = new T.Mesh(g, material)
    piece.frustumCulled = false
    tails.add(piece)
    return { g, p, sign }
  })
  function billow(t: number, speed: number, turn: number) {
    const f = smooth(speed, 0, 20)
    for (const { g, p, sign } of panels) {
      for (let j = 0; j <= along; j++) {
        const v = j / along,
          wind = v * 4.32 - t * 5.43 + sign * 0.63
        const opening = (0.021 + 0.088 * f) * smooth(v, 0.17, 1)
        const sway = v * v * (0.073 * f * Math.sin(wind * 0.72) - 0.27 * turn)
        for (let k = 0; k <= across; k++) {
          const u = k / across,
            edge = Math.abs(2 * u - 1)
          const length = v * (1 - 0.049 * edge ** 5)
          const fold = Math.sin(4.64 * u + 0.28 * Math.cos(wind)) * 0.064
          const lift = f * v * (0.124 * Math.sin(wind + 0.62 * u) + 0.065 * turn * sign)
          const x = sign * (-0.011 + opening + u * (0.269 + 0.092 * v)) + sway
          const y = 0.118 - length * (0.763 - 0.389 * f) + fold * (0.45 + 0.55 * v) + lift
          const z =
            0.204 -
            0.112 * u * u +
            length * (0.193 + 0.69 * f) +
            0.033 * f * Math.sin(wind) * v +
            0.024 * sign
          p.setXYZ(j * (across + 1) + k, x, y, z)
        }
      }
      p.needsUpdate = true
      g.computeVertexNormals()
    }
  }
  return { top, tails, billow }
}

// The grip and the strap are separate. After the fingers open the grip
// pivots below the wrist, leaving both hands free for the handle.
export function longPole(material: T.Material, side: number) {
  const model = new Paint()
  const strap = new Paint().curved(
    [
      [0, 0.024, 0],
      [-side * 0.036, 0.079, 0.039],
      [-side * 0.058, 0.035, 0.096],
      [0, -0.075, 0.078],
      [0, -0.013, 0.031]
    ],
    0.012,
    0x543924,
    6,
    12
  )
  model.pole([0, 0, -0.167], [0, 0, 0.118], 0.036, 0x28323a, 0.028, 12)
  model.pole([0, 0, 0.118], [0, 0, 1.571], 0.019, 0x425262, 0.012, 10)
  model.pole([0, 0, 0.135], [0, 0, 0.232], 0.021, 0xd6a653, 0.02, 10)
  model.pole([0, 0, 1.37], [0, 0, 1.54], 0.016, 0xc6d4dd, 0.012)
  model.add(new T.TorusGeometry(0.082, 0.012, 5, 12).translate(0, 0, 1.414), 0x263545)
  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3
    model.pole([0, 0, 1.414], [Math.cos(a) * 0.078, Math.sin(a) * 0.078, 1.414], 0.009, 0x3b4854)
  }
  const shaft = model.draw(material),
    loop = strap.draw(material)
  const base = new T.Group()
  base.add(shaft, loop)
  const direction = new T.Vector3(),
    forward = new T.Vector3(0, 0, 1)
  function swing(hand: T.Vector3, cycle: number, loose: number, throwTime: number) {
    const fly = smooth(throwTime, 0, 0.43)
    const drop = 0.09 * loose + 0.034 * loose * Math.sin(cycle * 1.3)
    base.position.copy(hand)
    base.position.x += side * (loose * 0.09 + fly * 1.94)
    base.position.y += Math.sin(fly * Math.PI) * 0.37
    base.position.z += loose * 0.12 + fly * 2.65
    shaft.position.set(side * 0.026 * loose, -drop, 0.126 * loose)
    loop.scale.set(1 + loose * 0.8, 1 + loose, 1 + loose * 0.62)
    const spread = side * (0.37 + 0.31 * loose + 0.18 * Math.sin(cycle)) - 0.2 * loose
    const y = -hand.y + drop + 0.024 + 0.166 * (1 + Math.sin(cycle)) + 0.145 * loose
    direction.set(spread, y, Math.sqrt(Math.max(0.14, 1.571 ** 2 - y * y - spread * spread))).normalize()
    shaft.quaternion.setFromUnitVectors(forward, direction)
    shaft.rotateX(-fly * 2.51)
    shaft.rotateY(side * fly * 1.4)
    base.visible = fly < 1
  }
  return { base, swing }
}

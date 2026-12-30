import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Paint, tau, rgb } from './paint'
import { clamp, smooth, mix, random } from './course'
import { silkRibbon } from './ribbon'
import { greatcoat, longPole, whiteHair } from './winterWear'
import type { FieldSkier } from './fieldSkier'
import type { Run } from './race'

const wool = 0xffe9be,
  black = 0x201e29,
  hair = 0x38231e,
  leather = 0x663a27,
  skin = 0xf2ae70
const ice = 0x284875,
  sun = 0xf16125,
  brass = 0xe6a34a

function runner(color: number, borrowed = false, sides = [-1, 1]) {
  const tail = borrowed ? 1.48 : 1.19
  const p = new Paint()
  for (const side of sides) {
    const x = 0.22 * side
    p.box([x, 0.031, (tail - 1.08) / 2], [0.154, 0.044, tail + 1.08], color)
    p.box([x, 0.011, (tail - 1.08) / 2], [0.164, 0.021, tail + 1.1], 0x3a312a)
    if (borrowed) {
      // Hinged heel, reinforced ankle and silver buckles for the low angle.
      p.box([x, 0.14, 0.186], [0.144, 0.12, 0.12], 0x363540, [0.21, 0, 0])
      p.box([x, 0.191, 0.21], [0.113, 0.018, 0.082], 0xada99e, [0.21, 0, 0])
      p.add(new RoundedBoxGeometry(0.198, 0.13, 0.466, 4, 0.056).translate(x, 0.135, -0.012), 0x1b1d25)
      p.oval([x, 0.178, -0.139], [0.107, 0.094, 0.159], 0x1e222a, undefined, 30)
      const boot = new Paint()
      boot.contour(
        [
          [0.108, 0.1, 0.147],
          [0.165, 0.125, 0.169],
          [0.23, 0.111, 0.142],
          [0.338, 0.124, 0.139],
          [0.415, 0.133, 0.132]
        ],
        0x292a31,
        28
      )
      p.add(boot.geometry().translate(x, 0, 0), 0xffffff)
      for (let n = 0; n < 3; n++) {
        const h = 0.207 + n * 0.081
        p.oval([x, h, -0.016], [0.137, 0.042, 0.162], 0x161823, undefined, 24)
        p.add(new RoundedBoxGeometry(0.023, 0.052, 0.118, 3, 0.007).translate(x + 0.134, h, -0.039), 0xb7b5ac)
        p.box([x + 0.149, h, -0.042], [0.008, 0.03, 0.08], 0x20212a)
        p.oval([x + 0.154, h, -0.037], [0.004, 0.009, 0.042], 0x9098a1)
        for (const z of [0.034, 0.065]) p.oval([x + 0.134, h, z], [0.006, 0.008, 0.007], 0xd4c4a3)
      }
      // Match the ivory slashes on the pair displayed beside the portrait.
      for (const z of [-0.78, 0.91]) {
        const mark = new T.PlaneGeometry(0.151, 0.142).rotateX(-Math.PI / 2)
        const pos = mark.getAttribute('position')
        for (let k = 0; k < pos.count; k++) {
          pos.setZ(k, pos.getZ(k) + Math.sign(z) * pos.getX(k) * 1.18)
        }
        p.add(mark.translate(x, 0.055, z), 0xfff2d2)
      }
      for (const edge of [-1, 1]) p.box([x + 0.076 * edge, 0.052, 0.2], [0.006, 0.007, 2.56], 0x934927)
    } else {
      p.box([x, 0.067, 0.167], [0.034, 0.009, 1.915], wool)
      for (const j of [0.84, 0.928]) p.box([x, 0.072, j], [0.15, 0.012, 0.032], wool)
    }
    const g = new T.PlaneGeometry(0.158, 0.31, 5, 16)
    const points = g.getAttribute('position')
    for (let i = 0; i < points.count; i++) {
      const t = Math.PI * (i / points.count) * 0.5
      points.setXYZ(
        i,
        x + points.getX(i) * (borrowed ? 1 - 0.46 * (t / 1.57) ** 8 : 1),
        0.041 + 0.179 * (1 - Math.cos(t)),
        -1.07 - 0.237 * Math.sin(t)
      )
    }
    g.computeVertexNormals()
    p.add(g, color)
    if (borrowed) continue
    p.box([x, 0.076, 0.005], [0.19, 0.069, 0.452], borrowed ? 0x414754 : brass)
    p.oval([x, 0.171, -0.064], [0.116, 0.119, 0.229], borrowed ? black : leather)
    p.oval([x, 0.23, 0.03], [0.111, 0.151, 0.13], borrowed ? 0x2d313a : 0x724228)
    for (let k = 0; k < 2; k++)
      p.box([x, 0.21 + 0.061 * k, 0.062], [0.222, 0.024, 0.151], borrowed ? 0xaaadb1 : brass)
  }
  return p
}

function makeHat(blue: boolean, withGoggles = true) {
  const p = new Paint(),
    color = blue ? 0x17395e : 0xe6551b
  p.contour(
    [
      [0.058, 0.281, 0.276],
      [0.164, 0.291, 0.29],
      [0.248, 0.248, 0.258],
      [0.34, 0.142, 0.143],
      [0.373, 0.03, 0.03]
    ],
    color,
    28
  )
  p.contour(
    [
      [0.125, 0.298, 0.294],
      [0.158, 0.3, 0.293],
      [0.183, 0.29, 0.288]
    ],
    wool,
    28
  )
  for (let j = 0; j < 35; j++) {
    const a = (j * tau) / 35,
      cs = Math.cos(a),
      sn = Math.sin(a)
    p.pole([0.282 * cs, 0.051, 0.281 * sn], [0.294 * cs, 0.126, 0.29 * sn], 0.012, color)
  }
  p.oval([0, 0.422, 0.064], [0.121, 0.118, 0.117], wool)
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18
    p.oval(
      [0.098 * Math.cos(a), 0.434 + Math.sin(a * 3) * 0.049, 0.064 + 0.09 * Math.sin(a)],
      [0.041, 0.067, 0.038],
      0xffe7b7,
      undefined,
      6
    )
  }
  if (!withGoggles) return p
  p.contour(
    [
      [0.068, 0.306, 0.294],
      [0.115, 0.31, 0.301]
    ],
    0x654126,
    26
  )
  for (const side of [-1, 1]) {
    p.oval([side * 0.121, 0.129, -0.268], [0.151, 0.094, 0.077], brass, [0, side * -0.46, 0])
    p.oval([side * 0.126, 0.13, -0.291], [0.13, 0.078, 0.071], 0x633128, [0, side * -0.46, 0])
    p.oval([side * 0.118, 0.141, -0.33], [0.099, 0.033, 0.04], 0xff9f30, [0, side * -0.41, 0.08])
    p.oval([side * 0.103, 0.149, -0.365], [0.046, 0.014, 0.016], 0xffeec6)
  }
  return p
}
function makeFace(eyes: Paint) {
  const p = new Paint()
  p.oval([0, 0, -0.014], [0.257, 0.264, 0.252], skin, undefined, 24)
  p.oval([0, 0.022, 0.096], [0.291, 0.283, 0.224], hair, undefined, 20)
  p.oval([0, -0.064, -0.276], [0.059, 0.05, 0.058], 0xe7894d)
  for (const side of [-1, 1]) {
    p.oval([side * 0.242, -0.058, -0.034], [0.057, 0.073, 0.052], skin)
    eyes.oval([side * 0.111, -0.025, -0.245], [0.026, 0.038, 0.019], black)
    eyes.oval([side * 0.115, -0.016, -0.26], [0.009, 0.012, 0.006], wool)
    p.pole([side * 0.071, 0.019, -0.259], [side * 0.158, 0.034, -0.22], 0.013, hair, 0.004)
    p.oval([side * 0.149, -0.097, -0.194], [0.054, 0.026, 0.019], 0xef854e, [0, side * -0.619, 0])
    for (let j = 0; j < 4; j++)
      p.oval([side * (0.08 + 0.05 * j), 0.122 - 0.017 * j, -0.18 + 0.054 * j], [0.08, 0.149, 0.096], hair, [
        0.19,
        0.133,
        side * 0.41
      ])
  }
  p.curved(
    [
      [-0.077, -0.125, -0.224],
      [-0.02, -0.151, -0.224],
      [0.079, -0.137, -0.221]
    ],
    0.008,
    leather
  )
  return p
}

// The contact stays on the receiving skier through the shake-off, even
// after the drifting particles have passed. None on a clean escape.
function snowClumps(mat: T.Material, radius: number) {
  const p = new Paint()
  const rng = random(318)
  for (let i = 0; i < 18; i++) {
    const unit = (0.1 + rng() * 0.19) * radius
    p.oval(
      [(rng() - 0.5) * radius * 1.36, (rng() - 0.5) * radius * 0.23, (rng() - 0.5) * radius * 0.91],
      [unit * 1.23, unit * 0.92, unit],
      0xf8fbff,
      undefined,
      6
    )
  }
  return p.draw(mat)
}

function exhalation() {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const ctx = c.getContext('2d')!
  for (const [x, y, radius] of [
    [32, 54, 30],
    [53, 47, 39],
    [67, 34, 21]
  ]) {
    const wash = ctx.createRadialGradient(x, y, 0, x, y, radius)
    wash.addColorStop(0, '#ffffffd9')
    wash.addColorStop(1, '#ffffff00')
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, c.width, c.height)
  }
  return new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthWrite: false }))
}

function numberPatch(number: number) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 224
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#ffedca'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.strokeStyle = '#b9a187'
  ctx.lineWidth = 3
  ctx.setLineDash([8, 5])
  ctx.strokeRect(8, 8, 240, 208)
  ctx.fillStyle = '#1c3248'
  ctx.font = '900 165px Georgia,serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(number), 128, 120)
  const map = new T.CanvasTexture(c)
  map.anisotropy = 8
  const material = new T.MeshBasicMaterial({ map, side: T.DoubleSide })
  const g = new T.PlaneGeometry(0.538, 0.405, 16, 4)
  const p = g.getAttribute('position')
  for (let j = 0; j < p.count; j++) {
    const t = p.getX(j) * 3.48
    p.setXYZ(j, 0.326 * Math.sin(t), p.getY(j) + 0.317, 0.262 * Math.cos(t))
  }
  return new T.Mesh(g, material)
}

function wovenScarf(color: number, mat: T.Material, len: number, width: number, side: number) {
  const g = new T.PlaneGeometry(width, len, 4, 26),
    p = g.getAttribute('position')
  const col = []
  for (let j = 0; j < p.count; j++)
    col.push(
      ...rgb(color !== 0x1c2335 && (Math.floor(j / 5) === 24 || Math.floor(j / 5) === 22) ? wool : color)
    )
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  function wave(t: number, speed: number, turn: number) {
    const spread = 0.1 + 0.89 * clamp(speed / 17, 0, 1)
    for (let k = 0; k <= 26; k++) {
      const v = k / 26,
        wind = v * 9 - 9 * t + side
      for (let i = 0; i <= 4; i++) {
        const u = (i / 4 - 0.5) * width
        const x = side * (0.17 + v * 0.41) + u + v * (0.148 * Math.sin(wind * 0.91) - turn * 0.18)
        const y =
          v * (0.153 * Math.sin(wind) + 0.055 * Math.cos(t * 6)) +
          u * Math.cos(wind) +
          0.011 * Math.sin(3 * i)
        p.setXYZ(k * 5 + i, x, y - (1 - spread) * v * len, 0.18 + v * len * spread)
      }
    }
    p.needsUpdate = true
    g.computeVertexNormals()
  }
  return { mesh, wave }
}

export function skier(blue: boolean, mat: T.ShaderMaterial) {
  const root = new T.Group(),
    pelvis = new T.Group(),
    upper = new T.Group(),
    head = new T.Group()
  const color = blue ? 0x246ca1 : 0xf26820,
    dark = blue ? 0x123957 : 0xad3d12,
    trouser = blue ? 0x253246 : 0x543725
  const skis = runner(blue ? ice : sun).draw(mat)
  const borrowed = new T.Group()
  if (blue) {
    // The same number as the pair leaning beside the photograph.
    const label = document.createElement('canvas')
    label.width = 128
    label.height = 96
    const ink = label.getContext('2d')!
    ink.fillStyle = '#fff1ca'
    ink.font = '900 77px Georgia,serif'
    ink.textAlign = 'center'
    ink.fillText('35', 64, 73)
    const stamp = new T.Mesh(
      new T.PlaneGeometry(0.148, 0.138),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(label),
        transparent: true,
        depthWrite: false
      })
    )
    stamp.rotation.x = -Math.PI / 2
    for (const side of [-1, 1]) {
      const patch = stamp.clone()
      patch.position.set(0.22 * side, 0.079, 1.32)
      const blade = runner(0xffad38, true, [side]).draw(mat)
      blade.add(patch)
      borrowed.add(blade)
    }
  }
  root.add(skis, borrowed, pelvis)
  pelvis.add(upper)
  const jacket = new Paint()
  jacket.contour(
    [
      [-0.09, 0.04, 0.04],
      [-0.071, 0.311, 0.218],
      [0.046, 0.327, 0.226],
      [0.183, 0.294, 0.223],
      [0.372, 0.306, 0.246],
      [0.498, 0.348, 0.217],
      [0.59, 0.24, 0.169],
      [0.62, 0.095, 0.09]
    ],
    color,
    26
  )
  jacket.contour(
    [
      [-0.057, 0.312, 0.224],
      [0.002, 0.34, 0.242],
      [0.036, 0.336, 0.235]
    ],
    dark
  )
  jacket.pole([0, 0.058, -0.228], [0, 0.545, -0.199], 0.013, brass)
  jacket.oval([0, 0.613, 0.039], [0.293, 0.112, 0.235], dark)
  jacket.oval([0, 0.68, 0.028], [0.26, 0.081, 0.244], color)
  const uniform = new Paint()
  for (const s of [-1, 1]) {
    uniform.curved(
      [
        [s * 0.185, 0.114, 0.232],
        [s * 0.222, 0.52, 0.17],
        [s * 0.226, 0.58, 0],
        [s * 0.206, 0.484, -0.181]
      ],
      0.036,
      wool
    )
    jacket.oval([s * 0.205, 0.089, -0.156], [0.074, 0.058, 0.042], dark)
  }
  const bib = numberPatch(blue ? 36 : 35)
  const front = bib.clone()
  front.rotation.y = Math.PI
  const bibs = uniform.draw(mat)
  bibs.add(bib, front)
  const jacketMesh = jacket.draw(mat)
  upper.add(jacketMesh, bibs, head)
  const pupils = new Paint()
  const face = makeFace(pupils).draw(mat),
    eyes = pupils.draw(mat),
    cap = makeHat(blue).draw(mat)
  const sideburns = new Paint()
  for (const s of [-1, 1]) {
    sideburns.oval([s * 0.233, -0.071, -0.038], [0.055, 0.099, 0.079], hair, [0.14, 0, 0])
    if (!blue) sideburns.oval([s * 0.056, -0.11, -0.244], [0.071, 0.023, 0.018], hair, [0, 0, -s * 0.234])
  }
  const grey = sideburns.draw(mat)
  const breath = exhalation()
  head.add(face, cap, grey, breath)
  const smile = new Paint()
    .oval([0, 0, 0], [0.086, 0.04, 0.016], 0x472022)
    .oval([0, -0.014, -0.009], [0.049, 0.013, 0.008], 0xe08c78)
    .draw(mat)
  smile.position.set(0, -0.146, -0.219)
  const hatSnow = snowClumps(mat, 0.232)
  const shoulderSnow = snowClumps(mat, 0.238)
  const mittenSnow = snowClumps(mat, 0.128)
  head.add(smile, eyes, hatSnow)
  upper.add(shoulderSnow)
  const swept = whiteHair(mat)
  head.add(swept.hair)
  head.position.set(0, 0.911, -0.036)
  const streamers = [wovenScarf(dark, mat, 0.91, 0.128, -1), wovenScarf(color, mat, 0.66, 0.12, -1)]
  for (const cloth of streamers) upper.add(cloth.mesh)
  const mourningScarf = wovenScarf(0x1c2335, mat, 0.87, 0.128, 1)
  upper.add(mourningScarf.mesh)
  const legs = [1, -1].map((s) => {
    const thigh = new Paint().pole([0, 0, 0], [0, -1, 0], 0.151, trouser, 0.116, 12).draw(mat)
    const knee = new Paint().oval([0, 0, 0], [0.129, 0.119, 0.121], trouser).draw(mat)
    const shin = new Paint().pole([0, 0, 0], [0, -1, 0], 0.109, trouser, 0.093, 12).draw(mat)
    root.add(thigh, knee, shin)
    const a = new Paint()
    a.oval([0.017 * s, -0.154, 0], [0.136, 0.247, 0.127], color, [0.09, 0, 0.081 * s])
    a.oval([0.024 * s, -0.335, -0.116], [0.113, 0.127, 0.202], color, [0.405, 0.1, 0])
    a.pole([0.019 * s, -0.326, -0.24], [0.019 * s, -0.343, -0.304], 0.102, wool, 0.091)
    a.oval([0.021 * s, -0.386, -0.349], [0.092, 0.095, 0.114], dark)
    a.oval([-0.041 * s, -0.36, -0.374], [0.051, 0.052, 0.062], dark)
    const arm = a.draw(mat)
    arm.position.set(0.311 * s, 0.46, 0)
    const pole = new Paint()
    pole.pole([0, 0.13, -0.04], [0, -0.45, 1.14], 0.016, slateMetal, 0.01)
    pole.oval([0, -0.422, 1.067], [0.072, 0.069, 0.021], black, [0.42, 0, 0])
    const stick = pole.draw(mat)
    // A raised pole catches the light along the ferrule and basket rim.
    const glint = new Paint()
      .pole([0, 0.16, -0.398], [0, 0, 0], 0.016, wool)
      .oval([0, 0, 0], [0.076, 0.072, 0.023], brass, [0.42, 0, 0])
      .draw(mat)
    glint.position.set(0, -0.422, 1.067)
    stick.add(glint)
    stick.position.set(0.021 * s, -0.386, -0.349)
    arm.add(stick)
    upper.add(arm)
    const sleeve = new Paint().pole([0, 0, 0], [0, -1, 0], 0.142, 0x1d2532, 0.112, 14).draw(mat)
    const forearm = new Paint().pole([0, 0, 0], [0, -1, 0], 0.119, 0x242c3b, 0.083, 14).draw(mat)
    const gloveModel = new Paint()
    gloveModel.oval([0, 0, 0], [0.103, 0.098, 0.081], 0x131a27)
    gloveModel.oval([-0.063 * s, 0.037, 0.029], [0.051, 0.069, 0.054], 0x282c35)
    for (let j = 0; j < 4; j++)
      gloveModel.oval([-0.065 + j * 0.044, 0.022, -0.041], [0.027, 0.079, 0.06], 0x1e2534)
    const glove = gloveModel.draw(mat)
    const joint = new Paint().oval([0, 0, 0], [0.128, 0.136, 0.123], 0x202837).draw(mat)
    const poleRig = longPole(mat, s)
    root.add(sleeve, forearm, glove, joint, poleRig.base)
    return { s, arm, thigh, knee, shin, stick, glint, sleeve, forearm, glove, joint, poleRig }
  })
  const coat = greatcoat(mat)
  upper.add(coat.top)
  pelvis.add(coat.tails)
  const down = new T.Vector3(0, -1, 0),
    a = new T.Vector3(),
    b = new T.Vector3(),
    line = new T.Vector3()
  function bone(mesh: T.Mesh, from: T.Vector3, to: T.Vector3) {
    line.subVectors(to, from)
    mesh.position.copy(from)
    mesh.scale.y = line.length()
    mesh.quaternion.setFromUnitVectors(down, line.normalize())
  }
  // Right edge grab for 36, mirrored by 35. Aim the existing mitten at the
  // raised edge in shoulder space and fold both knees with the moving bindings.
  const grabSide = blue ? 1 : -1
  const mitten = new T.Vector3(0.023 * grabSide, -0.386, -0.349).normalize()
  const reach = new T.Quaternion(),
    folded = new T.Vector3(),
    axis = new T.Vector3()
  const shaft = new T.Vector3(0, -0.45, 1.14).normalize()
  const local = new T.Quaternion()
  const aim = new T.Euler(0, 0, 0, 'YXZ')
  // The torso is scaled differently along each axis. Solve the basket's
  // height in shoulder space so the plant does not stab through the snow.
  function posePole(
    arm: T.Mesh,
    stick: T.Mesh,
    side: number,
    weight: number,
    height: number,
    out: number,
    trail: number
  ) {
    local.copy(upper.quaternion).invert()
    const normal = a.set(0, 1, 0).applyQuaternion(local).multiply(upper.scale)
    const hand = b.copy(stick.position).applyQuaternion(arm.quaternion).add(arm.position)
    const dy = (height - pelvis.position.y - normal.dot(hand)) / normal.length()
    const tip = folded.set(0, -0.45, 1.14 * stick.scale.z)
    const across = Math.sqrt(Math.max(0, tip.lengthSq() - dy * dy))
    axis
      .set(side * out, 0, trail)
      .applyQuaternion(local)
      .divide(upper.scale)
      .setLength(across)
    axis
      .addScaledVector(normal.normalize(), dy)
      .normalize()
      .applyQuaternion(local.copy(arm.quaternion).invert())
    stick.quaternion.slerp(reach.setFromUnitVectors(tip.normalize(), axis), weight)
  }
  function pose(
    run: Run,
    t: number,
    look: number,
    airborne: number,
    effort: number,
    stumble = 0,
    plow = 0,
    sledRoot?: T.Group,
    activeBlue = run.mirror ? !blue : blue,
    field?: FieldSkier,
    point = field?.point ?? 0
  ) {
    const rider = activeBlue ? run.blue : run.orange
    const { lean: turn, speed, trick, landing } = rider
    const prank = run.prank
    const tap = field?.tap ?? 0
    const recall = !field && !activeBlue ? run.recognition : 0
    const pennant = run.mirror && !activeBlue ? run.waveToFriend : 0
    const guard = run.index === 1 ? Math.abs(recall) : 0
    const protectSide = Math.sign(recall)
    const topple = field ? smooth(field.recovery, 0, 0.43) : 0
    const pushBall = field?.pushing ?? 0
    const ageOfSnow = field ? run.time - field.buriedAt : 10
    const buried = smooth(ageOfSnow, 0, 0.075) * (1 - smooth(ageOfSnow, 0.65, 1.38))
    const { winter: age, tension: strain, contact: grip, loosen: loose, releaseTime: release } = run
    const linked = rider.linked ? airborne : 0
    const mourning = blue && age === 74
    const kid = 1 - smooth(age, 11, 23),
      old = smooth(age, 40, 74),
      young = age === 24,
      master = age === 61
    const counter = prank.result === 'counter'
    const feature = run.index < 2 || prank.manual
    const reply = prank.throwing ? 1 : counter ? smooth(prank.since, 0, 0.105) : 0
    const dipping = activeBlue ? reply * (prank.throwing ? prank.dip : prank.cut) : prank.dip * (1 - reply)
    const cut = prank.cut * (activeBlue ? prank.fanSide * reply : prank.side * (1 - reply))
    const hit = activeBlue ? prank.result === 'hit' : counter
    const duck = hit ? prank.flinch : 0
    const shield = feature ? duck : 0
    const prankster = feature && (activeBlue ? counter : prank.result === 'hit')
    const laugh = prankster ? prank.laugh : 0
    // He checks whether the spray connected before he breaks into laughter.
    const turnBack =
      prankster && !prank.manual && prank.since < 1.08 ? smooth(prank.since, 0.73, 1.08) : laugh
    const startled = activeBlue ? 0 : prank.surprise
    const plant = activeBlue ? 0 : prank.push
    const stroke = smooth(prank.since, 1.28, 1.61)
    const chuckle = laugh * Math.sin(prank.since * 25)
    const peek = activeBlue ? 0 : Math.max(run.salute.watch, feature ? prank.look * (1 - prank.dip) : 0)
    const check = Math.max(peek, turnBack * (1 - plant * stroke), startled)
    const followLook = look * (1 - peek)
    const side = counter || prank.throwing ? -prank.fanSide : prank.side
    const sign = activeBlue ? -side : run.salute.watch ? run.salute.orange.side : side
    const wavePole = activeBlue ? 0 : Math.max(run.wave, run.oldWave, run.beckon)
    const watching = activeBlue ? run.waitLook : wavePole
    const carve = activeBlue ? 0 : run.finalCarve
    const sweep = cut * (feature ? 0.932 : 0.64) + stumble * 0.59 + carve * 0.25
    const tuck = rider.tuck * (1 - 0.71 * watching) * (activeBlue ? 1 : 1 - 0.62 * prank.look)
    const bodyH = mix(blue ? 1.087 : 1.052, blue ? 0.795 : 0.755, kid)
    const signal = activeBlue ? run.salute.blue : run.salute.orange
    // Xiaoman trades his automatic grab for the salute. Chuan's own trick
    // always takes priority over his answering gesture.
    const grab = smooth(trick, 0.04, 0.8) * (activeBlue ? 1 : 1 - smooth(signal.look, 0, 0.75))
    const glance = signal.look * (1 - grab)
    const salute = signal.lift * (1 - grab)
    const flick = signal.flick * salute
    const behind = smooth(activeBlue ? -run.gap : run.gap, -3, 3)
    const toward = -signal.side * (0.94 + 1.36 * behind - 0.3 * airborne)
    skis.rotation.set(0.46 * grab, sweep - grabSide * 0.36 * grab, grabSide * 0.49 * grab, 'YXZ')
    skis.position.set(grabSide * 0.06 * grab, 0.116 * grab, -0.13 * grab)
    if (topple) skis.rotation.x += 0.24 * topple
    skis.visible = !mourning
    borrowed.visible = mourning
    const brake = Math.max(plow, smooth(release, 0, 0.27) * (1 - smooth(release, 0.48, 1.39)))
    if (mourning)
      borrowed.children.forEach((blade, i) => {
        const side = i === 0 ? -1 : 1
        blade.position.x = side * (0.248 * brake - 0.15 * plow)
        blade.rotation.y = side * (0.252 * brake - 0.388 * plow)
        blade.rotation.z = side * plow * 0.192
        blade.position.y = -0.038 * plow
        blade.position.z = side * 0.142 * brake
      })
    jacketMesh.visible = !mourning
    coat.tails.visible = mourningScarf.mesh.visible = mourning
    root.scale.set(bodyH, bodyH * (young ? 1.068 : 1), bodyH)
    upper.scale.set(
      mourning ? 0.8 : (blue ? 0.97 : 1.12) * (young ? 0.93 : 1),
      (mourning ? 1.11 : 1) - 0.107 * kid,
      mourning ? 0.84 : blue ? 1 : 1.12
    )
    mat.uniforms.grey.value = master ? 1 : old
    const hairSize = mourning ? 0.836 : 0.91 + 0.28 * kid
    head.scale.set(hairSize, hairSize, hairSize)
    grey.visible = old > 0.38
    cap.visible = !mourning
    breath.visible = master || age === 74 || !!field?.rest
    if (breath.visible) {
      const air = field?.rest ? ((t + 0.14) % 3.2) / 1.82 : ((t + 0.14) % 2.16) / 1.44
      breath.material.opacity = (field?.rest ? 0.42 : 0.8) * smooth(air, 0, 0.23) * (1 - smooth(air, 0.41, 1))
      breath.position.set(
        (blue ? 1 : -1) * (0.12 + 0.93 * air),
        -0.15 + 0.41 * air,
        -0.35 + speed * 0.042 * air
      )
      breath.scale.set(0.27 + 1.16 * air, 0.2 + 0.76 * air, 1)
    }
    // With the cap on, only the swept ends at the temples and nape escape the brim.
    swept.hair.visible = mourning || master || age === 74
    if (swept.hair.visible) {
      swept.hair.position.y = mourning ? 0 : -0.102
      swept.hair.scale.set(1, mourning ? 1 : 0.51, mourning ? 1 : 0.82)
      swept.sweep(t, speed, turn)
    }
    bibs.visible = !mourning
    coat.top.visible = mourning
    const glide = smooth(speed, 0, 13)
    // The bindings stay planted. The knees lead the weight transfer, and the
    // hips follow the turn while the shoulders stay closer to the fall line.
    const stance =
      activeBlue && !mourning
        ? glide * (1 - Math.max(airborne, grab, prank.shot, dipping, duck, check, watching, run.rejoin))
        : 0
    const edging = stance * mix(turn, clamp(rider.lateral / 10, -1, 1), 0.36)
    const pressure = smooth(Math.abs(edging), 0.14, 0.91)
    // Absorb over the first 70 ms of contact instead of snapping down on the
    // landing frame. A powered landing then extends the legs into the runout.
    const absorb = smooth(landing, 0, 0.77) * (1 - smooth(landing, 0.77, 1))
    const spring = smooth(rider.stomp, 1.09, 1.31) * (1 - smooth(rider.stomp, 1.31, 1.53))
    const compression = mix(landing, (master ? 0.65 : 1) * absorb - 0.34 * spring, stance)
    const balance = Math.max(pressure, stance * absorb)
    const bounce =
      (Math.sin(t * 8.8) * 0.02 + Math.sin(t * 14.5) * 0.009) * glide * (master ? 0.42 : 1 + 0.4 * kid)
    const fold = 0.136 * glide + 0.176 * tuck + 0.091 * turn * turn + 0.048 * old + (master ? 0.064 : 0)
    const crouch =
      0.108 * dipping + 0.09 * duck + 0.063 * carve - 0.105 * check - 0.15 * shield + 0.023 * chuckle
    let h = mourning
      ? 1.025 -
        0.09 * glide -
        0.093 * tuck -
        0.065 * grip +
        bounce * 0.65 +
        grip * strain * 0.022 * Math.cos(t * 32)
      : mix(
          1.01 - fold + bounce - 0.066 * airborne - 0.16 * compression - 0.088 * stumble - crouch,
          0.595,
          grab
        )
    // The legs dig in first. As the pull grows his upper body is dragged forwards.
    h -= 0.41 * topple + 0.11 * pushBall
    const brace = grip * (1 - strain)
    pelvis.position.set(
      0.097 * turn + 0.19 * edging + 0.116 * (sign * dipping - cut + carve),
      h - 0.038 * brace,
      0.145 * glide + 0.067 * tuck + 0.072 * brace
    )
    upper.rotation.x =
      (mourning
        ? -0.155 - 0.213 * glide - 0.25 * tuck
        : -0.083 - 0.401 * glide - (young ? 0.618 : master ? 0.394 : 0.506) * tuck - 0.093 * old) +
      0.037 * Math.cos(t * 4) +
      0.42 * airborne -
      0.082 * compression
    upper.rotation.x = mix(upper.rotation.x, -0.82 + 0.17 * brace + 0.039 * Math.sin(t * 27) * strain, grip)
    upper.rotation.x = mix(upper.rotation.x, -0.97, grab)
    upper.rotation.y =
      grip * 0.41 +
      (activeBlue ? 0.74 * watching : 0.26 + 0.28 * prank.look) * followLook +
      0.21 * grabSide * grab +
      0.29 * cut +
      0.19 * edging
    upper.rotation.z =
      mix(-turn * 0.392, -0.27 * grabSide, grab) +
      0.48 * stumble -
      0.53 * sign * dipping +
      0.39 * cut +
      0.35 * sign * duck -
      0.38 * carve
    upper.rotation.x += 0.17 * watching - stumble * 0.2 - 0.26 * duck
    // Let the eyes and the leading shoulder arrive before the tail whip.
    if (check) {
      reach.setFromEuler(aim.set(-0.23 + 0.093 * chuckle, -sign * 0.85, sign * (0.105 + chuckle * 0.054)))
      upper.quaternion.slerp(reach, check)
    }
    if (shield) {
      reach.setFromEuler(aim.set(-0.19, -sign * 0.47, sign * 0.42))
      upper.quaternion.slerp(reach, shield)
    }
    if (glance) {
      // Rise just enough to turn a shoulder towards the other skier. The
      // knees keep steering underneath, even in the middle of a carve.
      const pitch = -0.13 - 0.18 * glide - 0.1 * old + 0.16 * salute + 0.05 * flick
      reach.setFromEuler(
        aim.set(pitch, (0.38 - 0.12 * salute) * toward, -0.17 * signal.side * salute - 0.18 * turn)
      )
      upper.quaternion.slerp(reach, glance)
    }
    if (mourning) {
      mourningScarf.mesh.position.set(0, 0.633, 0.062)
      mourningScarf.mesh.rotation.x = -upper.rotation.x
      mourningScarf.wave(t, speed, turn)
      coat.billow(t, speed, turn)
      root.updateMatrixWorld(true)
      sledRoot?.updateMatrixWorld(true)
    }
    head.rotation.set(
      -upper.rotation.x * 0.63 - 0.081 - 0.49 * duck + 0.19 * stance * tuck,
      followLook * 1.08 - turn * (1 - watching) * 0.34 + sign * 0.61 * duck,
      0.09 * turn - 0.28 * sign * duck
    )
    head.position.y = 0.911 + 0.063 * kid
    if (check || shield) {
      const weight = Math.max(check, shield)
      const pitch = shield ? -0.25 : 0.18 + 0.134 * laugh + 0.048 * chuckle
      const yaw = shield ? sign * (blue ? 0.85 : 1.19) : -sign * (2.22 + 0.23 * startled + 0.18 * laugh)
      local.copy(upper.quaternion).invert()
      reach.setFromEuler(aim.set(pitch, yaw, sign * (0.24 * shield - 0.19 * startled)))
      head.quaternion.slerp(reach.premultiply(local), weight)
    }
    if (glance) {
      local.copy(upper.quaternion).invert()
      reach.setFromEuler(aim.set(0.1 + 0.12 * flick, toward, -0.14 * signal.side))
      head.quaternion.slerp(reach.premultiply(local), glance)
    }
    if (Math.abs(tap) > 0.02) {
      upper.rotation.x += 0.21 * Math.abs(tap)
      head.rotation.x += 0.37 * Math.abs(tap)
      head.rotation.y = -0.69 * tap
    }
    if (buried) {
      head.rotation.z += 0.32 * buried * Math.sin(ageOfSnow * 22)
      head.rotation.x -= 0.38 * buried
      upper.rotation.x -= 0.1 * buried
    }
    if (pennant) {
      upper.rotation.y -= 0.38 * pennant
      head.rotation.y = mix(head.rotation.y, -Math.sign(pennant) * 1.34, Math.abs(pennant))
    }
    if (recall) {
      const amount = Math.abs(recall)
      upper.rotation.y -= recall * 0.53
      upper.rotation.x = mix(upper.rotation.x, -0.36, amount)
      head.rotation.y = mix(head.rotation.y, -Math.sign(recall) * 1.21, amount)
    }
    if (field) {
      if (field.reaching) {
        const tell = Math.abs(field.reaching)
        upper.rotation.x = mix(upper.rotation.x, field.lending ? -0.32 : -0.62, tell)
        upper.rotation.y = mix(
          upper.rotation.y,
          -Math.sign(field.reaching) * (field.lending ? 0.72 : 0.23),
          tell
        )
        head.rotation.set(0.06, -field.reaching * (field.lending ? 1.32 : 0.36), 0)
      }
      if (Math.abs(point) > 0.01) {
        upper.rotation.y -= 0.31 * point
        head.rotation.y = mix(head.rotation.y, -1.05 * Math.sign(point), Math.abs(point))
      }
      // The bindings follow the bank. Keep the shoulders balanced over
      // the boots, particularly when reaching into the snowball chute.
      upper.rotation.z -= root.rotation.z * 0.52
      upper.rotation.x += 0.72 * topple - 0.32 * pushBall - 0.34 * root.rotation.x * (1 - airborne)
    }
    let smileBack = 0
    if (!activeBlue && run.remember) {
      const lookUp = run.canopyLook
      const fork =
        run.index === 1 && run.memories.sameFork24
          ? smooth(rider.s, 338, 352) * (1 - smooth(rider.s, 388, 413))
          : 0
      smileBack = Math.max(lookUp, fork, run.oldWave)
      if (smileBack) {
        const side = lookUp ? 1 : rider.x >= run.blue.x ? 1 : -1
        head.rotation.x += lookUp * 0.68
        head.rotation.y = mix(head.rotation.y, side * 1.31, smileBack)
        upper.rotation.y += side * 0.35 * smileBack
      }
      if (run.copiedLip !== 0 && run.copiedLip === rider.launchS) {
        upper.rotation.z += 0.32 * airborne + 0.26 * landing * Math.sin(landing * 8)
        skis.rotation.z -= 0.23 * airborne
      }
    }
    const grin = Math.max(smileBack, glance * (0.66 + 0.34 * flick))
    eyes.scale.y = 1 - 0.76 * laugh + 0.22 * startled - 0.46 * grin
    eyes.position.y = 0.025 * (eyes.scale.y - 1)
    smile.visible = laugh + startled + grin > 0
    smile.scale.set(
      1 + 0.13 * laugh - 0.57 * startled + 0.22 * grin,
      laugh + 0.75 * startled + 0.18 * chuckle + grin,
      1
    )
    const frost = Math.max(
      buried,
      hit && feature && (!field || prank.flinch > 0) && prank.surface !== 'water'
        ? smooth(prank.since, 0.41, 0.55) * (1 - smooth(prank.since, 0.96, 1.46))
        : 0
    )
    hatSnow.visible = shoulderSnow.visible = mittenSnow.visible = frost > 0
    if (frost) {
      hatSnow.position.set(sign * 0.063, 0.245, 0.21)
      hatSnow.rotation.set(-0.42, 0.38 * sign, 0)
      shoulderSnow.position.set(sign * 0.145, 0.574, 0.211)
      shoulderSnow.rotation.set(-0.42, 0.56 * sign, 0.09 * sign)
      mittenSnow.position.set(0, -0.423, -0.43)
      for (const clumps of [hatSnow, shoulderSnow, mittenSnow]) clumps.scale.setScalar(frost)
    }
    for (const { s, arm, thigh, knee, shin, stick, glint, sleeve, forearm, glove, joint, poleRig } of legs) {
      const breadth = mourning ? 0.8 : 1
      thigh.scale.x = thigh.scale.z = shin.scale.x = shin.scale.z = breadth
      knee.scale.setScalar(breadth)
      poleRig.base.visible = mourning && !plow
      const step = (1 - glide) * 0.018 * Math.cos(2 * t + s)
      a.set(pelvis.position.x + s * 0.16, h, pelvis.position.z)
      b.set(s * (0.22 + 0.248 * brake - 0.15 * plow), 0.276, 0.024 + s * 0.142 * brake)
      if (grab || sweep || topple) b.applyQuaternion(skis.quaternion).add(skis.position)
      const bend = Math.sqrt(Math.max(0.012, 0.425 ** 2 - a.distanceToSquared(b) * 0.25))
      knee.position.set(s * 0.207 + 0.117 * turn + 0.085 * edging, (h + 0.276) * 0.5, step - bend + 0.025)
      if (grab) {
        const d = line.subVectors(a, b).normalize()
        axis.set(0.22 * s, 0, -1)
        axis.addScaledVector(d, -d.dot(axis)).setLength(bend)
        folded.lerpVectors(a, b, 0.5).add(axis)
        knee.position.lerp(folded, grab)
      }
      bone(thigh, a, knee.position)
      bone(shin, knee.position, b)
      const swing = kid * (0.19 - 0.07 * tuck) * (1 - airborne)
      const push =
        s *
        Math.cos(t * (master ? 4.8 : 6 + 2.6 * kid)) *
        (0.52 * glide * (1 - smooth(speed, 9, 20)) + swing + 0.62 * effort * (1 - airborne)) *
        (1 - 0.8 * balance)
      arm.rotation.set(
        0.073 - 0.664 * glide + (young ? 0.68 : 0.552) * tuck + turn * s * 0.35 + push,
        s * 0.144,
        s * (0.163 + 0.199 * glide - 0.345 * tuck) - turn * 0.138
      )
      // Bring the hands forward under the chin in a tuck. Open the outside
      // elbow on edge and spread both hands briefly to balance a landing.
      arm.rotation.x += stance * (1.06 + 0.46 * tuck - 0.12 * compression) - 0.23 * edging * s
      arm.rotation.z += s * 0.49 * balance - 0.14 * edging
      arm.visible = !mourning
      sleeve.visible = forearm.visible = glove.visible = joint.visible = mourning && !plow
      // Carry the preceding landing push into a wider reach on the second crest.
      const wave = linked * (1 - grab)
      arm.rotation.z += s * (1.01 * airborne + 0.09 * kid + wave * (s === grabSide ? 0.94 : 0.27))
      arm.rotation.x +=
        (1 - glide) * (field?.rest ? 0.035 * Math.sin(t * 1.7 + s) : 0.18 * Math.sin(t * 16 + s)) +
        airborne * 0.48 -
        wave * 0.52
      // Recover the balance with one pole planted, the opposite arm out.
      if (stumble) {
        arm.rotation.z += (s > 0 ? 1.27 : -0.37) * stumble
        arm.rotation.x += s * 0.82 * stumble
      }
      // A broad pole on the outside balances the edge. The skier on the
      // receiving end brings the near glove up across his cheek.
      arm.rotation.z += s * (0.72 * Math.abs(cut) + 0.49 * carve)
      if (s === sign && !feature) {
        arm.rotation.x += 1.22 * duck
        arm.rotation.z -= s * 0.36 * duck
      }
      if (grab && s === grabSide) {
        const edge = skis.localToWorld(a.set(s * 0.284, 0.078, -0.625))
        const direction = upper.worldToLocal(edge).sub(arm.position)
        arm.quaternion.slerp(reach.setFromUnitVectors(mitten, direction.normalize()), grab)
      } else if (grab) {
        arm.rotation.z += s * grab * (0.94 + 0.24 * kid)
        arm.rotation.x -= grab * 0.83
      }
      if (mourning) {
        // Resolve both hands in skier-local space against the moving brass handle.
        const shoulder = root.worldToLocal(upper.localToWorld(a.set(s * 0.327, 0.5, 0)))
        sleeve.scale.x = sleeve.scale.z = 0.765
        forearm.scale.x = forearm.scale.z = 0.8
        joint.scale.setScalar(0.81)
        glove.scale.setScalar(0.87)
        const cycle = t * (5.1 + 0.28 * strain) + s * 0.16
        const stroke = Math.cos(cycle)
        const hand = glove.position.set(
          s * (0.512 + 0.055 * Math.sin(cycle) - 0.145 * loose + 0.32 * brake) - 0.059 * turn,
          h + 0.064 + 0.154 * stroke - 0.133 * loose,
          -0.313 - 0.28 * stroke - 0.23 * loose + 0.19 * brake
        )
        if (sledRoot && grip > 0) {
          const point = root.worldToLocal(sledRoot.localToWorld(b.set(0.153 * s, 0.632, 1.372)))
          hand.lerp(point, grip)
        }
        poleRig.swing(hand, cycle, loose, brake)
        const elbow = joint.position.lerpVectors(shoulder, hand, 0.5)
        elbow.x += s * (0.068 + 0.022 * Math.sin(t * 29) * strain)
        elbow.y += 0.036 * grip + 0.048 * stroke * (1 - grip)
        elbow.z += (0.184 + 0.093 * stroke) * (1 - grip) + 0.055 * grip
        bone(sleeve, shoulder, elbow)
        bone(forearm, elbow, hand)
      }
      stick.scale.z = young ? 1.12 : 1
      stick.visible = true
      stick.rotation.set(
        -arm.rotation.x - upper.rotation.x - 0.31 + 1.5 * (1 - glide),
        s * (0.142 + grab * 0.36),
        -arm.rotation.z
      )
      if (stance) {
        const height = Math.max(0.08, h * (0.36 + 0.44 * tuck - 0.18 * pressure) - s * 0.11 * edging)
        const spread = 0.37 - 0.16 * tuck + 0.32 * balance
        posePole(arm, stick, s, stance, height, spread, 1)
      }
      // Bring the near hand to the temple with the elbow flared out.
      // Rotate the pole independently so its tip trails outside the face.
      if (s === sign && frost && mittenSnow.parent !== arm) arm.add(mittenSnow)
      const gesture = Math.max(shield, startled, plant)
      if (gesture) {
        const block = shield > 0 && s === sign
        if (block) folded.set(s * 0.1, 0.47, -0.105)
        else if (shield) folded.set(0.46 * s, -0.21, -0.04)
        else if (startled) folded.set(0.52 * s, 0.047, -0.163)
        else folded.set(s * 0.135, -0.26 - 0.22 * stroke, -0.44 + 0.63 * stroke)
        folded.normalize()
        const glove = axis.set(0.021 * s, -0.386, -0.349).normalize()
        reach.setFromUnitVectors(glove, folded)
        if (block) reach.premultiply(local.setFromAxisAngle(folded, -0.93 * s))
        arm.quaternion.slerp(reach, gesture)
        const tipHeight = block
          ? 0.92
          : shield
            ? 0.12
            : startled
              ? 0.45
              : 0.03 + 0.2 * smooth(stroke, 0.64, 1)
        posePole(arm, stick, s, gesture, tipHeight, block ? 0.98 : 0.34, plant ? 0.28 + 0.89 * stroke : 0.72)
      }
      if (wavePole > 0 && s === (run.oldWave ? 1 : -Math.sign(look))) {
        // Place the near hand and pole independently in the skier's frame.
        // A swinging forearm must not send the basket through his goggles.
        local.copy(upper.quaternion).invert()
        const glove = axis.set(0.021 * s, -0.386, -0.349).normalize()
        const high = folded
          .set(0.44 * s, 0.29, -0.13)
          .normalize()
          .applyQuaternion(local)
        arm.quaternion.slerp(reach.setFromUnitVectors(glove, high), wavePole)
        local.multiplyQuaternions(upper.quaternion, arm.quaternion).invert()
        const outward = axis
          .set(0.69 * s, 0.37, 0.74)
          .normalize()
          .applyQuaternion(local)
        stick.quaternion.slerp(reach.setFromUnitVectors(shaft, outward), wavePole)
      }
      glint.visible = s === -signal.side && salute > 0.68
      if (glint.visible) glint.scale.setScalar(smooth(salute, 0.68, 1) * (1 + 0.19 * flick))
      if (glance) {
        // The outside glove rises first, then a flick of the wrist lifts the
        // basket above the cap. The other pole trails low between them.
        const outside = s === -signal.side
        const lift = outside ? salute : 0
        const snap = outside ? flick : 0
        local.copy(upper.quaternion).invert()
        folded.set(s * (0.16 + 0.31 * lift), -0.33 + 0.69 * lift + 0.13 * snap, -0.38 + 0.7 * lift)
        folded.applyQuaternion(local).normalize()
        const glove = axis.set(0.021 * s, -0.386, -0.349).normalize()
        arm.quaternion.slerp(reach.setFromUnitVectors(glove, folded), glance)
        const height = mix(0.2 + 0.15 * glide, h + 1.46 + 0.24 * snap, lift)
        posePole(arm, stick, s, glance, height, 0.12 + 0.64 * lift, 0.92 - 0.59 * lift)
      }
      if (guard > 0.01 && s === (protectSide || signal.side)) {
        local.copy(upper.quaternion).invert()
        const hand = axis.set(0.021 * s, -0.386, -0.349).normalize()
        const brim = folded
          .set(-0.095 * s, 0.49, -0.133)
          .normalize()
          .applyQuaternion(local)
        arm.quaternion.slerp(reach.setFromUnitVectors(hand, brim), guard)
        posePole(arm, stick, s, guard, h + 1.54, 0.93, 0.6)
      }
      if (run.last && recall * s > 0) {
        const amount = Math.abs(recall)
        const hand = axis.copy(stick.position).normalize()
        const give = folded.set(s * 0.34, -0.04, 0.44).applyQuaternion(local.copy(upper.quaternion).invert())
        arm.quaternion.slerp(reach.setFromUnitVectors(hand, give.normalize()), amount)
        posePole(arm, stick, s, amount, h + 0.32, 0.79, 0.88)
      }
      if (pennant * s > 0) {
        const salute = Math.abs(pennant)
        arm.rotation.z += s * 1.33 * salute
        posePole(arm, stick, s, salute, h + 1.72, 0.62, 0.13)
      }
      if (tap * s > 0.02) {
        local.copy(upper.quaternion).invert()
        const hand = axis.set(0.021 * s, -0.386, -0.349).normalize()
        const lift = folded
          .set(s * 0.42, 0.48, -0.23)
          .normalize()
          .applyQuaternion(local)
        arm.quaternion.slerp(reach.setFromUnitVectors(hand, lift), Math.abs(tap))
        posePole(arm, stick, s, Math.abs(tap), h + 2.1, 0.67, -0.12)
      }
      if (field && point * s > 0.01) {
        const amount = Math.abs(point)
        const hand = axis.copy(stick.position).normalize()
        const target = folded
          .set(0.48 * s, mix(0.31, 0.04, glide), -0.25)
          .applyQuaternion(local.copy(upper.quaternion).invert())
        arm.quaternion.slerp(reach.setFromUnitVectors(hand, target.normalize()), amount)
        const tip = h + mix(1.7, 0.53 + 0.14 * Math.sin(t * 6), glide)
        posePole(arm, stick, s, amount, tip, mix(0.51, 0.97, glide), mix(-0.91, -0.72, glide))
      }
      if (field && field.reaching * s > 0) {
        const amount = Math.abs(field.reaching)
        const hand = axis.copy(stick.position).normalize()
        const target = folded
          .set(s * 0.31, -0.08, field.lending ? 0.46 : -0.46)
          .applyQuaternion(local.copy(upper.quaternion).invert())
        arm.quaternion.slerp(reach.setFromUnitVectors(hand, target.normalize()), amount)
        posePole(arm, stick, s, amount, h + 0.1, 0.16, 1)
      }
      arm.rotation.z += s * 0.79 * topple
      arm.rotation.x += 0.8 * pushBall
    }
    for (const { mesh, wave } of streamers) {
      mesh.visible = !mourning
      mesh.position.set(age === 74 ? -0.09 : 0, 0.634 - 0.11 * watching, 0.065)
      mesh.rotation.x = -upper.rotation.x
      wave(t, speed, turn)
    }
  }
  function sit(t: number, glance: number) {
    // Seat level is y = 0, with the cable in the vertical plane of the
    // hanger. Link hip, knee and boot in the same local frame as the skis.
    const leg = 0.064 * Math.sin(t * 1.9 + (blue ? 0 : 0.83))
    pelvis.position.set(0, 0.14, 0)
    upper.rotation.set(-0.04 + 0.019 * Math.sin(t * 1.7), glance * 0.12, 0)
    head.rotation.set(-0.075 + 0.039 * Math.sin(t * 2.1), glance * 0.85, -glance * 0.13)
    smile.visible = true
    smile.scale.set(1, 0.54 + Math.abs(glance) * 0.41, 1)
    eyes.scale.y = 1 - Math.abs(glance) * 0.36
    skis.rotation.set(-0.14 + leg, 0, 0)
    skis.position.set(0, -0.63, -0.51 - leg)
    for (const { s, arm, thigh, knee, shin, stick } of legs) {
      knee.position.set(0.193 * s, 0.11, -0.414)
      bone(thigh, a.set(s * 0.15, 0.14, 0), knee.position)
      b.set(s * 0.22, 0.284, 0.026).applyQuaternion(skis.quaternion).add(skis.position)
      bone(shin, knee.position, b)
      arm.rotation.set(0.23, 0, -0.13 * s)
      stick.visible = false
    }
    for (const { mesh, wave } of streamers) {
      mesh.rotation.x = 0.05
      wave(t, 9, 0)
    }
  }
  return { root, pose, sit, skis, head, pole: (side: number) => legs[side > 0 ? 0 : 1].stick }
}
const slateMetal = 0x586579

export function sled(mat: T.Material) {
  const r = random(436),
    b = new Paint()
  for (const s of [-1, 1]) {
    b.curved(
      [
        [s * 0.466, 0.052, 1.45],
        [s * 0.466, 0.05, -0.88],
        [s * 0.466, 0.178, -1.38],
        [s * 0.466, 0.425, -1.5]
      ],
      0.041,
      0x3f4149
    )
    for (let i = 0; i < 3; i++) b.pole([s * 0.466, 0.06, i - 1], [s * 0.466, 0.263, i - 1], 0.043, black)
  }
  b.box([0, 0.258, 0], [1.317, 0.103, 2.739], leather)
  b.box([0, 0.615, 0], [1.04, 0.628, 2.39], 0x945f43)
  b.box([0, 0.322, 0], [1.113, 0.075, 2.49], 0x6e432b)
  b.box([0, 0.911, 0], [1.152, 0.091, 2.506], 0xb17848)
  b.box([0, 1.026, 0], [0.985, 0.164, 2.265], 0xb07b48)
  b.box([0, 1.139, 0], [0.979, 0.069, 2.261], snowCap)
  b.curved(
    [
      [-0.32, 0.714, 1.21],
      [-0.277, 0.65, 1.37],
      [-0.16, 0.623, 1.37],
      [0.16, 0.623, 1.37],
      [0.277, 0.65, 1.37],
      [0.32, 0.714, 1.21]
    ],
    0.046,
    brass
  )
  for (let j = 0; j < 5; j++) {
    b.box([0, 0.399 + 0.115 * j, 1.198], [0.961, 0.014, 0.013], 0x71482e)
  }
  b.box([0, 0.93, 1.246], [1.16, 0.024, 0.021], brass)
  b.box([0, 0.341, 1.251], [1.145, 0.028, 0.024], brass)
  for (const sign of [-1, 1]) {
    for (let k = -1; k <= 1; k++) {
      b.box([0.53 * sign, 0.615, k * 0.891], [0.062, 0.57, 0.066], 0x673f2c)
      b.box([0.546 * sign, 0.795, k * 0.891], [0.045, 0.075, 0.095], brass)
    }
    b.box([0.316 * sign, 0.69, 1.212], [0.115, 0.188, 0.029], brass)
    b.box([0.498 * sign, 0.61, 1.206], [0.039, 0.56, 0.03], 0x593c2b)
    for (const y of [0.413, 0.815]) b.oval([0.498 * sign, y, 1.231], [0.027, 0.027, 0.022], brass)
  }
  for (let k = 0; k < 11; k++) {
    const x = (r() - 0.5) * 0.8,
      y = 1.31 + r() * 0.164,
      z = (r() - 0.54) * 1.43
    b.oval([x, y - 0.125, z], [0.112, 0.107, 0.262], k % 2 ? 0x3b5a44 : 0x54724b, [0.24, z, 0], 7)
    for (let j = 0; j < 8; j++) {
      const angle = (j * tau) / 8
      b.oval(
        [x + 0.077 * Math.cos(angle), y + 0.017 * Math.sin(3 * angle), z + 0.082 * Math.sin(angle)],
        [0.082, 0.051, 0.036],
        0xfff9e9,
        [0.22, -angle, 0.14],
        7
      )
    }
    b.oval([x, y + 0.021, z], [0.055, 0.049, 0.062], 0xe7be64, undefined, 8)
  }
  const base = b.draw(mat),
    hat = makeHat(false, false).draw(mat)
  hat.position.set(0.122, 1.141, 0.774)
  hat.rotation.z = -0.22
  hat.scale.setScalar(1.2)
  const ribbon = silkRibbon(mat, 1)
  ribbon.root.position.set(0.399, 1.12, 0.445)
  base.add(hat, ribbon.root)
  return { base, fly: ribbon.fly }
}
const snowCap = 0xeceff2

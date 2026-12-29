import * as T from 'three'
import { mix, random } from './course'
import { Paint, noise, tau, type XYZ } from './paint'
import { cloudSea, iceFalls } from './iceFalls'
import {
  baseHeight,
  cableHeight,
  cableStations,
  finishLine,
  groundY,
  iceCave,
  starlightCliffs,
  trackCenter
} from './starlightCourse'
import type { MeadowPlay } from './meadowPlay'

const snow = 0xf3f9ff,
  slate = 0x34415a,
  steel = 0x596777
const red = 0xd73f27,
  gold = 0xffcc65
const [summit, falls, cable, , plaza] = starlightCliffs

function ridge(scene: T.Scene, mat: T.Material) {
  const p = new Paint()
  const rand = random(1015)
  for (const side of [-1, 1]) {
    // Irregular ribs of dark rock with a common snow line. Joining the
    // faces keeps the ridge continuous instead of planting isolated cones.
    for (let band = 0; band < 2; band++) {
      const points = 32
      const rock = new T.PlaneGeometry(1, 1, points - 1, 5)
      const pos = rock.getAttribute('position')
      for (let i = 0; i < points; i++) {
        const s = 18 + i * 5.4 + band * 3
        const x = trackCenter(s) + side * (28 + band * 26 + 4 * Math.sin(i * 0.67) + rand() * 5)
        const y = baseHeight(s) - 7 + band * 6 + Math.sin(i * 0.86 + side) * 4 + rand() * 5
        const cut = 2 + rand() * 4
        const ix = side > 0 ? i : points - i - 1
        pos.setXYZ(ix, x - side * 4, y - 47, -s)
        pos.setXYZ(points + ix, x - side * 1.3, y - cut - 3 - rand() * 10, -s)
        pos.setXYZ(points * 2 + ix, x, y - cut, -s)
        pos.setXYZ(points * 3 + ix, x + side * (2 + rand() * 2), y, -s)
        pos.setXYZ(points * 4 + ix, x + side * (8 + rand() * 2), y + 1.3 + rand() * 2, -s)
        pos.setXYZ(points * 5 + ix, x + side * 20, y - 26, -s)
      }
      const color = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
      for (let i = 0; i < pos.count; i++) {
        const h = Math.floor(i / points)
        const grey = 0.52 + rand() * 0.21
        if (h > 2) color.setXYZ(i, 0.89, 0.96, 1)
        else color.setXYZ(i, grey * 0.72, grey, grey + 0.13)
      }
      rock.setAttribute('color', color)
      rock.computeVertexNormals()
      p.add(rock, 0xffffff)
    }
    for (let i = 0; i < 9; i++) {
      const s = 11 + i * 9.5,
        x = trackCenter(s) + 15.5 * side,
        y = groundY(s, x)
      p.pole([x, y - 0.32, -s], [x, y + 1.76, -s], 0.075, slate)
      p.pole([x, y + 1.1, -s], [x, y + 1.78, -s], 0.099, side < 0 ? red : 0x2f809a)
    }
  }
  const tooth = p.draw(mat)
  const clouds = cloudSea(true)
  clouds.position.set(trackCenter(125), baseHeight(summit.s) - 13.9, -121)
  clouds.scale.set(1.2, 1.2, 0.59)
  scene.add(clouds, tooth)
  return (s: number, t: number) => {
    clouds.visible = tooth.visible = s < 254
    clouds.material.uniforms.time.value = t
  }
}

// The two cabin hangers follow the same sagging cables that are drawn.
// Each cabin hangs below its cable, leaving the skis a completely clear arc.
function cableway(scene: T.Scene, mat: T.Material) {
  const frame = new Paint(),
    carriage = new Paint()
  const mid = trackCenter(cable.s + 26)
  const point = (x: number, s: number): XYZ => [mid + x, cableHeight(mid + x), -s]
  for (const s of cableStations) {
    for (const side of [-1, 1]) {
      const [x, y, z] = point(46 * side, s)
      const foot = groundY(s, x)
      frame.pole([x, foot - 2, z], [x, y + 0.62, z], 0.54, steel, 0.28)
      frame.box([x, y + 0.29, z], [1.24, 0.38, 3.8], slate)
      frame.box([x, y + 0.55, z], [1.39, 0.24, 3.95], snow)
      frame.oval([x, y + 0.89, z], [0.19, 0.25, 0.19], gold)
    }
    for (let x = -46; x < 46; x += 2) frame.pole(point(x, s), point(x + 2, s), 0.052, slate)
  }
  scene.add(frame.draw(mat))
  carriage.pole([0, 0, 0], [0, -1.2, 0], 0.117, steel)
  carriage.box([0, -0.06, 0], [0.94, 0.19, 0.28], slate)
  carriage.box([0, -1.31, 0], [4.15, 0.24, 2.92], red)
  carriage.box([0, -1.12, 0], [4.04, 0.19, 2.85], snow)
  carriage.box([0, -2.21, 0], [3.85, 1.68, 2.69], 0x22405b)
  carriage.box([0, -2.98, 0], [4.01, 0.61, 2.81], 0xffeee1)
  carriage.box([0, -3.41, 0], [3.96, 0.73, 2.81], red)
  carriage.box([0, -3.83, 0], [3.68, 0.17, 2.35], slate)
  for (const side of [-1, 1]) {
    for (const x of [-1.9, -0.68, 0.68, 1.9]) {
      carriage.box([x, -2.06, 1.365 * side], [0.103, 1.4, 0.112], snow)
      if (x < 1.89) carriage.box([x + 0.56, -1.83, 1.35 * side], [0.98, 0.57, 0.053], 0x5f9bb6)
    }
    carriage.box([1.94 * side, -2.08, 0], [0.13, 1.37, 0.098], snow)
    carriage.oval([0, -3.37, 1.407 * side], [0.23, 0.23, 0.053], snow)
  }
  const bodies = cableStations.map(() => carriage.draw(mat))
  scene.add(...bodies)
  return (s: number, t: number, low: boolean) => {
    const local = s - cable.s
    const sweep = Math.sin(local * 0.024 - 0.61)
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i]
      body.visible = local > -186 && local < 105
      if (!body.visible) continue
      const x = (i === 0 ? 1 : -1) * (sweep * 22 + 4)
      body.position.set(...point(x, cableStations[i]))
      body.rotation.z = low ? 0 : 0.061 * Math.sin(2.5 * t + i)
      body.rotation.x = low ? 0 : 0.026 * Math.cos(1.8 * t)
    }
  }
}

function blueGrotto(scene: T.Scene, mat: T.Material) {
  const { start, end, clearance } = iceCave
  const walls = new T.PlaneGeometry(1, 1, 36, 28)
  const p = walls.getAttribute('position')
  const rng = random(622)
  const frost = new Paint()
  for (let row = 0; row <= 28; row++) {
    const s = start + row * 2
    for (let i = 0; i <= 36; i++) {
      const a = (Math.PI * i) / 36
      const side = Math.cos(a),
        h = Math.sin(a)
      const r = i === 0 || i === 36 ? 0 : rng()
      const x = trackCenter(s) + side * (20.5 + 1.4 * r)
      const y = baseHeight(s) + mix(-0.65, clearance + 2.9 + 1.1 * r, Math.min(1, 1.66 * h))
      p.setXYZ(row * 37 + i, x, y, -s)
      if (i % 3 === 0 && i > 0 && i < 36 && r > 0.44) {
        const length = Math.min(2.75, 1.06 + rng() * 2.6)
        frost.pole(
          [x, y + 0.4, -s],
          [x + 0.25 * side, y - length, -s],
          0.25 + rng() * 0.62,
          i % 2 ? 0xb2f9ff : 0x94d9ff,
          0.018,
          6
        )
      }
    }
  }
  walls.computeVertexNormals()
  const glacial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { t: { value: 0 } },
    vertexShader: `varying vec2 q;varying vec3 v,n;
      void main(){q=uv;v=position;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}`,
    fragmentShader: `varying vec2 q;varying vec3 v,n;uniform float t;
      ${noise}
      void main(){
        vec2 st=q*vec2(14.,8.);
        float vein=brush(st*1.8)+.3*brush(st*5.);
        float glass=pow(abs(dot(normalize(n),normalize(cameraPosition-v))),.43);
        float silk=.5+.5*sin(13.*q.x+3.2*vein+q.y*4.+t*.4);
        float rim=exp(-min(q.y,1.-q.y)*68.);
        vec3 blue=mix(vec3(.055,.21,.48),vec3(.19,.65,.93),glass*.8+.18*vein);
        vec3 ribbon=mix(vec3(.9,.31,.74),vec3(.21,1.,.85),silk);
        vec3 c=mix(blue,ribbon,.48*smoothstep(.25,.94,vein)+.25*silk);
        c+=vec3(.45,.66,.84)*(rim+.64*pow(1.-abs(sin(vein*8.)),10.));
        gl_FragColor=vec4(haze(c,v),.64+.24*glass);
      }`
  })
  const sheet = new T.Mesh(walls, glacial),
    tips = frost.draw(mat)
  scene.add(sheet, tips)
  return (s: number, t: number) => {
    sheet.visible = tips.visible = s > start - 185 && s < end + 48
    glacial.uniforms.t.value = t
  }
}

function festivalGate(scene: T.Scene, mat: T.Material) {
  const start = plaza.s + plaza.span - 5,
    p = new Paint()
  const at = plaza.s + 32
  const y = baseHeight(at),
    cx = trackCenter(at)
  for (const side of [-1, 1]) {
    const x = cx + side * 18
    p.pole([x, y - 1, -at], [x, y + 8.2, -at], 0.47, slate)
    p.pole([x, y + 2, -at], [x, y + 7.2, -at], 0.53, red)
    p.oval([x, y + 8.45, -at], [0.67, 0.67, 0.67], gold)
  }
  const crest: XYZ[] = [
    [-18, 8],
    [-11, 10],
    [0, 11.1],
    [11, 10],
    [18, 8]
  ].map(([off, h]) => [cx + off, y + h, -at])
  p.curved(crest, 0.27, gold, 8, 28)
  for (let j = 0; j < 25; j++) {
    const u = j / 24,
      dx = 36 * (u - 0.5)
    p.box([cx + dx, y + 10.32 - 0.0091 * dx * dx, -at], [1.26, 1.14, 0.13], j % 2 ? snow : red, [
      0,
      0,
      -dx * 0.017
    ])
  }
  const carpet = new T.PlaneGeometry(1, 1, 10, finishLine - start)
  const pos = carpet.getAttribute('position')
  for (let i = 0; i <= finishLine - start; i++) {
    const s = finishLine - i
    for (let j = 0; j <= 10; j++) {
      const x = trackCenter(s) + (j - 5) * 2.2
      pos.setXYZ(i * 11 + j, x, groundY(s, x) + 0.06, -s)
    }
    for (const side of [-1, 1]) {
      const x = trackCenter(s) + side * 10.55
      const nx = trackCenter(s + 1) + side * 10.55
      p.pole([x, groundY(s, x) + 0.078, -s], [nx, groundY(s + 1, nx) + 0.078, -s - 1], 0.067, gold, 0.067, 5)
    }
  }
  carpet.computeVertexNormals()
  const fabric = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  for (let k = 0; k < pos.count; k++) {
    const thread = 0.78 + 0.135 * Math.cos(k * 0.21) ** 2
    fabric.setXYZ(k, thread, thread * 0.92, thread)
  }
  carpet.setAttribute('color', fabric)
  p.add(carpet, 0xc33957)
  const gate = p.draw(mat)
  scene.add(gate)
  const lamp = new Paint()
  lamp.pole([0, 0, 0], [0, 0.96, 0], 0.34, 0xffb04f, 0.44, 8)
  lamp.pole([0, 0.97, 0], [0, 1.11, 0], 0.44, 0xff6b33, 0.23, 8)
  lamp.oval([0, 0.24, 0], [0.26, 0.31, 0.26], 0xffeb89)
  const count = 56
  const lanterns = new T.InstancedMesh(lamp.geometry(), mat, count)
  lanterns.frustumCulled = false
  const matrix = new T.Matrix4()
  const rng = random(1922)
  const marks = Array.from({ length: count }, (_, i) => {
    const s = 1944 + rng() * 146
    return [
      trackCenter(s) + (i % 2 ? 1 : -1) * (19 + rng() * 34),
      baseHeight(s) + 4 + rng() * 32,
      -s,
      0.75 + rng() * 1.36,
      rng() * tau
    ]
  })
  scene.add(lanterns)
  return (s: number, t: number) => {
    lanterns.visible = gate.visible = s > 1748
    if (!gate.visible) return
    marks.forEach(([x, y, z, size, phase], j) => {
      matrix
        .makeScale(size, size, size)
        .setPosition(x + 1.6 * Math.sin(t * 0.24 + phase), y + 2 * Math.sin(t * 0.46 + phase), z)
      lanterns.setMatrixAt(j, matrix)
    })
    lanterns.instanceMatrix.needsUpdate = true
  }
}

export function cliffViews(scene: T.Scene, mat: T.Material) {
  const peak = ridge(scene, mat)
  const cascade = iceFalls(scene, falls.drop, 5)
  const gondola = cableway(scene, mat)
  const grotto = blueGrotto(scene, mat)
  const festival = festivalGate(scene, mat)
  return (m: MeadowPlay, low: boolean) => {
    const s = m.progressS,
      t = low ? 0 : m.run.time
    peak(s, t)
    cascade(t, falls.s - s, trackCenter(falls.s), baseHeight(falls.s), -falls.s)
    gondola(s, t, low)
    grotto(s, t)
    festival(s, t)
  }
}

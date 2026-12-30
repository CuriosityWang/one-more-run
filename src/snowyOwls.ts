import * as T from 'three'
import { clamp, mix, smooth } from './course.ts'
import { Paint, noise, type XYZ } from './paint.ts'
import {
  baseHeight,
  skyHeight,
  skyOffset,
  skyways,
  slingTarget,
  towerS,
  trackCenter
} from './starlightCourse.ts'
import type { MeadowPlay } from './meadowPlay.ts'

const white = 0xfaf8ed
const ash = 0x677184
export const owlPass = 108

// A curved vane with a raised shaft, a round tip and broken grey bars.
// Adjacent vanes overlap all the way to the wrist, even on the upstroke.
function feather(p: Paint, a: XYZ, b: XYZ, width: number, bars: number) {
  const g = new T.PlaneGeometry(1, 1, 4, 12)
  const pos = g.getAttribute('position')
  const shades = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  const dx = b[0] - a[0],
    dz = b[2] - a[2]
  const k = width / Math.hypot(dx, dz)
  for (let j = 0; j <= 12; j++) {
    const t = 0.5 - 0.5 * Math.cos((j * Math.PI) / 12)
    const span = k * Math.sqrt(1 - 0.98 * (2 * t - 1) ** 6)
    const grain = Math.sin(17 * b[0] + 5 * b[2] + j * 0.67)
    for (let i = 0; i <= 4; i++) {
      const v = i * 0.5 - 1
      const u = t - 0.046 * v ** 2 * Math.sin(t * Math.PI)
      const ridge = 1 - Math.abs(v)
      const idx = j * 5 + i
      pos.setXYZ(
        idx,
        a[0] + dx * u + dz * span * v,
        mix(a[1], b[1], t) + 0.048 * Math.sin(t * Math.PI) + 0.016 * ridge,
        a[2] + dz * u - dx * span * v
      )
      const band =
        j === 9 || j === 7 || j === 5
          ? bars * (0.4 + 0.26 * grain + 0.4 * Math.abs(v) + 0.13 * Math.cos(28 * a[0] + v + j))
          : 0
      const light = 0.76 + 0.2 * ridge - band
      shades.setXYZ(idx, light, light + 0.03, light + 0.075 + band * 0.14)
    }
  }
  g.setAttribute('color', shades)
  g.computeVertexNormals()
  p.add(g, white)
}

function wing() {
  const p = new Paint()
  // Long separated primaries give way to a broad, scalloped trailing edge.
  const tips = [
    [1.87, -0.31],
    [2.09, -0.18],
    [2.22, 0.005],
    [2.18, 0.19],
    [2.06, 0.33],
    [1.96, 0.465],
    [1.82, 0.58],
    [1.65, 0.67],
    [1.48, 0.73],
    [1.31, 0.76]
  ]
  tips.forEach(([x, z], i) => {
    const u = i / (tips.length - 1)
    feather(
      p,
      [1.23 - 0.34 * u, 0.067, -0.38 + 0.31 * u],
      [x, -0.06 + 0.065 * u, z],
      0.093 + 0.063 * u,
      0.45 + 0.11 * (i % 2)
    )
  })
  for (let i = 0; i < 8; i++) {
    const x = 0.18 + 0.118 * i
    feather(p, [x, 0.075, -0.09], [1.18 * x + 0.043, 0.01, 0.59 + 0.185 * Math.sin(1.55 * x)], 0.107, 0.32)
  }
  // The convex front of the wing carries the smaller rows of coverts.
  p.oval([0.72, 0.098, -0.048], [0.655, 0.113, 0.31], white, [0, 0.168, 0], 16)
  p.oval([1.24, 0.088, -0.218], [0.47, 0.083, 0.231], white, [0, -0.025, 0])
  for (let i = 0; i < 12; i++) {
    const x = 0.24 + i * 0.102
    feather(
      p,
      [x, 0.175, -0.13 - 0.15 * x],
      [x * 1.225 + 0.03, 0.082, 0.48 - 0.18 * x ** 3],
      0.105,
      i % 3 === 0 ? 0.52 : 0.31
    )
  }
  return p.geometry()
}

function plumage() {
  const p = new Paint()
  for (let i = -4; i <= 4; i++) {
    const u = i / 4
    feather(p, [0.12 * u, -0.075, 0.28], [0.355 * u, -0.088 - 0.038 * u * u, 1.03 - 0.13 * u * u], 0.1, 0.54)
  }
  // Taper from the breast into the short fan tail.
  const profile = [
    [-0.58, 0.085],
    [-0.42, 0.276],
    [-0.225, 0.326],
    [0.012, 0.332],
    [0.31, 0.264],
    [0.58, 0.149],
    [0.72, 0.035]
  ]
  p.add(
    new T.LatheGeometry(
      profile.map(([z, r]) => new T.Vector2(r, z)),
      20
    )
      .rotateX(Math.PI / 2)
      .scale(1, 0.86, 1),
    white
  )
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const u = (j + 0.6) / 4
      feather(
        p,
        [sign * 0.18 * u, 0.259 - 0.03 * u, -0.2],
        [sign * 0.26 * u, 0.151 - 0.091 * u, 0.582 - 0.14 * u],
        0.089,
        0.45 - 0.05 * j
      )
    }
    p.oval([sign * 0.112, -0.135, 0.39], [0.096, 0.077, 0.233], 0xe5dfcf)
  }
  return p.geometry()
}

function face() {
  const p = new Paint()
  p.oval([0, 0, 0], [0.33, 0.296, 0.293], white, undefined, 20)
  for (const side of [-1, 1]) {
    p.oval([side * 0.126, -0.019, -0.197], [0.184, 0.218, 0.087], 0xd4d3c6)
    p.oval([side * 0.116, -0.024, -0.213], [0.167, 0.199, 0.086], white)
    p.oval([side * 0.114, 0.018, -0.284], [0.091, 0.081, 0.026], 0x51493e)
    p.oval([side * 0.114, 0.016, -0.301], [0.069, 0.067, 0.017], 0xf4ba31)
    p.oval([side * 0.11, 0.017, -0.316], [0.037, 0.046, 0.011], 0x161d2c)
    p.oval([side * 0.109 - 0.015, 0.037, -0.325], [0.013, 0.014, 0.007], white, undefined, 6)
    p.oval([side * 0.106, 0.093, -0.258], [0.137, 0.049, 0.058], white, [0, side * -0.16, side * 0.19])
    for (let j = 0; j < 4; j++) {
      const theta = 0.47 + 0.197 * j
      const y = 0.132 - 0.037 * j
      const r = Math.sqrt(1 - (y / 0.296) ** 2)
      p.oval(
        [side * 0.328 * r * Math.cos(theta), y, 0.291 * r * Math.sin(theta)],
        [0.044, 0.013, 0.011],
        ash,
        [0.1, side * (Math.PI / 2 - theta), 0.15 * side],
        7
      )
    }
  }
  p.pole([0, -0.036, -0.292], [0, -0.102, -0.361], 0.051, 0x40382f, 0.031)
  p.pole([0, -0.102, -0.361], [0, -0.167, -0.35], 0.034, 0x1e2332, 0.002)
  return p.geometry()
}

// Both wings use the same right-handed mesh. Bending at the wrist before
// rotating at the shoulder keeps all the feather roots attached.
function plumagePaint(flying = false) {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    uniforms: { stroke: { value: new T.Vector3() } },
    vertexShader: `
      varying vec3 n,tint,world,local;
      uniform vec3 stroke;
      mat2 rotate2(float a){float s=sin(a), c=cos(a);return mat2(c,s,-s,c);}
      void main(){
        vec3 p=position, norm=normal;
        ${
          flying
            ? `
        float wrist=smoothstep(.72,1.39,p.x);
        mat2 flex=rotate2(wrist*stroke.y);
        p.xy=flex*(p.xy-vec2(1.03,.08))+vec2(1.03,.08);
        norm.xy=flex*norm.xy;
        mat2 beat=rotate2(stroke.x);
        p.xy=beat*(p.xy-vec2(.195,.08))+vec2(.195,.08);
        norm.xy=beat*norm.xy;
        p.xz-=vec2(.19,-.12);
        p.xz*=mix(vec2(1.),vec2(.45,.54),stroke.z);
        mat2 fold=rotate2(stroke.z*1.4);
        p.xz=fold*p.xz+vec2(.19,-.12);
        norm.xz=fold*norm.xz;
        `
            : ''
        }
        n=normalize(mat3(modelMatrix)*norm);
        local=position;
        tint=color;
        world=(modelMatrix*vec4(p,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      varying vec3 n,tint,world,local;
      ${noise}
      void main(){
        vec3 v=normalize(cameraPosition-world), N=normalize(n);
        if(dot(N,v)<0.) N=-N;
        float edge=1.-abs(dot(N,v));
        float light=smoothstep(-.73,.84,dot(N,normalize(vec3(-.4,.92,-.38))));
        vec3 c=tint*mix(vec3(.57,.65,.82),vec3(1.01,.984,.97),light);
        c+=vec3(.035,.049,.067)*edge*edge;
        c+=vec3(1.,.68,.32)*.12*pow(edge,3.)*max(N.y,0.);
        c+=.064*(brush(local.xz*vec2(62.,33.)+local.y*20.)-.5);
        gl_FragColor=vec4(haze(c,world),.31);
      }`
  })
}

// The two flight paths share the course's distance clock. They start on
// the front eaves, bank across the skiers, then peel away on opposite sides.
const perch = towerS - 2
const roofX = trackCenter(towerS) - 21.8
const roofY = baseHeight(towerS) + 18.78
const deck = skyways[2]
function route(to: T.Vector3, m: MeadowPlay, side: number, clock: boolean, split: boolean, lead: number) {
  const progress = m.progressS + lead
  const d = progress - m.director.owlS
  const u = clamp(d / owlPass, 0, 1)
  const hop = d - (side < 0 ? 4 : 0)
  const leave = clock ? smooth(hop, 0, 33) : 1
  const bank = smooth(u, 0.57 + 0.035 * side, 0.99)
  const enter = clock ? 0 : 1 - smooth(u, 0, 0.36)
  const glide = Math.sin(Math.PI * u)
  const separation = split ? Math.min(10, Math.abs(m.chuan.s - m.xiao.s) * 0.5) : 0
  const gap = 8 + 1.17 * side - 5.17 * glide ** 2 - 15 * bank - 14 * enter - side * separation
  // Push out over the front roof slope before turning down the valley.
  const out = smooth(hop, 0, 6) * (1 - smooth(hop, 10, 23))
  const s = clock
    ? perch - 3.1 * out + Math.max(0, progress + gap - perch) * smooth(progress + gap - perch, 0, 12)
    : progress + gap
  // One bird rides the updraft over the high route, the other stays
  // down on the snow. Rise above the star rings before breaking away.
  if (split && side < 0) {
    let rise = 0
    for (const ring of deck.nodes) rise = Math.max(rise, 1 - smooth(Math.abs(s - ring), 4, 21))
    const pull = bank + enter
    const x = trackCenter(s) + skyOffset(2, s) + 3.3 - 10.4 * pull
    const y = Math.max(skyHeight(2, s) + 3.38 + rise * 4.49, Math.max(m.chuan.y, m.xiao.y) + 2.22)
    to.set(x, y + pull * 2, -s)
    return
  }
  const spread = 4.05 + 0.52 * Math.sin(6.2 * u + side) + 10.7 * (bank + enter)
  const x = trackCenter(s) + side * spread
  const floor = baseHeight(s)
  const ride = (m.chuan.y + m.xiao.y) * 0.5 + mix(-2.3, 2.15, smooth(u, 0.12, 0.37))
  let level = clock ? Math.max(ride, floor + 3.65) + bank * 13 : floor + 3.55 + 1.1 * (enter + bank)
  // Clear the lit posts before spreading the primaries beside the riders.
  for (const lamp of m.lamps) {
    if (Math.abs(s - lamp.s) > 17 || Math.abs(lamp.x - x) > 5) continue
    const near = (1 - smooth(Math.abs(s - lamp.s), 3, 17)) * (1 - smooth(Math.abs(lamp.x - x), 2.75, 5))
    level = Math.max(level, floor + 3 + near * (lamp.kind === 'aurora' ? 4.55 : 3.25))
  }
  const rise = clock ? 1.55 * out : 0
  to.set(
    mix(roofX + 1.12 * side, x, leave),
    mix(roofY, level + 0.34 * side + 0.32 * Math.sin(8 * u + side), clock ? smooth(hop, 4, 19) : 1) + rise,
    -s
  )
}

export function snowyOwls(scene: T.Scene) {
  const body = plumage(),
    head = face(),
    wingShape = wing()
  const down = plumagePaint()
  const birds = [-1, 1].map((side) => {
    const torso = new T.Mesh(body, down)
    const skull = new T.Mesh(head, down)
    const feathers = plumagePaint(true)
    const left = new T.Mesh(wingShape, feathers),
      right = new T.Mesh(wingShape, feathers)
    left.scale.x = -1
    torso.add(skull, left, right)
    scene.add(torso)
    return { side, torso, skull, stroke: feathers.uniforms.stroke.value as T.Vector3 }
  })
  const ahead = new T.Vector3()
  const gaze = new T.Euler(0, 0, 0, 'YXZ')
  const look = new T.Quaternion()
  return (m: MeadowPlay, low: boolean) => {
    const marker = m.director.owlS
    const perched = marker < 0 && m.progressS < towerS
    const clock = perched || Math.abs(marker - towerS) < 24
    const d = m.progressS - marker
    const visible = perched ? m.progressS > towerS - 230 : marker >= 0 && d >= 0 && d < owlPass
    const split = visible && !clock && slingTarget(marker) === 2
    const u = perched ? 0 : clamp(d / owlPass, 0, 1)
    for (const { side, torso, skull, stroke } of birds) {
      torso.visible = visible
      if (!torso.visible) continue
      const launch = perched ? 0 : clock ? smooth(d - (side < 0 ? 4 : 0), 0, 9) : 1
      const t = m.run.time
      const beat = t * (side < 0 ? 12.75 : 11.53) + side
      const force = low
        ? 0.07
        : (clock ? 0.76 * (1 - smooth(u, 0.1, 0.34)) : 0.17) +
          0.69 * smooth(u, 0.53, 0.71) * (1 - smooth(u, 0.78, 0.95))
      const swing = force * launch
      const wrist =
        -0.17 + 0.23 * Math.cos(u * 9 + side) + swing * (1.18 * Math.sin(beat - 0.97) - Math.sin(beat))
      if (perched) {
        torso.position.set(roofX + side * 1.12, roofY, -perch)
        ahead.set(1, 0, 0)
      } else {
        route(torso.position, m, side, clock, split, 0)
        route(ahead, m, side, clock, split, 0.5)
        ahead.sub(torso.position)
      }
      const glance =
        launch *
        smooth(u, 0.29 + 0.04 * side, 0.44 + 0.04 * side) *
        (1 - smooth(u, 0.58 + 0.04 * side, 0.72 + 0.04 * side))
      const arm = 0.116 + Math.sin(beat) * swing - 0.215 * glance
      stroke.set(arm, wrist, 1 - launch)
      const yaw = mix(-0.73, -Math.atan2(ahead.x, -ahead.z), launch)
      const pitch =
        mix(1.12, 0.06 - 0.36 * Math.sin(3.1 * u) + 0.42 * smooth(u, 0.59, 0.98), launch) + glance * 0.43
      const roll =
        launch *
        (1 - 0.48 * glance) *
        (low ? 0.08 : 0.37) *
        (side * Math.cos(u * 4.65) - 0.6 * Math.sin(u * 10) * Number(clock))
      torso.rotation.set(pitch, yaw, roll, 'YXZ')
      torso.position.y -= 0.083 * swing * Math.sin(beat - 0.44)
      // Keep the face nearly level as the shoulders bank underneath it.
      skull.position.set(-side * 0.12 * glance, 0.124 + 0.211 * glance, -0.433 + 0.139 * glance)
      gaze.set(-0.18 * glance, yaw + side * 2.64 * glance, roll * 0.18)
      skull.quaternion.copy(torso.quaternion).invert().multiply(look.setFromEuler(gaze))
    }
  }
}

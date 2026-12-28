import * as T from 'three'
import { Paint, noise, type XYZ } from './paint'
import { mix, random } from './course'
import {
  cabins,
  floorY,
  lake,
  pineLine,
  pipe,
  station,
  swings,
  springDistance,
  tower,
  rail,
  roof,
  chute,
  channelOffset,
  type Mark,
  type Spot
} from './snowPark'

const white = 0xfffafa,
  cream = 0xffedbc,
  amber = 0xffcb52,
  trim = 0x633c32
const yAt = (p: Spot) => floorY(p.x, p.z)

// A shared shadow sheet in world coordinates. Its alpha leaves the snow
// grain visible between the boughs, including on the lower mountain.
export function meadowFloor(scene: T.Scene, marks: Mark[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 3072
  const ctx = canvas.getContext('2d')!
  ctx.scale(4, 4)
  ctx.translate(128, 686)
  ctx.fillStyle = '#fff'
  for (const m of marks) {
    ctx.save()
    ctx.translate(m.x, m.z)
    ctx.rotate(0.57)
    ctx.scale(m.size, m.size)
    ctx.beginPath()
    if (m.snowman) ctx.ellipse(1, 0, 1.47, 0.62, 0, 0, 2 * Math.PI)
    else {
      for (const side of [-1, 1]) {
        ctx.moveTo(-0.05, 0)
        for (let j = 0; j <= 18; j++) ctx.lineTo(j / 13, side * (1 - j / 18) * (j % 2 ? 0.29 : 0.18))
      }
    }
    ctx.fill()
    ctx.restore()
  }
  for (const h of [...cabins, { ...tower, w: 6, d: 6, h: 16 }]) {
    ctx.save()
    ctx.translate(h.x, h.z)
    ctx.transform(1, 0, 0.77, 1, 0, 0)
    ctx.fillRect(-h.w * 0.46, -h.d * 0.47, h.w + h.h * 0.55, h.d + h.h * 0.63)
    ctx.restore()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.68)'
  ctx.fillRect(roof.x - roof.half + 5, -roof.eave + 7, roof.half * 2, roof.eave - roof.front)
  ctx.fillRect(rail.start + 6, -rail.s + 2, rail.count * rail.spacing, 5.3)
  for (let i = 0; i <= rail.count; i++) {
    const x = rail.start + rail.spacing * i
    ctx.beginPath()
    ctx.moveTo(x - 1.8, -rail.s)
    ctx.lineTo(x + 1.8, -rail.s)
    ctx.lineTo(x + 8.2, -rail.s + 7)
    ctx.lineTo(x + 4.6, -rail.s + 7)
    ctx.fill()
  }
  // Old paired cuts, paler than the two skiers' fresh tracks. Gaps at
  // the lip leave a visible take-off and landing on either wall.
  for (const offset of [-0.26, 0.26]) {
    ctx.lineWidth = 0.29
    ctx.strokeStyle = 'rgba(255,255,255,.37)'
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1
      const s = pipe.start + 24 + i * 34
      ctx.beginPath()
      ctx.moveTo(pipe.x + offset, -s + 12)
      ctx.bezierCurveTo(
        pipe.x + offset,
        -s + 5,
        pipe.x + 10 * side + offset,
        -s,
        pipe.x + pipe.wall * side + offset,
        -s - 4
      )
      ctx.moveTo(pipe.x + (pipe.wall - 2.4) * side + offset, -s - 12)
      ctx.quadraticCurveTo(pipe.x + offset, -s - 19, pipe.x + offset, -s - 22)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(1 + offset, -pipe.end + 20)
    ctx.bezierCurveTo(
      3 + offset,
      -pipe.end - 5,
      station.x + offset,
      station.z + 18,
      station.x + offset,
      station.z + 3
    )
    ctx.stroke()
  }
  const imprint = new T.CanvasTexture(canvas)
  const mat = new T.ShaderMaterial({
    uniforms: {
      imprint: { value: imprint },
      dawn: { value: 0 },
      lake: { value: new T.Vector4(lake.x, lake.z, lake.rx, lake.rz) },
      snowball: { value: new T.Vector3() }
    },
    vertexShader: `
    varying vec3 v, N;
    varying vec2 lane;
    attribute float stream;
    varying float frost;
    void main(){
      v=position;
      N=normal;
      lane=uv;
      frost=stream;
      gl_Position = projectionMatrix * viewMatrix * vec4(v,1.);
    }`,
    fragmentShader: `
    varying vec3 v,N;
    varying vec2 lane;
    uniform sampler2D imprint;
    uniform vec4 lake;
    uniform float dawn;
    varying float frost;
    uniform vec3 snowball;
    ${noise}
    void main(){
      vec2 p=v.xz;
      float shade=texture2D(imprint,vec2((128.+p.x)/256.,1.-(686.+p.y)/768.)).a;
      float grain=brush(p*vec2(23.,24.));
      float clouds=brush(p*.049+.14*brush(p*.32));
      float ripple=brush(p*vec2(.28,.93)+.21*clouds);
      float sun=dot(normalize(N),normalize(vec3(-.78,.61,-.42)));
      float skiing=1.-smoothstep(.1,.93,lane.x+.16*(clouds-.5));
      vec3 c=mix(vec3(1.,.989,.96),vec3(.54,.717,.952),clamp(.45*clouds+.20*ripple+.47-.55*sun,0.,1.));
      c=mix(c,vec3(.42,.612,.87),shade*.72);
      c+=.057*(grain-.46)+.028*(brush(p*2.6)-.52);
      float d=length((p-lake.xy)/lake.zw);
      if (d<1.1 || (dawn>.01 && frost<4.)){
        float edge=d+.018*(brush(p*1.4)-.5)+.042*(ripple-.5);
        float shore=dawn*(1.-smoothstep(2.57,3.65,frost+.22*(ripple-.5)));
        float ice=max(1.-smoothstep(.952,1.014,edge),shore);
        float streak=brush(p*vec2(1.7,11.)+.9*ripple);
        vec3 lakeColor=mix(vec3(.115,.44,.67),vec3(.55,.84,1.),.45*clouds+.18*streak+.22*ripple);
        float shine=pow(1.-max(.01,dot(normalize(cameraPosition-v),vec3(0.,1.,0.))),4.);
        lakeColor+=shine*vec3(.16,.1,.05)+.22*smoothstep(.80,.99,streak);
        lakeColor+=.14*smoothstep(.64,.95,edge);
        lakeColor-=.17*shade;
        lakeColor+=shore*vec3(.034,.102,.076);
        float crack=abs(sin(p.y*.26+p.x*.67+brush(.16*p)*7.+ripple*.34));
        lakeColor+=.15*(1.-smoothstep(.004,.028,crack))*step(.55,clouds);
        c=mix(c,lakeColor,ice);
      }
      if(abs(lane.y)<7.){
        float channel=abs(lane.y+.14*ripple);
        float rolled=1.-smoothstep(.7,1.68,channel);
        float bank=1.-smoothstep(.5,1.55,abs(channel-3.8));
        float grainLine=brush(vec2(14.*lane.y,.7*p.y));
        c=mix(c,vec3(.33,.61,.81)+.38*grainLine,.46*rolled);
        c+=.16*bank*(.35+.65*clouds);
      }
      if(snowball.z>0.){
        vec2 contact=(p-snowball.xy)/snowball.z;
        c*=1.-.48*(1.-smoothstep(.03,1.24,length(contact)));
        // Long sunset shadow swings out of the return curve first.
        vec2 dusk=vec2(contact.x-.57*contact.y,contact.y*.27);
        c*=1.-.34*(1.-smoothstep(.6,1.71,length(dusk+vec2(0.,.94))));
      }
      c+=smoothstep(.911,.99,grain)*vec3(.44,.4,.35)*(1.-shade);
      c+=.026*skiing;
      gl_FragColor=vec4(haze(c,v),1.);
    }`
  })
  // Far slopes need only a silhouette. Extra cross sections along the
  // playable corridors also give shadows and ski marks a continuous surface.
  const xs = [-320, -220, -160, -130, ...Array.from({ length: 225 }, (_, i) => i - 112), 130, 160, 220, 320]
  for (let offset = -120; offset < 760; offset += 80) {
    const g = new T.PlaneGeometry(1, 1, xs.length - 1, 80)
    const stream = new T.BufferAttribute(new Float32Array(g.attributes.position.count), 1)
    g.setAttribute('stream', stream)
    const pos = g.getAttribute('position'),
      uv = g.getAttribute('uv')
    for (let k = 0; k <= 80; k++) {
      const s = offset + k
      for (let j = 0; j < xs.length; j++) {
        const x = xs[j],
          i = k * xs.length + j
        const hill = 9 * Math.sin(x * 0.03 + s * 0.045) + 0.13 * Math.abs(x)
        const cradle =
          Math.abs(x - swings.x) <= swings.half && swings.at.some((at) => Math.abs(s - at) <= swings.half)
        pos.setXYZ(i, x, floorY(x, -s) + (Math.abs(x) > 120 ? hill : cradle ? -1.24 : 0), -s)
        const lane = s > chute.seed - 17 && s < chute.wall - 5 ? channelOffset(x, s) : 10
        uv.setXY(i, Math.min(1, Math.abs(x - pineLine(s)) / 7), lane)
        stream.setX(i, Math.min(6, springDistance(x, s)))
      }
    }
    // Row indices run downhill instead of towards +Z.
    const indices = g.getIndex()!
    for (let n = 0; n < indices.count; n += 3) {
      const j = indices.getX(n)
      indices.setX(n, indices.getX(n + 1))
      indices.setX(n + 1, j)
    }
    g.computeVertexNormals()
    scene.add(new T.Mesh(g, mat))
  }
  return { imprint, shadow: mat.uniforms.snowball.value, dawn: mat.uniforms.dawn }
}

function windowPane(p: Paint, x: number, y: number, z: number, w: number, h: number) {
  p.box([x, y, z], [w + 0.28, h + 0.28, 0.12], trim)
  p.box([x, y, z + 0.08], [w, h, 0.09], amber)
  p.box([x, y, z + 0.16], [0.075, h, 0.08], trim)
  p.box([x, y + 0.12, z + 0.16], [w, 0.08, 0.08], trim)
  p.box([x, y - h * 0.5 - 0.15, z + 0.08], [w + 0.4, 0.17, 0.37], white)
}

export function lodge(w: number, d: number, h: number, color: number) {
  const p = new Paint()
  p.box([0, h / 2 - 0.45, 0], [w, h + 1, d], color)
  p.box([0, 0.32, 0], [w + 0.24, 1.6, d + 0.2], 0x766660)
  for (let y = 1; y <= h; y += 0.51) p.box([0, y, 0], [w + 0.09, 0.058, d + 0.09], 0x724432)
  for (const sign of [-1, 1]) {
    const x = sign * w * 0.49
    p.box([x, h * 0.5, d * 0.5], [0.32, h + 0.23, 0.32], trim)
    const rise = Math.atan(0.65) * -sign
    p.box([w * 0.25 * sign, h + w * 0.1575, 0], [w * 0.61 + 0.78, 0.36, d + 1.25], 0x4b3640, [0, 0, rise])
    p.box([w * 0.25 * sign, h + w * 0.1575 + 0.34, 0], [w * 0.61 + 0.94, 0.46, d + 1.45], white, [0, 0, rise])
    windowPane(p, sign * w * 0.29, h * 0.59, d / 2 + 0.08, w * 0.185, h * 0.28)
    for (const z of [-0.26, 0.26]) {
      p.box([x * 1.04, h * 0.56, z * d], [0.13, h * 0.3, d * 0.19], amber)
      p.box([x * 1.057, h * 0.56, z * d], [0.15, h * 0.34, 0.1], trim)
      p.box([x * 1.057, h * 0.56, z * d], [0.15, 0.1, d * 0.2], trim)
    }
  }
  for (let i = 0; i < 13; i++) p.box([0, h + i * w * 0.024, 0], [w * (1 - i / 13), w * 0.025, d], color)
  p.box([w * 0.25, h + w * 0.264, 0], [0.82, 2.5, 1.05], 0x774f47)
  p.box([w * 0.25, h + w * 0.264 + 1.27, 0], [1.05, 0.27, 1.26], white)
  windowPane(p, 0, h + w * 0.085, d * 0.5 + 0.11, 1, 0.71)
  p.box([0, 1.16, d * 0.5 + 0.14], [1.3, 2.68, 0.25], trim)
  p.box([0.31, 1.3, d * 0.5 + 0.32], [0.11, 0.14, 0.1], amber)
  p.box([0, 0.21, d * 0.5 + 0.43], [1.85, 0.49, 0.94], white)
  return p
}

function clock() {
  const p = new Paint()
  p.box([0, 4.6, 0], [5.8, 11, 5.8], 0x8b4540)
  p.box([0, 1.15, 0], [6.14, 3.2, 6.14], 0xa59884)
  for (let level of [3, 9.88, 13.16]) {
    p.box([0, level, 0], [6.5, 0.5, 6.5], trim)
    p.box([0, level + 0.33, 0], [6.8, 0.24, 6.8], white)
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      p.pole([x * 2.54, 9.9, z * 2.54], [x * 2.54, 13.5, z * 2.54], 0.32, trim)
      p.box([x * 2.77, 5, z * 2.77], [0.31, 10, 0.31], cream)
    }
  p.pole([0, 11, 0], [0, 12.8, 0], 1.05, 0xcd803a, 0.52, 12)
  p.oval([0, 10.87, 0], [0.34, 0.34, 0.34], amber)
  for (const side of [-1, 1]) {
    p.pole([0, 6.85, 2.9 * side], [0, 6.85, 3.1 * side], 2.11, trim, 2.11, 28)
    p.pole([0, 6.85, 3.1 * side], [0, 6.85, 3.17 * side], 1.85, cream, 1.85, 28)
    const z = side * 3.21
    for (let j = 0; j < 12; j++) {
      const u = (j * Math.PI) / 6
      p.box([1.56 * Math.sin(u), 6.85 + 1.56 * Math.cos(u), z], [0.13, 0.26, 0.09], 0x452727, [0, 0, -u])
    }
    p.pole([0, 6.85, z], [1.16 * side, 7.53, z], 0.09, 0x393740)
    p.pole([0, 6.85, z], [-0.74 * side, 7.55, z], 0.105, 0x393740)
    p.oval([0, 6.85, z], [0.18, 0.18, 0.17], 0xbd4125)
    windowPane(p, side * 1.4, 4.18, 2.99, 0.61, 0.99)
  }
  for (const h of [13.5, 13.82]) {
    p.add(
      new T.ConeGeometry(5.25, 7.4, 4).rotateY(Math.PI / 4).translate(0, h + 3.7, 0),
      h === 13.5 ? 0x483735 : white
    )
  }
  p.pole([0, 20.8, 0], [0, 24, 0], 0.1, trim)
  p.oval([0, 21.6, 0], [0.46, 0.46, 0.46], amber)
  p.box([1.55, 23.31, 0], [3.2, 1.12, 0.083], 0xe74732, [0, 0, -0.11])
  return p
}

function flags(p: Paint, a: XYZ, b: XYZ, offset = 0) {
  const pt = (u: number): XYZ => [
    mix(a[0], b[0], u),
    mix(a[1], b[1], u) - 3.7 * u * (1 - u),
    mix(a[2], b[2], u)
  ]
  const colors = [0xe54635, 0xffc255, 0x397ea5, 0xfff2d3]
  const total = Math.ceil(Math.hypot(a[0] - b[0], a[2] - b[2]) / 1.55)
  for (const post of [a, b]) {
    p.pole([post[0], post[1] - 7, post[2]], post, 0.113, 0x76574a)
    p.oval(post, [0.25, 0.2, 0.25], white)
  }
  for (let i = 0; i < total; i++) {
    const l = pt(i / total),
      r = pt((i + 1) / total),
      center = pt((i + 0.45) / total)
    p.pole(l, r, 0.032, trim)
    p.pole([center[0], center[1] - 0.97, center[2] + 0.16], center, 0.008, colors[(i + offset) % 4], 0.46, 3)
  }
}

export function landmarks(scene: T.Scene, mat: T.Material) {
  for (const h of cabins) {
    const house = lodge(h.w, h.d, h.h, h.color).draw(mat)
    house.position.set(h.x, yAt(h), h.z)
    scene.add(house)
  }
  const bell = clock().draw(mat)
  bell.position.set(tower.x, yAt(tower), tower.z)
  scene.add(bell)
  const bunting = new Paint()
  for (const [x1, x2, s] of [
    [-17, 13, 42],
    [-26, 4, 107],
    [10, 30, 111],
    // Keep the support beside the chalet, clear of the camera on the
    // right-hand approach from the clock to the snowball chute.
    [-14, 27, 237]
  ]) {
    flags(bunting, [x1, floorY(x1, -s) + 6.5, -s], [x2, floorY(x2, -s) + 6.5, -s], s)
  }
  scene.add(bunting.draw(mat))
  const scrub = new Paint()
  const rng = random(163)
  for (let i = 0; i < 38; i++) {
    const u = rng() * Math.PI * 2
    const x = lake.x + (lake.rx + 0.6) * Math.sin(u),
      z = lake.z + lake.rz * Math.cos(u)
    if (x > -7 || Math.abs(z + 140) < 18) continue
    const y = floorY(x, z)
    for (let j = 0; j < 6; j++) {
      const n = x + 1.7 * rng(),
        w = z + 0.44 * rng()
      scrub.pole([n, y - 0.15, w], [n + 0.24, y + 0.33 + 0.46 * rng(), w], 0.026, 0xaa6745, 0.018, 4)
    }
  }
  scene.add(scrub.draw(mat))
}

export function lowSpruce(scene: T.Scene, mat: T.Material, marks: import('./snowPark').Bough[]) {
  const twig = new Paint(),
    snow = new Paint()
  const bark = 0x513735
  twig.curved(
    [
      [0, 0.22, 0],
      [1, 0.17, 0.06],
      [2.15, -0.17, 0.12],
      [2.82, -0.42, 0.22],
      [2.58, -0.85, 1.48]
    ],
    0.089,
    bark
  )
  const rng = random(91)
  for (let i = 0; i < 12; i++) {
    const x = 0.45 + i * 0.21
    const y = 0.17 - 0.075 * x * x
    for (const side of [-1, 1]) {
      const w = 0.6 + 0.42 * rng()
      twig.pole([x, y, 0.03], [x + 0.19, y - 0.33, side * w], 0.057, bark, 0.013, 5)
      for (let j = 0; j < 5; j++) {
        const z = side * w * (0.15 + j * 0.18)
        twig.oval(
          [x + 0.03 * j, y - 0.04 * j - 0.08, z],
          [0.28, 0.061, 0.21],
          j % 2 ? 0x1b4a45 : 0x376159,
          [0.28 * side, 0, -0.34],
          6
        )
      }
    }
    snow.oval(
      [x, y + 0.065, 0.08],
      [0.49, 0.19 + rng() * 0.17, 0.8 + rng() * 0.34],
      0xf8fafc,
      [0, 0, -0.19],
      8
    )
  }
  for (let j = 0; j < 9; j++)
    snow.oval(
      [2.12 + rng(), -0.18 + rng() * 0.34, -0.8 + rng() * 2.05],
      [0.38, 0.39, 0.42],
      white,
      [0, 0, 0],
      8
    )
  const leaf = twig.draw(mat),
    pile = snow.draw(mat)
  const spruce = marks.map((m) => {
    const pair = new T.Group(),
      cap = pile.clone()
    const b = m.tree
    pair.add(leaf.clone(), cap)
    pair.position.set(b.x, floorY(m.x, m.z) + 3.07, b.z)
    pair.scale.x = Math.sign(m.x - b.x)
    scene.add(pair)
    return { pair, cap, m }
  })
  return (x: number, z: number, t: number, heading: number) => {
    const sx = Math.sin(heading),
      cz = Math.cos(heading)
    for (const { pair, cap, m } of spruce) {
      const age = t - m.tree.hit
      const dx = m.x - x,
        dz = m.z - z
      const between = dx * sx - dz * cz < -1.22 && Math.abs(dx * cz + dz * sx) < 4.5
      pair.visible = dx * dx + dz * dz < 95 ** 2 && !between
      if (!pair.visible) continue
      cap.visible = !m.tree.bare
      pair.rotation.z =
        pair.scale.x * (0.11 * Math.sin(age * 32) * Math.exp(-3.45 * age) + (cap.visible ? 0 : 0.086))
    }
  }
}

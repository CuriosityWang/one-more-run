import * as T from 'three'
import { clamp, mix, random, smooth } from './course'
import { Paint, tau, type XYZ } from './paint'
import type { FieldSkier } from './fieldSkier'
import type { Pelt } from './snowball'
import type { MeadowPlay } from './meadowPlay'
import {
  finishLine,
  starlightCliffs,
  summitVisibility,
  trainSteam,
  ringOffset,
  ringRadius,
  auroraRings,
  railPose,
  baseHeight,
  lake,
  groundY,
  starGates,
  trackCenter,
  skyways,
  skyOffset,
  skyHeight,
  bendEnd,
  trainCrossing,
  type LampKind
} from './starlightCourse'

const wood = 0x6b3e2e,
  cream = 0xfff3d4,
  blueCol = 0x2682d6,
  orangeCol = 0xed6226,
  gold = 0xffca4b,
  dimCap = 0x4c6078

export function snowballs(scene: T.Scene, mat: T.Material) {
  const pelt = new Paint().oval([0, 0, 0], [0.28, 0.28, 0.28], 0xf6feff)
  const mesh = new T.InstancedMesh(pelt.geometry(), mat, 16)
  mesh.frustumCulled = false
  scene.add(mesh)
  const matrix = new T.Matrix4()
  return (pelts: Pelt[]) => {
    let count = 0
    for (const p of pelts) {
      if (!p.hit) mesh.setMatrixAt(count++, matrix.makeTranslation(p.x, p.y, p.z))
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
  }
}

// Continuous twin ski tracks carved behind each skier.
export function skiTrail(scene: T.Scene, color: number) {
  const N = 160
  const pos = new T.BufferAttribute(new Float32Array(N * 2 * 3), 3)
  const alpha = new T.BufferAttribute(new Float32Array(N * 2), 1)
  const idx: number[] = []
  for (let i = 0; i < N - 1; i++) {
    const a = i * 2
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', pos)
  g.setAttribute('fade', alpha)
  g.setIndex(idx)
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { col: { value: new T.Color(color) } },
      vertexShader: `attribute float fade; varying float f; varying float edge; void main(){ edge=mod(float(gl_VertexID),2.); f=fade; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 col; varying float f; varying float edge;
      void main(){
        float d=abs(abs(edge-.5)-.27);
        float track=1.-smoothstep(.015,.113,d);
        vec3 light=mix(vec3(.32,.4,.52),col,f*.74);
        gl_FragColor=vec4(light,f*(.046+.52*track));
      }`
    })
  )
  mesh.frustumCulled = false
  scene.add(mesh)

  const ring: { x: number; y: number; z: number; h: number; gap: boolean }[] = []
  return {
    shift(y: number, z: number) {
      for (const pt of ring) {
        pt.y += y
        pt.z += z
      }
      for (let j = 0; j < ring.length * 2; j++) {
        pos.setY(j, pos.getY(j) + y)
        pos.setZ(j, pos.getZ(j) + z)
      }
      pos.needsUpdate = true
    },
    reset() {
      ring.length = 0
      g.setDrawRange(0, 0)
    },
    push(skier: FieldSkier) {
      const last = ring.at(-1)
      if (last && Math.hypot(skier.x - last.x, skier.z - last.z) < 0.75) return
      ring.push({
        x: skier.x,
        y: skier.y + 0.06,
        z: skier.z,
        h: skier.heading,
        gap: skier.airborne || skier.state !== 'ski'
      })
      if (ring.length > N) ring.shift()
      for (let i = 0; i < ring.length; i++) {
        const pt = ring[i]
        const w = 0.42
        const rx = Math.cos(pt.h) * w,
          rz = Math.sin(pt.h) * w
        pos.setXYZ(i * 2, pt.x - rx, pt.y, pt.z - rz)
        pos.setXYZ(i * 2 + 1, pt.x + rx, pt.y, pt.z + rz)
        const f = pt.gap ? 0 : (i / Math.max(1, ring.length - 1)) ** 1.4
        alpha.setX(i * 2, f)
        alpha.setX(i * 2 + 1, f)
      }
      pos.needsUpdate = alpha.needsUpdate = true
      g.setDrawRange(0, Math.max(0, (ring.length - 1) * 6))
    }
  }
}

// The centerpiece mechanic: a glowing blue-gold-orange ribbon stretched between P1 and P2!
export function buildPartnerRibbon(scene: T.Scene) {
  const segs = 24
  const g = new T.PlaneGeometry(1, 1, segs, 1)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms: {
      time: { value: 0 },
      strength: { value: 1 },
      charge: { value: 0 },
      beckon: { value: 0 },
      cutoff: { value: 0 }
    },
    vertexShader: `varying vec2 uv0; void main(){ uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 uv0; uniform float time, strength, charge, beckon, cutoff;
      void main(){
        float across = 1. - abs(uv0.y * 2. - 1.);
        float core = pow(across, 1.8);
        vec3 cBlue=vec3(.015,.46,.99);
        vec3 cGold = vec3(1., .86, .42);
        vec3 cOrange = vec3(1.,.37,.024);
        vec3 base = uv0.x < .5 ? mix(cBlue, cGold, uv0.x * 2.) : mix(cGold, cOrange, (uv0.x - .5) * 2.);
        base=mix(base,vec3(1.,.62,.035),charge);
        base=mix(base,vec3(1.,.67,.09),.82*beckon);
        base+=vec3(.32,.25,.075)*beckon*across;
        float pulse = .72 + .28 * sin(uv0.x * 16. - time * 7.5);
        float ends = smoothstep(0., .08, uv0.x) * (1. - smoothstep(.92, 1., uv0.x));
        float alpha=pow(core,.58)*ends*strength;
        if(alpha<cutoff)discard;
        gl_FragColor = vec4(mix(base,vec3(1.,.95,.71),.44*pow(core,4.)+.08*pulse),alpha);
      }`
  })
  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  scene.add(mesh)
  const pos = g.getAttribute('position')

  return (
    model: Pick<MeadowPlay, 'chuan' | 'xiao' | 'run' | 'ribbonStrength' | 'charge'>,
    tension: number,
    slungAt: number,
    beckon = 0,
    aboveClouds = false
  ) => {
    const str = model.ribbonStrength
    mesh.visible = str > 0.02
    if (!mesh.visible) return
    const t = model.run.time
    mat.uniforms.time.value = t
    mat.uniforms.strength.value = str
    // The valley is drawn using scene depth. Keep the ribbon's bright
    // core in front of it even when there is open sky between the skiers.
    mat.depthWrite = aboveClouds
    mat.uniforms.cutoff.value = aboveClouds ? 0.28 : 0
    mat.uniforms.beckon.value = beckon
    const a = model.chuan,
      b = model.xiao
    const rescue = a.state === 'rescue' || b.state === 'rescue'
    const release = 1 - smooth(t - slungAt, 0, 0.34)
    const load = Math.max(tension, model.charge, +rescue, release)
    mat.uniforms.charge.value = load
    const halfThick = 0.106 + 0.081 * str + 0.082 * load + 0.105 * beckon
    for (let i = 0; i <= segs; i++) {
      const u = i / segs
      const sag = (1 - load + 0.93 * release) * 4 * u * (1 - u) * (0.35 + 0.18 * Math.sin(t * 5 + u * 6))
      const x = mix(a.x, b.x, u)
      const z = mix(a.z, b.z, u)
      const y =
        mix(a.y + 1.08, b.y + 1.08, u) - sag * 0.51 + (rescue ? 2.4 : load * 0.29) * Math.sin(u * Math.PI)
      pos.setXYZ(i, x, y + halfThick, z)
      pos.setXYZ(segs + 1 + i, x, y - halfThick, z)
    }
    pos.needsUpdate = true
  }
}

// The emissive centre fades to honey along the rim. The six copper bars
// meet the matching corners of the glass instead of crossing its faces.
function post(p: Paint, y: number, size: number, lit: boolean) {
  const metal = 0x56382a
  const lower = y - 0.41 * size,
    upper = y + 0.41 * size
  p.pole([0, -0.16, 0], [0, lower, 0], 0.153 * size, metal, 0.102 * size, 8)
  p.pole([0, -0.1, 0], [0, 0.45 * size, 0], 0.32 * size, metal, 0.205 * size, 8)
  p.pole([0, lower - 0.2 * size, 0], [0, lower, 0], 0.11 * size, metal, 0.408 * size, 8)
  const g = new T.CylinderGeometry(0.49 * size, 0.335 * size, 0.82 * size, 6, 6)
  const pos = g.getAttribute('position')
  const dye = new T.BufferAttribute(new Float32Array(pos.count * 3), 3)
  for (let i = 0; i < pos.count; i++) {
    const core = 1 - smooth(Math.abs(pos.getY(i) / size + 0.063), 0, 0.48)
    if (lit) dye.setXYZ(i, 1, 0.65 + 0.27 * core, 0.09 + 0.32 * core)
    else dye.setXYZ(i, 0.28 + 0.22 * core, 0.35 + 0.23 * core, 0.455 + 0.24 * core)
  }
  g.setAttribute('color', dye)
  p.add(g.translate(0, y, 0), 0xffffff)
  for (let i = 0; i < 6; i++) {
    const x = size * Math.sin((tau * i) / 6),
      z = size * Math.cos((tau * i) / 6)
    p.pole([0.34 * x, lower, 0.34 * z], [0.5 * x, upper, 0.5 * z], 0.037 * size, metal, 0.037 * size, 5)
  }
  p.pole([0, upper, 0], [0, upper + 0.32 * size, 0], 0.63 * size, metal, 0.14 * size, 6)
  p.pole([0, upper + 0.063 * size, 0], [0, upper + 0.39 * size, 0], 0.59 * size, cream, 0.087 * size, 6)
  p.oval([0, upper + 0.397 * size, 0], [0.088 * size, 0.133 * size, 0.088 * size], gold, undefined, 7)
}
function lampFixture(kind: LampKind) {
  const height = kind === 'crystal' ? 2.1 : kind === 'aurora' ? 0.74 : kind === 'plaza' ? 4.62 : 3.11
  const make = (lit: boolean) => {
    const p = new Paint()
    if (kind === 'crystal') {
      p.pole([0, 0, 0], [0, 0.7, 0], 0.48, lit ? gold : 0x3b5878, 0.36, 8)
      p.add(
        new T.OctahedronGeometry(0.86, 0).scale(0.82, 2.25, 0.82).translate(0, height, 0),
        lit ? 0x9ef4ff : 0x5c84a8
      )
    } else if (kind === 'aurora') {
      // The ribbon passes across the piste. Keep its markers below the skiers' hands.
      p.pole([0, -0.2, 0], [0, 0.48, 0], 0.23, wood, 0.15, 7)
      p.pole([0, 0.34, 0], [0, 0.45, 0], 0.23, gold, 0.24, 7)
      p.add(new T.OctahedronGeometry(0.41, 0).translate(0, height, 0), lit ? 0x7bffd6 : dimCap)
    } else post(p, height, kind === 'plaza' ? 1 : 0.78, lit)
    return p.geometry()
  }
  return { height, dim: make(false), lit: make(true) }
}

// Reuse two geometry strips for the entire run. Each ring stays at
// its actual binding contact, following the downslope under the snow.
function landingRing(scene: T.Scene, side: number) {
  const segments = 72
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1, segments, 1),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: { life: { value: 0 }, side: { value: side } },
      vertexShader: `varying vec2 v; void main(){
        v=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `varying vec2 v; uniform float life,side;
      void main(){
        float line=sin(v.y*3.14159265);
        float arc=sin(v.x*12.566+side+life*1.7);
        vec3 c=mix(vec3(.05,.58,1.),vec3(1.,.64,.09),smoothstep(-.35,.35,arc));
        c=mix(c,vec3(.96,.99,1.),smoothstep(.61,.94,v.y));
        gl_FragColor=vec4(c,line*line*(1.-life)*.9);
      }`
    })
  )
  mesh.frustumCulled = false
  scene.add(mesh)
  const p = mesh.geometry.getAttribute('position')
  return (f: FieldSkier, t: number, reduced: boolean) => {
    const life = (t - f.stompAt) / 0.57
    mesh.visible = life < 1
    if (!mesh.visible) return
    mesh.material.uniforms.life.value = life
    const radius = 0.6 + (reduced ? 5.6 : 10.4) * (1 - (1 - life) ** 2)
    for (let i = 0; i <= segments; i++) {
      const phi = (tau * i) / segments
      for (let k = 0; k < 2; k++) {
        const size = radius + k * (0.6 + 1.4 * life)
        const x = f.stompX + size * Math.cos(phi)
        const s = f.stompS + size * Math.sin(phi)
        p.setXYZ(i + k * (segments + 1), x, groundY(s, x) + 0.086 + 0.12 * (1 - k), -s)
      }
    }
    p.needsUpdate = true
  }
}

export function buildInteractiveVisuals(
  scene: T.Scene,
  mat: T.Material,
  model: MeadowPlay,
  overheadLamps: XYZ[]
) {
  const rand = random(8812)

  // Each type shares its two meshes' geometry along the entire route.
  const village = lampFixture('village')
  const shapes = {
    village,
    banner: village,
    crystal: lampFixture('crystal'),
    aurora: lampFixture('aurora'),
    plaza: lampFixture('plaza')
  }
  const lampVisuals = model.lamps.map((l) => {
    const shape = shapes[l.kind]
    const root = new T.Group()
    const dim = new T.Mesh(shape.dim, mat),
      lit = new T.Mesh(shape.lit, mat)
    root.add(dim, lit)
    // Above the village the approach is steep. A waist-high marker clears
    // the chase camera and still lights at the same place on the trail.
    const scale = l.s < starlightCliffs[0].s ? 0.34 : 1
    root.scale.setScalar(scale)
    root.position.set(l.x, l.y, l.z)
    scene.add(root)
    return { root, dim, lit, height: shape.height * scale, l }
  })

  // 2. 4 Partner Star Gates + Golden Boost Corridors.
  const gateVisuals = starGates.map((g) => {
    const cx = trackCenter(g.s) + g.offset
    const yL = groundY(g.s, cx - g.half),
      yR = groundY(g.s, cx + g.half)
    const yTop = Math.max(yL, yR) + (g.s > lake.end ? 16.8 : 6.5)
    const p = new Paint()
    const col = g.side > 0 ? blueCol : orangeCol
    p.pole([cx - g.half, yL - 0.3, -g.s], [cx - g.half, yTop, -g.s], 0.2, wood, 0.14)
    p.pole([cx + g.half, yR - 0.3, -g.s], [cx + g.half, yTop, -g.s], 0.2, wood, 0.14)
    p.curved(
      [
        [cx - g.half, yTop, -g.s],
        [cx, yTop + 1.8, -g.s],
        [cx + g.half, yTop, -g.s]
      ],
      0.18,
      col
    )
    for (let i = 0; i < 5; i++) {
      const u = (i + 0.5) / 5
      const fx = mix(cx - g.half, cx + g.half, u)
      const fy = yTop + 1.8 * 4 * u * (1 - u) - 0.65
      p.box([fx, fy, -g.s], [0.9, 0.9, 0.08], i % 2 ? col : cream)
    }
    const arch = p.draw(mat)
    scene.add(arch)

    // Golden boost markers on partner's side (appear when gate is triggered!).
    const bp = new Paint()
    const sideSign = g.boostSide > 0 ? -1 : 1
    for (let s = g.boostStart; s <= g.boostEnd; s += 11) {
      const bx = trackCenter(s) + sideSign * 9.2
      const by = groundY(s, bx)
      for (const j of [-1, 1]) {
        const here = bx + j * 2.9,
          after = trackCenter(s + 10.9) + sideSign * 9.2 + j * 2.9
        bp.pole(
          [here, groundY(s, here) + 0.11, -s],
          [after, groundY(s + 10.9, after) + 0.11, -s - 10.9],
          0.048,
          0xfdd277
        )
      }
      bp.oval([bx - 3.2, by + 1.6, -s], [0.22, 0.22, 0.22], 0xffe478, [0, 0, 0], 6)
      bp.oval([bx + 3.2, by + 1.6, -s], [0.22, 0.22, 0.22], 0xffe478, [0, 0, 0], 6)
    }
    const boostMesh = bp.draw(mat)
    boostMesh.visible = false
    scene.add(boostMesh)
    return { g, cx, yTop, boostMesh }
  })

  // Two routes through the aurora. Coloured hoops sit on the lower
  // snow surface, below the existing upper skyway and its own stars.
  const hoops = auroraRings.flatMap((s, index) =>
    [1, -1].map((side) => {
      const x = trackCenter(s) - side * ringOffset
      const y = groundY(s, x) + 2.28
      const p = new Paint()
      const color = side > 0 ? blueCol : orangeCol
      p.add(new T.TorusGeometry(ringRadius, 0.14, 5, 40), color)
      for (let i = 0; i < 9; i++) {
        const angle = (i * Math.PI) / 8
        p.oval(
          [ringRadius * Math.cos(angle), ringRadius * Math.sin(angle), 0],
          [0.11, 0.16, 0.11],
          cream,
          undefined,
          6
        )
      }
      const hoop = p.draw(mat)
      hoop.position.set(x, y, -s)
      scene.add(hoop)
      return { hoop, x, y, s, index, side }
    })
  )

  // 3. Thrown snowballs (instanced spheres).
  const drawPelts = snowballs(scene, mat)
  const dummy = new T.Object3D()

  // One pool of camera-facing streaks. Width is in world space with
  // a small screen-space minimum for the more distant fireworks.
  const rays = new T.InstancedBufferGeometry()
  rays.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
  rays.setIndex([0, 1, 2, 2, 1, 3])
  const head = new T.InstancedBufferAttribute(new Float32Array(420 * 3), 3)
  const velocity = new T.InstancedBufferAttribute(new Float32Array(420 * 3), 3)
  const tint = new T.InstancedBufferAttribute(new Float32Array(420 * 4), 4)
  rays.setAttribute('head', head)
  rays.setAttribute('velocity', velocity)
  rays.setAttribute('tint', tint)
  const streaks = new T.Mesh(
    rays,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: { px: { value: 720 } },
      vertexShader: `
    attribute vec3 head,velocity; attribute vec4 tint; varying vec4 glow; varying vec2 uv0;
    uniform float px;
    void main(){
      vec3 tail=mat3(viewMatrix)*velocity;
      vec3 eye=(viewMatrix*vec4(head,1.)).xyz;
      float fade=smoothstep(1.,4.,-eye.z);
      float w=max(.044,-eye.z*2.5/px);
      vec2 normal=vec2(tail.y,-tail.x)/max(.001,length(tail.xy));
      eye-=tail*(1.-position.x);
      eye.xy+=normal*(w*position.y*(.3+.7*position.x));
      gl_Position=projectionMatrix*vec4(eye,1.);
      uv0=position.xy;glow=vec4(tint.rgb,tint.a*fade);
    }`,
      fragmentShader: `
    varying vec2 uv0;varying vec4 glow;
    void main(){
      float edge=1.-smoothstep(.0,1.,abs(uv0.y));
      float core=pow(uv0.x,6.)*edge;
      gl_FragColor=vec4(mix(glow.rgb,vec3(1.,.98,.86),.8*core),glow.a*edge*uv0.x);
    }`
    })
  )
  streaks.frustumCulled = false
  scene.add(streaks)
  let rayCount = 0
  const ray = (
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    r: number,
    g: number,
    b: number,
    alpha: number
  ) => {
    head.setXYZ(rayCount, x, y, z)
    velocity.setXYZ(rayCount, dx, dy, dz)
    tint.setXYZW(rayCount++, r, g, b, alpha)
  }

  // 4. Unified Additive Glows + Sparkles + Fireworks + Snow Spray!
  const MAX_GLOW = 832
  const glowGeo = new T.BufferGeometry()
  const gPos = new T.BufferAttribute(new Float32Array(MAX_GLOW * 3), 3)
  const gCol = new T.BufferAttribute(new Float32Array(MAX_GLOW * 3), 3)
  const gSz = new T.BufferAttribute(new Float32Array(MAX_GLOW), 1)
  glowGeo.setAttribute('position', gPos)
  glowGeo.setAttribute('color', gCol)
  glowGeo.setAttribute('sz', gSz)
  const glowMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { px: { value: 600 } },
    vertexShader: `
      attribute vec3 color; attribute float sz; uniform float px;
      varying vec3 c; varying float fade;
      void main(){
        vec4 p = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * p;
        c = color;
        gl_PointSize = clamp(px * sz / max(.5, -p.z), 0., 170.);
        fade = smoothstep(.6, 2.5, -p.z) * (1. - smoothstep(145., 265., -p.z));
      }`,
    fragmentShader: `
      varying vec3 c; varying float fade;
      void main(){
        float d = length(gl_PointCoord - .5);
        float halo = (exp(-d * 11.) * .44 + exp(-d * 25.) * .53)*(1.-smoothstep(.27,.5,d));
        gl_FragColor = vec4(c, halo * fade);
      }`
  })
  const glowPts = new T.Points(glowGeo, glowMat)
  glowPts.frustumCulled = false
  scene.add(glowPts)
  const seeds = Array.from({ length: 140 }, () => [rand(), rand(), rand(), rand()])

  // Ski spray & snowball burst white particles.
  const MAX_DUST = 520
  const dustGeo = new T.BufferGeometry()
  const dPos = new T.BufferAttribute(new Float32Array(MAX_DUST * 3), 3)
  const dSz = new T.BufferAttribute(new Float32Array(MAX_DUST), 1)
  dustGeo.setAttribute('position', dPos)
  dustGeo.setAttribute('sz', dSz)
  const dustMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { px: { value: 600 } },
    vertexShader: `
      attribute float sz; uniform float px; varying float a;
      void main(){
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * eye;
        a = smoothstep(.5, 1.8, -eye.z);
        gl_PointSize = clamp(px * sz / max(.2, -eye.z), .5, 64.);
      }`,
    fragmentShader: `
      varying float a;
      void main(){
        float r = distance(gl_PointCoord, vec2(.5));
        gl_FragColor = vec4(mix(vec3(1.), vec3(.75, .86, 1.), r * 1.7), a * (1. - smoothstep(.12, .5, r)));
      }`
  })
  const dustPts = new T.Points(dustGeo, dustMat)
  dustPts.frustumCulled = false
  scene.add(dustPts)
  const dustSeeds = Array.from({ length: MAX_DUST }, () => [rand(), rand(), rand(), rand()])

  const updateRibbon = buildPartnerRibbon(scene)
  const rings = model.pair.map((f) => landingRing(scene, f.side))

  return (height: number, reduced: boolean) => {
    const t = model.run.time
    rayCount = 0
    streaks.material.uniforms.px.value = height
    const az = model.chuan.z,
      bz = model.xiao.z
    glowMat.uniforms.px.value = height
    dustMat.uniforms.px.value = height

    // Two soft pulses over the approach, a solid gold line when a
    // release will actually launch a skier. No additional HUD.
    const clap = 1 - smooth(t - model.director.cliffFiveAt, 0.18, 1.1)
    const hint = Math.max(
      clap,
      model.tension || (model.approachingSkyway ? (reduced ? 0.78 : 0.63 + 0.37 * Math.sin(t * 6.7)) : 0)
    )
    updateRibbon(
      model,
      Math.max(model.tension, clap),
      model.director.slingAt,
      hint,
      summitVisibility(Math.min(-az, -bz)) > 0
    )
    rings[0](model.chuan, t, reduced)
    rings[1](model.xiao, t, reduced)

    // Update scenic lamps.
    let k = 0
    const addGlow = (x: number, y: number, z: number, r: number, g: number, b: number, size: number) => {
      if (k >= MAX_GLOW) return
      gPos.setXYZ(k, x, y, z)
      gCol.setXYZ(k, r, g, b)
      gSz.setX(k++, size)
    }
    if (hint) {
      const { chuan: a, xiao: b } = model
      for (let j = 1; j < 12; j++) {
        const u = j / 12
        addGlow(
          mix(a.x, b.x, u),
          mix(a.y, b.y, u) + 1.04 + 0.26 * model.tension * Math.sin(u * Math.PI),
          mix(a.z, b.z, u),
          1,
          0.63,
          0.1,
          (1.25 + model.tension * 0.52) * hint * (1 - 0.8 * clap)
        )
      }
    }

    for (const lv of lampVisuals) {
      const l = lv.l
      const near = Math.abs(l.z - az) < 210 || Math.abs(l.z - bz) < 210
      lv.root.visible = near
      if (!near) continue
      lv.dim.visible = !l.lit
      lv.lit.visible = l.lit
      if (l.lit) {
        const age = t - l.litAt
        const bloom = reduced ? 1 : 1 + 0.56 * Math.exp(-4.5 * age)
        const ly = l.y + lv.height
        if (l.kind === 'crystal') addGlow(l.x, ly, l.z, 0.45, 0.94, 1, 4.4 * bloom)
        else if (l.kind === 'aurora') addGlow(l.x, ly, l.z, 0.35, 1, 0.78, 4.8 * bloom)
        else addGlow(l.x, ly, l.z, 1, 0.66, 0.23, 5.4 * bloom * lv.root.scale.x)
        // Fresh burst sparkle on light-up!
        if (age < 0.85) {
          const u = age / 0.85
          for (let j = 0; j < 6; j++) {
            const [a, b, c] = seeds[(l.id * 7 + j) % seeds.length]
            const rad = (0.6 + 3.4 * u) * (0.4 + 0.6 * a)
            addGlow(
              l.x + Math.cos(b * tau) * rad,
              ly + (0.6 + 2.2 * c) * u - 1.5 * u * u,
              l.z + Math.sin(b * tau) * rad,
              1,
              0.88,
              0.48,
              0.93 * (1 - u)
            )
          }
        }
      }
    }

    // Update Star Gates & partner boost lanes.
    for (const gv of gateVisuals) {
      const lit = model.gatesLit[gv.g.id]
      gv.boostMesh.visible = lit
      const near = Math.abs(-gv.g.s - az) < 220 || Math.abs(-gv.g.s - bz) < 220
      if (near) {
        const col = gv.g.side > 0 ? [0.35, 0.78, 1] : [1, 0.56, 0.22]
        const sz = lit ? 5.2 : 3.0
        addGlow(gv.cx, gv.yTop + 1.8, -gv.g.s, col[0], col[1], col[2], sz)
      }
    }

    const d = model.director
    for (const ring of hoops) {
      const { x, y, s, index, side, hoop } = ring
      hoop.visible =
        d.auroraAt < 0 && Math.abs(s - model.progressS) < 155 && index > d.lastRing && side !== d.lastSide
      if (!hoop.visible) continue
      for (let j = 0; j < 10; j++) {
        const theta = (j * tau) / 10
        addGlow(
          x + Math.cos(theta) * ringRadius,
          y + Math.sin(theta) * ringRadius,
          -s,
          side > 0 ? 0.2 : 1,
          side > 0 ? 0.67 : 0.5,
          side > 0 ? 1 : 0.12,
          1.45
        )
      }
    }

    // Paired rings at the end of the forest.
    for (const [lx, ly, lz] of overheadLamps) {
      if (Math.abs(lz - az) < 185 || Math.abs(lz - bz) < 185) {
        addGlow(lx, ly, lz, 1, 0.74, 0.3, 3.3)
      }
    }

    // Mid-air High-Five burst!
    const hfAge = t - model.highFive.at
    if (hfAge >= 0 && hfAge < 1.25) {
      const u = clamp(hfAge / 1.25, 0, 1)
      const contact = model.highFive
      const midX = mix(contact.x, (model.chuan.x + model.xiao.x) / 2, 0.8)
      const midY = mix(contact.y, (model.chuan.y + model.xiao.y) / 2 + 1.5, 0.8)
      const midZ = mix(contact.z, (az + bz) / 2, 0.82)
      for (let i = 0; i < (clap && !reduced ? 56 : 19); i++) {
        const [a, b, c] = seeds[i]
        const rad = (0.48 + (reduced ? 3 : 8) * (1 - (1 - u) ** 3)) * (0.51 + 0.49 * a)
        const dx = Math.cos(tau * b),
          dy = Math.sin(tau * b),
          dz = 1.5 * (c - 0.5)
        const x = midX + dx * rad,
          y = midY + dy * rad - 2 * u * u,
          z = midZ + dz * rad
        const blue = i % 3 === 1
        const r = blue ? 0.29 : 1,
          g = blue ? 0.85 : 0.67,
          h = blue ? 1 : 0.18
        addGlow(x, y, z, r, g, h, 0.38 * (1 - u))
        ray(x, y, z, dx * 0.55, dy * 0.55, dz * 0.55, r, g, h, 0.99 * (1 - u))
      }
    }

    // Collecting a partner's light pulls a pair of sparks up the ribbon.
    const response = t - Math.max(d.roofAt, d.ringAt, d.starAt)
    if (response < 1.2) {
      for (const f of model.pair)
        for (let n = 0; n < (reduced ? 8 : 30); n++) {
          const [u, v] = seeds[n]
          const angle = u * tau + response * 2
          addGlow(
            f.x + 1.5 * Math.cos(angle),
            f.y + v * 3 + response,
            f.z + 1.5 * Math.sin(angle),
            1,
            0.78,
            0.25,
            (1 - response / 1.2) * 1.12
          )
        }
    }
    for (const p of model.pelts) {
      if (p.hit) continue
      for (let j = 1; j < 7; j++) {
        const age = j * 0.012
        addGlow(
          p.x - age * p.vx,
          p.y - age * p.vy,
          p.z - age * p.vz,
          p.owner === 1 ? 0.24 : 1,
          0.65,
          p.owner === 1 ? 1 : 0.18,
          1.05 - age * 11
        )
      }
    }
    const shock = t - d.burstAt
    if (shock >= 0 && shock < 0.86) {
      const dist = 18 * smooth(shock, 0, 0.63)
      for (let j = 0; j < 130; j++) {
        const [a, b, c, e] = seeds[j]
        const x = d.burstX + Math.cos(a * tau) * (dist + b)
        const s = d.burstS + Math.sin(a * tau) * (dist + b)
        const y = groundY(s, x) + 0.24 + Math.sin((Math.PI * shock) / 0.86) * c * 2
        addGlow(x, y, -s, 0.19 + e * 0.46, 0.78, 0.5 + 0.3 * b, 1.14 * (1 - smooth(shock, 0.38, 0.86)))
      }
    }
    for (let i = 0; i < skyways.length; i++) {
      const lane = skyways[i]
      if (model.progressS < lane.start - 170 || model.progressS > lane.end + 60) continue
      for (let j = 0; j < lane.nodes.length; j++) {
        const s = lane.nodes[j],
          x = trackCenter(s) + skyOffset(i, s),
          y = skyHeight(i, s)
        const age = t - model.upperLights[i][j]
        if (model.upperLights[i][j] < 0) addGlow(x, y + 2, -s, 1, 0.76, 0.34, 3.6)
        else if (age < 1.4) {
          for (let k = 0; k < 38; k++) {
            const [a, b, c, e] = seeds[k]
            addGlow(
              x + Math.cos(tau * b) * a * age * 6,
              y + 1.6 + age * c * 3 - 8 * age * age,
              -s + Math.sin(tau * b) * e * 6,
              1,
              0.71 + c * 0.29,
              0.26,
              0.71 * (1 - age / 1.4)
            )
          }
        }
      }
    }
    for (const f of model.pair) {
      const age = (t - f.turnAt) / 0.46
      if (age >= 1) continue
      for (let j = 0; j < (reduced ? 6 : 26); j++) {
        const [a, b, c] = seeds[j]
        const radius = (1 + age * 2.5) * (0.72 + 0.28 * a)
        addGlow(
          f.x + radius * Math.cos(b * tau),
          f.y + 0.24 + c * 1.78 - age * 0.71,
          f.z + Math.sin(b * tau) * radius + age * 4,
          1,
          0.76,
          0.15,
          0.57 * (1 - age)
        )
      }
    }
    const u = model.engineS
    const crossing = smooth(u, bendEnd - 34, bendEnd - 12) * (1 - smooth(u, bendEnd + 11, bendEnd + 48))
    const lit = d.trainLitAt >= 0
    if (crossing > 0) {
      const smoke = railPose(u + 2.18)
      const plume = trainSteam(u)
      for (let j = 0; j < (lit && !reduced ? 128 : 54); j++) {
        const [a, b, c, e] = seeds[j],
          age = (a + t * 0.79) % 1
        const rise = age * (lit ? 32 : 18) * (1 - 0.24 * c)
        addGlow(
          smoke.x + (b - 0.16) * age * (lit ? 27 : 13),
          smoke.y + 3.85 + rise,
          -smoke.s + (e - 0.46) * age * 13,
          1,
          0.56 + 0.33 * b,
          0.19,
          (1 - age) * 3.7 * plume * crossing
        )
      }
    }
    if (lit && model.progressS >= 1224 && model.progressS < 1373) {
      const y = baseHeight(trainCrossing.s) + 28
      for (let j = 0; j < (reduced ? 30 : 128); j++) {
        const [a, b, c, e] = seeds[j],
          age = (a + t * 0.47) % 1
        const x = trackCenter(trainCrossing.s) + (b - 0.5) * 54,
          h = y + 12 * e - 25 * age * age,
          z = -trainCrossing.s + (c - 0.61) * 49
        ray(x, h, z, 0, -0.6 - 1.7 * age, 0.28, 1, 0.73, 0.17, 0.82 * Math.sin(Math.PI * age))
        addGlow(x, h, z, 1, 0.61 + b * 0.28, 0.19, 1.45 * Math.sin(Math.PI * age))
      }
    }
    // An extra pair of adjacent blue and orange crowns over the final
    // high-five. Unlike the ambient fireworks these follow the riders.
    const finale = (t - d.finaleAt) / 1.68
    if (finale < 1) {
      const x = (model.chuan.x + model.xiao.x) / 2
      const y = (model.chuan.y + model.xiao.y) / 2 + 3.1
      for (const side of [-1, 1]) {
        for (let j = 0; j < (reduced ? 12 : 36); j++) {
          const angle = (j * tau) / (reduced ? 12 : 36)
          const radius = 4.55 * (1 - (1 - finale) ** 4)
          const px = x + side * 4.9 + radius * Math.sin(angle)
          const py = y + radius * Math.cos(angle) - 4 * finale * finale
          const pz = -model.progressS - 4.6
          const red = side < 0 ? 0.25 : 1,
            blue = side < 0 ? 1 : 0.16
          addGlow(px, py, pz, red, 0.74, blue, 2.3 * (1 - finale))
          ray(px, py, pz, Math.sin(angle) * 1.35, Math.cos(angle) * 1.35, 0, red, 0.78, blue, 1 - finale)
        }
      }
    }
    if (model.progressS > 1888 && model.progressS < 2047) {
      for (let j = 0; j < 5; j++) {
        const age = (t * 0.52 + 0.2 * j) % 1
        const s = 1965 + j * 13
        const x = trackCenter(s) + (j % 2 ? 1 : -1) * (15 + j * 1.8)
        const y = baseHeight(s) + 17 + 4.8 * (j % 3)
        const u = 1 - (1 - age) ** 3
        const red = j % 3 === 2 ? 0.19 : 1,
          green = j % 3 === 0 ? 0.46 : 0.89,
          blue = j % 3 === 1 ? 0.16 : 1
        const count = reduced ? 18 : 54
        for (let k = 0; k < count; k++) {
          const [a, b, c] = seeds[k + j * 9]
          const rad = u * (7 + a * 7)
          const theta = tau * (k / count + b * 0.007)
          const dx = Math.cos(theta),
            dy = Math.sin(theta),
            dz = c - 0.5
          const X = x + dx * rad,
            Y = y + dy * rad - 7 * age ** 2,
            Z = -s + dz * rad
          const brightness = (1 - smooth(age, 0.34, 1)) * smooth(age, 0.02, 0.14)
          ray(
            X,
            Y,
            Z,
            dx * rad * 0.57,
            dy * rad * 0.57 - 3.8 * age,
            dz * rad * 0.57,
            red,
            green,
            blue,
            brightness
          )
          addGlow(X, Y, Z, red, green, blue, 3.8 * brightness)
        }
      }
    }
    // Grand Starlight Plaza Fireworks at finish!
    if (model.finished) {
      const cycle = (t - model.finishedAt) % 2.1
      const idx = Math.floor((t - model.finishedAt) / 2.1) % 3
      const fx = trackCenter(finishLine) + [-16, 0, 16][idx]
      const fz = -(finishLine + 60 + idx * 5)
      const fy = groundY(finishLine, fx) + 15 + idx * 3
      const u = smooth(cycle, 0, 1.75)
      for (let i = 0; i < 32 + 65 * d.enthusiasm; i++) {
        const [a, b, c, d] = seeds[30 + i]
        const rad = u * (8 + 14 * a)
        const phi = b * tau,
          th = (c - 0.5) * Math.PI
        addGlow(
          fx + Math.cos(phi) * Math.cos(th) * rad,
          fy + Math.sin(th) * rad - 4.2 * u * u,
          fz + Math.sin(phi) * Math.cos(th) * rad,
          d < 0.34 ? 1 : d < 0.67 ? 0.38 : 1,
          d < 0.34 ? 0.84 : d < 0.67 ? 0.94 : 0.54,
          d < 0.34 ? 0.35 : d < 0.67 ? 1 : 0.28,
          3.6 * (1 - u)
        )
      }
    }

    gPos.needsUpdate = gCol.needsUpdate = gSz.needsUpdate = true
    glowGeo.setDrawRange(0, k)

    // Update thrown snowballs & white snow spray.
    drawPelts(model.pelts)
    let dn = 0
    for (const p of model.pelts) {
      if (!p.hit || t - p.burstAt > 0.55 || dn > MAX_DUST - 22) continue
      const u = (t - p.burstAt) / 0.55
      for (let i = 0; i < 20; i++) {
        const [a, b, c, d] = dustSeeds[(i * 11) % MAX_DUST]
        const r = (0.3 + 2.2 * u) * a
        dPos.setXYZ(dn, p.x + Math.cos(b * tau) * r, p.y + (c - 0.3) * r, p.z + Math.sin(b * tau) * r)
        dSz.setX(dn++, (0.07 + 0.2 * d) * (1 - u))
      }
    }
    for (const at of model.pair) {
      const impact = (t - at.stompAt) / 0.52
      if (impact < 1) {
        for (let i = 0; i < (reduced ? 24 : 96) && dn < MAX_DUST; i++) {
          const [a, b, c, d] = dustSeeds[i + (at.side > 0 ? 0 : 100)]
          const radius = (0.44 + 0.56 * a) * (0.6 + impact * 14)
          const x = at.stompX + Math.cos(tau * b) * radius
          const s = at.stompS + Math.sin(tau * b) * radius + impact * 4
          dPos.setXYZ(dn, x, groundY(s, x) + 0.14 + impact * (1 - impact) * c * 8, -s)
          dSz.setX(dn++, (0.093 + 0.3 * d) * (1 - impact))
        }
      }
      const sprayAge = (t - at.lastBump) / 0.48
      if (sprayAge < 1) {
        for (let j = 0; j < (reduced ? 8 : 30) && dn < MAX_DUST; j++) {
          const [u, v, w] = dustSeeds[j]
          dPos.setXYZ(
            dn,
            at.x + (u - 0.5) * (1 + 6 * sprayAge),
            at.y + v * 6.5 * sprayAge * (1 - sprayAge),
            at.z + w * (1 + 4 * sprayAge)
          )
          dSz.setX(dn++, (0.13 + v * 0.22) * (1 - sprayAge))
        }
      }
      const burst = t - at.freeAt
      if (burst < 0.55) {
        for (let j = 0; j < 92 && dn < MAX_DUST; j++) {
          const [a, b, c, e] = dustSeeds[j]
          const radius = (1.15 + burst * 6) * b
          dPos.setXYZ(
            dn,
            at.x + Math.cos(a * tau) * radius,
            at.y + 1 + c * radius - 8 * burst ** 2,
            at.z + Math.sin(a * tau) * radius
          )
          dSz.setX(dn++, (0.12 + e * 0.44) * (1 - burst / 0.55))
        }
      }
      if (at.airborne || at.pose.speed < 1.2) continue
      const sin = Math.sin(at.heading),
        cos = Math.cos(at.heading)
      const spray = 1 + Math.abs(at.pose.lean) * 1.4 + 2 * at.pose.landing
      for (let i = 0; i < 110 && dn < MAX_DUST; i++) {
        const [a, b, c, d] = dustSeeds[i + (at.side > 0 ? 100 : 250)]
        const age = (a + t * 3.0) % 1
        const across = (b - 0.5) * (0.4 + 1.65 * age) - age * at.pose.lean * 1.0
        const behind = 0.6 + age * 0.25 * at.pose.speed
        const x = at.x + across * cos - behind * sin
        const z = at.z + across * sin + behind * cos
        dPos.setXYZ(
          dn,
          x,
          (at.upper >= 0 ? skyHeight(at.upper, -z) : groundY(-z, x)) + 0.08 + age * (1 - age) * c * spray,
          z
        )
        dSz.setX(dn++, (0.028 + 0.12 * d * spray) * (1 - age))
      }
    }
    rays.instanceCount = rayCount
    head.needsUpdate = velocity.needsUpdate = tint.needsUpdate = true
    dPos.needsUpdate = dSz.needsUpdate = true
    dustGeo.setDrawRange(0, dn)
  }
}

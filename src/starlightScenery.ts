import * as T from 'three'
import { clamp, mix, smooth } from './course'
import { noise, Paint, tau, type XYZ } from './paint'
import { steamTrain } from './railway'
import type { MeadowPlay } from './meadowPlay'
import {
  baseHeight,
  buildSceneryLayout,
  canyonRoof,
  courseLength,
  finishLine,
  groundY,
  lakeIceAt,
  roofSurfaceY,
  trackCenter,
  trackHalf,
  trainCrossing
} from './starlightCourse'

const white = 0xfffafa,
  cream = 0xffedbc,
  amber = 0xffcb52,
  trim = 0x633c32,
  wood = 0x6b3e2e,
  oak = 0x9e583e,
  stone = 0x947b70

function windowPane(p: Paint, x: number, y: number, z: number, w: number, h: number) {
  p.box([x, y, z], [w + 0.26, h + 0.26, 0.12], trim)
  p.box([x, y, z + 0.08], [w, h, 0.09], amber)
  p.box([x, y, z + 0.15], [0.075, h, 0.08], trim)
  p.box([x, y + 0.1, z + 0.15], [w, 0.08, 0.08], trim)
}

function lodgeMesh(w: number, d: number, h: number, color: number, mat: T.Material) {
  const p = new Paint()
  p.box([0, h / 2 - 0.4, 0], [w, h + 1, d], color)
  p.box([0, 0.3, 0], [w + 0.24, 1.5, d + 0.2], 0x766660)
  for (const sign of [-1, 1]) {
    const rise = Math.atan(0.65) * -sign
    p.box([w * 0.25 * sign, h + w * 0.155, 0], [w * 0.62 + 0.78, 0.35, d + 1.25], 0x4b3640, [0, 0, rise])
    p.box([w * 0.25 * sign, h + w * 0.155 + 0.34, 0], [w * 0.62 + 0.94, 0.45, d + 1.45], white, [0, 0, rise])
    windowPane(p, sign * w * 0.28, h * 0.58, d / 2 + 0.08, w * 0.19, h * 0.28)
    for (const z of [-0.25, 0.25]) {
      p.box([sign * w * 0.51, h * 0.56, z * d], [0.13, h * 0.3, d * 0.19], amber)
    }
  }
  p.box([w * 0.24, h + w * 0.26, 0], [0.8, 2.4, 1], 0x774f47)
  p.box([w * 0.24, h + w * 0.26 + 1.22, 0], [1.02, 0.26, 1.22], white)
  return p.draw(mat)
}

function snowmanMesh(mat: T.Material) {
  const p = new Paint()
  p.oval([0, 0.52, 0], [0.68, 0.68, 0.68], 0xf7faff)
  p.oval([0, 1.35, 0], [0.5, 0.52, 0.5], 0xfaf9f1)
  p.oval([0, 1.98, 0], [0.39, 0.39, 0.39], 0xfff9ee)
  for (const side of [-1, 1]) {
    p.oval([0.16 * side, 2.05, 0.35], [0.05, 0.06, 0.04], 0x342b25)
    p.pole([0.38 * side, 1.42, 0], [0.96 * side, 1.7, 0], 0.046, 0x745345, 0.025)
  }
  p.pole([0, 1.96, 0.35], [0.06, 1.93, 0.74], 0.07, 0xff821e, 0.012)
  p.oval([0, 1.7, 0], [0.43, 0.11, 0.43], 0xd4341f)
  p.pole([0, 2.24, 0], [0, 2.75, 0], 0.31, 0x223244, 0.36, 14)
  p.pole([0, 2.28, 0], [0, 2.41, 0], 0.34, 0xffcd62, 0.35, 14)
  return p.draw(mat)
}

function clockMesh(mat: T.Material) {
  const p = new Paint()
  p.box([0, 5.2, 0], [5.8, 12, 5.8], 0x8b4540)
  p.box([0, 1.3, 0], [6.2, 3.4, 6.2], 0xa59884)
  for (const lv of [3.2, 10.6, 13.8]) {
    p.box([0, lv, 0], [6.6, 0.48, 6.6], trim)
    p.box([0, lv + 0.32, 0], [6.9, 0.24, 6.9], white)
  }
  for (const s of [-1, 1]) {
    p.pole([0, 7.3, 2.9 * s], [0, 7.3, 3.12 * s], 2.1, trim, 2.1, 24)
    p.pole([0, 7.3, 3.12 * s], [0, 7.3, 3.2 * s], 1.85, cream, 1.85, 24)
    p.pole([0, 7.3, 3.24 * s], [1.1 * s, 8.0, 3.24 * s], 0.09, 0x393740)
    p.pole([0, 7.3, 3.24 * s], [-0.7 * s, 8.05, 3.24 * s], 0.1, 0x393740)
  }
  p.add(new T.ConeGeometry(5.2, 7.4, 4).rotateY(Math.PI / 4).translate(0, 17.8, 0), 0x483735)
  p.add(new T.ConeGeometry(5.1, 7.2, 4).rotateY(Math.PI / 4).translate(0, 18.1, 0), white)
  return p.draw(mat)
}

function balloonMesh(color: number, mat: T.Material) {
  const p = new Paint()
  for (let i = 0; i < 12; i++) {
    const g = new T.SphereGeometry(1, 5, 14, (i * tau) / 12, tau / 12, 0, 2.94)
    const pos = g.getAttribute('position')
    for (let j = 0; j < pos.count; j++) {
      const r = (1 + 0.28 * pos.getY(j)) * (1 + 0.04 * Math.sin(Math.PI * g.getAttribute('uv').getX(j)))
      pos.setXYZ(j, pos.getX(j) * r, pos.getY(j) * 1.25, pos.getZ(j) * r)
    }
    g.computeVertexNormals()
    p.add(g, i % 2 ? color : 0xffefbe)
  }
  p.pole([0, -1.65, 0], [0, -1.44, 0], 0.12, 0x67432b, 0.15)
  p.oval([0, -1.3, 0], [0.06, 0.11, 0.07], 0xffcd4c)
  return p.draw(mat)
}

function buildSlopeFloor(scene: T.Scene) {
  const mat = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute float ice;
      attribute float aurora;
      varying vec3 v, N;
      varying float vIce, vAurora;
      void main(){
        v = position; N = normal; vIce = ice; vAurora = aurora;
        gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
      }`,
    fragmentShader: `
      varying vec3 v, N;
      varying float vIce, vAurora;
      uniform float time;
      ${noise}
      void main(){
        vec2 p = v.xz;
        float grain = brush(p * vec2(22., 22.));
        float clouds = brush(p * .045 + .14 * brush(p * .28));
        float ripple = brush(p * vec2(.26, .88) + .2 * clouds);
        float sun = dot(normalize(N), normalize(vec3(-.72, .65, -.38)));
        vec3 snow = mix(vec3(1., .988, .96), vec3(.55, .72, .95), clamp(.42 * clouds + .18 * ripple + .45 - .54 * sun, 0., 1.));
        snow += .052 * (grain - .46) + smoothstep(.915, .992, grain) * vec3(.45, .42, .36);
        if (vIce > .01) {
          float streak = brush(p * vec2(1.7, 10.) + .8 * ripple);
          vec3 iceC = mix(vec3(.13, .46, .72), vec3(.58, .86, 1.), .45 * clouds + .22 * streak + .2 * ripple);
          float shine = pow(1. - max(.02, dot(normalize(cameraPosition - v), vec3(0., 1., 0.))), 3.5);
          iceC += shine * vec3(.22, .15, .08) + .18 * smoothstep(.78, .98, streak);
          snow = mix(snow, iceC, vIce);
        }
        if (vAurora > .01) {
          float shimmer = .5 + .5 * sin(p.y * .06 + time * 1.1 + p.x * .08);
          snow += vAurora * mix(vec3(.02, .14, .11), vec3(.08, .05, .14), shimmer) * .55;
        }
        gl_FragColor = vec4(haze(snow, v), 1.);
      }`
  })

  // Build modular 100m chunks from s = -40 to s = 1660 so geometry stays crisp & fast.
  const xs = [-115, -72, -46, -34, ...Array.from({ length: 57 }, (_, i) => (i - 28) * 1.15), 34, 46, 72, 115]
  const cols = xs.length
  const stepS = 2.5
  const chunkRows = 40 // 100m per chunk
  for (let startS = -40; startS < courseLength + 40; startS += chunkRows * stepS) {
    const g = new T.PlaneGeometry(1, 1, cols - 1, chunkRows)
    const pos = g.getAttribute('position')
    const ice = new T.BufferAttribute(new Float32Array(pos.count), 1)
    const aurora = new T.BufferAttribute(new Float32Array(pos.count), 1)
    for (let r = 0; r <= chunkRows; r++) {
      const s = startS + r * stepS
      const cx = trackCenter(s)
      const au = smooth(s, 1020, 1100) * (1 - smooth(s, 1460, 1560))
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c
        const off = xs[c]
        const x = cx + off
        const hill = Math.abs(off) > 34 ? 6.5 * Math.sin(x * 0.04 + s * 0.03) + 0.16 * (Math.abs(off) - 34) : 0
        pos.setXYZ(idx, x, groundY(s, x) + hill, -s)
        ice.setX(idx, lakeIceAt(s, off))
        aurora.setX(idx, au * (1 - smooth(Math.abs(off), 16, 26)))
      }
    }
    const indices = g.getIndex()!
    for (let i = 0; i < indices.count; i += 3) {
      const t = indices.getX(i)
      indices.setX(i, indices.getX(i + 1))
      indices.setX(i + 1, t)
    }
    g.setAttribute('ice', ice)
    g.setAttribute('aurora', aurora)
    g.computeVertexNormals()
    scene.add(new T.Mesh(g, mat))
  }
  return (t: number) => {
    mat.uniforms.time.value = t
  }
}

function buildSkyDome(scene: T.Scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(870, 40, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        time: { value: 0 },
        night: { value: 0 },
        veil: { value: 0 },
        meteor: { value: -1 }
      },
      vertexShader: `varying vec3 dir; void main(){ dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        varying vec3 dir; uniform float time, night, veil, meteor;
        ${noise}
        void main(){
          vec3 d = normalize(dir); float h = d.y;
          float a = atan(d.x, -d.z);
          float horizon = smoothstep(-.07, .12, h);
          vec2 uv = vec2(a, h);
          float w = brush(uv * vec2(3., 11.) + time * .022);
          vec3 dark = mix(vec3(.26, .4, .66), vec3(.025, .055, .21), smoothstep(-.1, .32, h));
          vec2 field = uv * 72.;
          float dim = hash(floor(field));
          vec2 star = fract(field) - .18 - .62 * vec2(dim, hash(floor(field) + 7.));
          dark += smoothstep(.91, 1., dim) * (1. - smoothstep(.012, .11, length(star))) * vec3(.9, 1., 1.);
          float line = h - .14 - .06 * sin(5. * a + time * .28) - .10 * sin(2. * a - time * .18) - .1 * w;
          float arc = exp(-abs(line) * 9.5) * smoothstep(-.05, .03, line);
          float beams = (.35 + .65 * brush(vec2(115. * a + time * .8 + h * 7., h * .8))) * (.15 + .85 * veil);
          dark += mix(vec3(.09, 1.38, .86), vec3(.6, .34, 1.), smoothstep(.02, .23, line)) * arc * beams;
          float twin = line - .17 + .07 * sin(a * 4. + time * .2);
          dark += vec3(.05, .52, .72) * exp(-abs(twin) * 16.) * beams * smoothstep(-.014, .034, twin);
          if (meteor > 0. && meteor < 1.) {
            float u = a - .85 + meteor * 1.15;
            float path = h - .42 + meteor * .24 - u * .2;
            float tail = exp(-abs(path) * 460.) * smoothstep(-.01, .001, u) * (1. - smoothstep(0., .35, u));
            dark += vec3(.86, 1., 1.) * tail;
          }
          gl_FragColor = vec4(dark, horizon * night * .94);
        }`
    })
  )
  sky.renderOrder = -9
  scene.add(sky)
  return sky
}

function buildDeerHerd(scene: T.Scene, mat: T.Material) {
  const fur = 0x9b5936,
    creamW = 0xffefd6,
    dark = 0x382d31
  const body = new Paint()
  body.oval([0, 1, 0], [0.86, 0.38, 0.37], fur)
  body.oval([0, 0.84, 0], [0.71, 0.26, 0.34], creamW)
  body.oval([-0.73, 1.2, 0], [0.2, 0.1, 0.1], creamW, [0, 0, -0.7])
  const head = new Paint()
  head.pole([0, 0, 0], [0.33, 0.61, 0], 0.25, fur, 0.14)
  head.oval([0.48, 0.67, 0], [0.27, 0.18, 0.19], fur, [0, 0, -0.18])
  head.oval([0.84, 0.61, 0], [0.07, 0.07, 0.09], dark)
  for (const side of [-1, 1])
    head.oval([0.32, 0.9, 0.18 * side], [0.1, 0.22, 0.07], fur, [side * 0.8, 0, 0.58])
  const limb = new Paint()
  limb.pole([0, 0, 0], [0, -0.94, 0], 0.09, fur, 0.05)
  const parts = [body.draw(mat), head.draw(mat), limb.draw(mat)]
  const herd = Array.from({ length: 3 }, (_, i) => {
    const fig = parts[0].clone(),
      gaze = parts[1].clone()
    gaze.position.set(0.52, 1.09, 0)
    fig.add(gaze)
    const legs = [-1, 1, -1, 1].map((side, j) => {
      const leg = parts[2].clone()
      leg.position.set(j < 2 ? -0.49 : 0.5, 0.95, side * 0.2)
      fig.add(leg)
      return leg
    })
    fig.scale.setScalar(i === 0 ? 1.45 : 1.05)
    scene.add(fig)
    return { fig, legs }
  })
  return (sMid: number, t: number) => {
    const show = sMid > 240 && sMid < 650
    for (let i = 0; i < herd.length; i++) {
      const { fig, legs } = herd[i]
      fig.visible = show
      if (!show) continue
      // Trot briskly along the eastern lake bank alongside the skiers!
      const ds = clamp(sMid + 14 + i * 5.2, 320, 585)
      const x = trackCenter(ds) + trackHalf(ds) - 3.2 + i * 2.2
      const z = -ds
      const phase = t * 9.5 + i * 1.4
      fig.position.set(x, groundY(ds, x) + 0.08 + 0.08 * Math.abs(Math.sin(phase)), z)
      fig.rotation.y = Math.PI * 0.5
      legs.forEach((leg, j) => {
        leg.rotation.z = (j < 2 ? 1 : -1) * (j % 2 ? 1 : -1) * 0.5 * Math.sin(phase)
      })
    }
  }
}

function buildCanyonCrossing(scene: T.Scene, mat: T.Material) {
  // 1. Skiable Chalet Snow Roof along left half of canyon (`canyonRoof`).
  const p = new Paint()
  const len = canyonRoof.end - canyonRoof.start
  const midOff = (canyonRoof.minOff + canyonRoof.maxOff) * 0.5
  const halfW = (canyonRoof.maxOff - canyonRoof.minOff) * 0.5
  const slope = new T.PlaneGeometry(1, 1, 2, len)
  const v = slope.getAttribute('position')
  for (let r = 0; r <= len; r++) {
    const s = canyonRoof.start + r
    const cx = trackCenter(s)
    for (let c = 0; c <= 2; c++) {
      const off = midOff + (1 - c) * halfW
      v.setXYZ(3 * r + c, cx + off, roofSurfaceY(s, off), -s)
    }
  }
  slope.computeVertexNormals()
  p.add(slope, white)
  for (const side of [-1, 1]) {
    const off = midOff + side * (halfW - 0.6)
    for (let s = canyonRoof.start; s <= canyonRoof.end; s += 8) {
      const x = trackCenter(s) + off
      const top = roofSurfaceY(s, off) - 0.3
      const bot = groundY(s, x) - 0.5
      p.pole([x, bot, -s], [x, top, -s], 0.42, wood, 0.36)
      p.box([x, top - 0.8, -s], [0.46, 1.2, 2.2], amber)
    }
  }
  scene.add(p.draw(mat))

  // 2. Stone Arch Viaduct spanning the canyon at `trainCrossing.s`.
  const railS = trainCrossing.s
  const cx = trackCenter(railS)
  const deckY = baseHeight(railS) + trainCrossing.deckOffset
  const bridge = new Paint()
  const span = 22
  const archR = 9.4
  const shape = new T.Shape()
  shape.moveTo(-span * 0.5, -18)
  shape.lineTo(-archR, -18)
  shape.lineTo(-archR, -5.8)
  shape.absellipse(0, -5.8, archR, 4.4, Math.PI, 0, true)
  shape.lineTo(archR, -18)
  shape.lineTo(span * 0.5, -18)
  shape.lineTo(span * 0.5, -0.3)
  shape.lineTo(-span * 0.5, -0.3)
  shape.closePath()
  for (let i = -3; i <= 3; i++) {
    const bx = cx + i * span
    bridge.add(
      new T.ExtrudeGeometry(shape, { depth: 3.8, curveSegments: 12, bevelEnabled: false }).translate(
        bx,
        deckY,
        -railS - 1.9
      ),
      stone
    )
    bridge.box([bx, deckY - 0.12, -railS], [span + 0.1, 0.34, 4.4], oak)
    bridge.box([bx, deckY + 0.12, -railS], [span + 0.1, 0.16, 4.5], white)
    for (const zSide of [-1, 1]) {
      bridge.pole([bx - span * 0.5, deckY + 0.9, -railS + zSide * 1.9], [bx + span * 0.5, deckY + 0.9, -railS + zSide * 1.9], 0.08, 0x2c425f)
      bridge.oval([bx, deckY - 1.4, -railS + zSide * 2.2], [0.3, 0.36, 0.25], amber)
    }
  }
  scene.add(bridge.draw(mat))

  // 3. Reused Red Steam Train crossing the viaduct!
  const rolling = steamTrain(mat)
  rolling.group.position.set(0, deckY, -railS)
  scene.add(rolling.group)

  return (model: MeadowPlay) => {
    const tx = model.trainX
    const vis = Math.abs(tx - cx) < 150
    rolling.group.visible = vis
    if (vis) rolling.move(model.run.time, tx)
  }
}

function buildLanternCorridor(scene: T.Scene, mat: T.Material) {
  // Overhead bunting strings (Act 1 & Act 3) + Warm hanging lantern wires across Aurora Corridor (Act 4) + Finish Arch (Act 5)
  const p = new Paint()
  const lampCoords: XYZ[] = []

  // Bunting flags at s = 55, 250, 675, 745
  const colors = [0xe54635, 0xffc255, 0x397ea5, 0xfff2d3]
  for (const s of [55, 250, 675, 745]) {
    const cx = trackCenter(s),
      hw = trackHalf(s) + 1.5
    const yL = groundY(s, cx - hw) + 7.2,
      yR = groundY(s, cx + hw) + 7.2
    p.pole([cx - hw, yL - 7.5, -s], [cx - hw, yL, -s], 0.14, wood)
    p.pole([cx + hw, yR - 7.5, -s], [cx + hw, yR, -s], 0.14, wood)
    for (let i = 0; i < 16; i++) {
      const u0 = i / 16,
        u1 = (i + 1) / 16,
        um = (i + 0.5) / 16
      const pt = (u: number): XYZ => [mix(cx - hw, cx + hw, u), mix(yL, yR, u) - 2.4 * u * (1 - u), -s]
      p.pole(pt(u0), pt(u1), 0.032, trim)
      const c = pt(um)
      p.box([c[0], c[1] - 0.52, c[2]], [0.82, 0.92, 0.06], colors[i % 4])
    }
  }

  // Overhead warm lantern strings across Act 4 Aurora Corridor (`s = 1055..1385`)
  for (let s = 1055; s <= 1385; s += 46) {
    const cx = trackCenter(s),
      hw = trackHalf(s) + 1
    const yL = groundY(s, cx - hw) + 8.5,
      yR = groundY(s, cx + hw) + 8.5
    p.pole([cx - hw, yL - 8.8, -s], [cx - hw, yL, -s], 0.16, wood)
    p.pole([cx + hw, yR - 8.8, -s], [cx + hw, yR, -s], 0.16, wood)
    for (let i = 0; i < 9; i++) {
      const u0 = i / 9,
        u1 = (i + 1) / 9,
        um = (i + 0.5) / 9
      const pt = (u: number): XYZ => [mix(cx - hw, cx + hw, u), mix(yL, yR, u) - 2.8 * u * (1 - u), -s]
      p.pole(pt(u0), pt(u1), 0.03, trim)
      const c = pt(um)
      p.oval([c[0], c[1] - 0.34, c[2]], [0.22, 0.28, 0.22], amber, [0, 0, 0], 8)
      lampCoords.push([c[0], c[1] - 0.34, c[2]])
    }
  }

  // Grand Finish Starlight Arch at `finishLine`
  const fx = trackCenter(finishLine),
    fw = 13.5
  const fyL = groundY(finishLine, fx - fw),
    fyR = groundY(finishLine, fx + fw)
  const fyTop = Math.max(fyL, fyR) + 9.2
  p.pole([fx - fw, fyL - 0.5, -finishLine], [fx - fw, fyTop, -finishLine], 0.34, wood)
  p.pole([fx + fw, fyR - 0.5, -finishLine], [fx + fw, fyTop, -finishLine], 0.34, wood)
  p.curved(
    [
      [fx - fw, fyTop, -finishLine],
      [fx, fyTop + 3.2, -finishLine],
      [fx + fw, fyTop, -finishLine]
    ],
    0.26,
    0xffca4b
  )
  for (let i = 0; i <= 10; i++) {
    const u = i / 10
    const lx = mix(fx - fw, fx + fw, u)
    const ly = fyTop + 3.2 * 4 * u * (1 - u)
    lampCoords.push([lx, ly, -finishLine])
  }

  scene.add(p.draw(mat))
  return lampCoords
}

function buildForest(scene: T.Scene, trees: { x: number; z: number; y: number; size: number }[], atlas: T.Texture) {
  const mat = new T.ShaderMaterial({
    uniforms: { atlas: { value: atlas }, eye: { value: new T.Vector3() } },
    vertexShader: `
      uniform vec3 eye;
      varying vec2 tex;
      varying vec3 v;
      varying float fade;
      void main(){
        vec3 root = instanceMatrix[3].xyz;
        float size = instanceMatrix[0].x;
        vec3 right = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]);
        v = root + size * (position.x * right + vec3(0., position.y, 0.));
        tex = uv;
        vec2 ray = eye.xz - cameraPosition.xz;
        float f = clamp(dot(root.xz - cameraPosition.xz, ray) / max(.01, dot(ray, ray)), 0., 1.);
        float radius = mix(1.4 + size * .32, .92 + size * .17, f);
        float clear = distance(root.xz, cameraPosition.xz + f * ray);
        fade = step(radius, clear + step(.999, f) * radius);
        fade *= 1. - smoothstep(130., 195., distance(root.xz, eye.xz));
        gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
      }`,
    fragmentShader: `
      varying vec2 tex; varying vec3 v; varying float fade;
      uniform sampler2D atlas;
      ${noise}
      void main(){
        vec4 col = texture2D(atlas, tex);
        if (col.a < .36 || fade < .03) discard;
        col.rgb = mix(vec3(.88, .89, .96), col.rgb, smoothstep(.03, .92, fade));
        gl_FragColor = vec4(haze(col.rgb * vec3(1., .986, 1.07) * (.87 + .17 * tex.y), v), 1.);
      }`
  })
  const slices = [[0, 588, 287], [596, 952, 774], [955, 1536, 1096]]
  const groups = slices.map(([left, right, mid], index) => {
    const g = new T.PlaneGeometry(1, 1, 1, 6)
    const pos = g.getAttribute('position'),
      uv = g.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) {
      const pix = mix(left, right, uv.getX(i))
      pos.setXY(i, (pix - mid) / 930, uv.getY(i) - 0.055)
      uv.setX(i, pix / 1536)
    }
    const list = trees.filter((_, j) => j % 3 === index)
    const mesh = new T.InstancedMesh(g, mat, list.length)
    mesh.frustumCulled = false
    scene.add(mesh)
    return { list, mesh }
  })
  const m4 = new T.Matrix4()
  return {
    gather(az: number, bz: number) {
      for (const { list, mesh } of groups) {
        let j = 0
        for (const t of list) {
          if (Math.abs(t.z - az) > 195 && Math.abs(t.z - bz) > 195) continue
          m4.makeTranslation(t.x, t.y, t.z)
          m4.elements[0] = t.size
          mesh.setMatrixAt(j++, m4)
        }
        mesh.count = j
        mesh.instanceMatrix.needsUpdate = true
      }
    },
    focus(x: number, z: number) {
      mat.uniforms.eye.value.set(x, 0, z)
    }
  }
}

export function buildStarlightWorld(scene: T.Scene, mat: T.Material, treeAtlas: T.Texture) {
  const layout = buildSceneryLayout()
  const tickFloor = buildSlopeFloor(scene)
  const skyDome = buildSkyDome(scene)
  const tickDeer = buildDeerHerd(scene, mat)
  const tickTrain = buildCanyonCrossing(scene, mat)
  const overheadLamps = buildLanternCorridor(scene, mat)
  const grove = buildForest(scene, layout.trees, treeAtlas)

  // Place cabins, snowmen, clocktower & floating hot-air balloons.
  for (const h of layout.cabins) {
    const m = lodgeMesh(h.w, h.d, h.h, h.color, mat)
    m.position.set(h.x, h.y, h.z)
    m.rotation.y = h.yaw
    scene.add(m)
  }
  const snowTpl = snowmanMesh(mat)
  for (const sm of layout.snowmen) {
    const m = snowTpl.clone()
    m.position.set(sm.x, sm.y, sm.z)
    m.rotation.y = sm.yaw
    scene.add(m)
  }
  const clock = clockMesh(mat)
  clock.position.set(layout.clockSpot.x, layout.clockSpot.y, layout.clockSpot.z)
  scene.add(clock)

  const balloonSpots = [
    { s: 170, off: -42, rise: 36, col: 0xda3820, sc: 4.8 },
    { s: 440, off: 52, rise: 42, col: 0x1089a9, sc: 5.6 },
    { s: 790, off: -48, rise: 44, col: 0xffa120, sc: 5.2 },
    { s: 1220, off: 46, rise: 40, col: 0xda3820, sc: 5.0 },
    { s: 1510, off: -28, rise: 34, col: 0xffa120, sc: 5.8 }
  ]
  const balloons = balloonSpots.map((b) => {
    const m = balloonMesh(b.col, mat)
    m.scale.setScalar(b.sc)
    scene.add(m)
    return { m, ...b }
  })

  return {
    overheadLamps,
    grove,
    updateShared(model: MeadowPlay) {
      const t = model.run.time
      tickFloor(t)
      tickDeer(model.progressS, t)
      tickTrain(model)
      grove.gather(model.chuan.z, model.xiao.z)
      for (let i = 0; i < balloons.length; i++) {
        const b = balloons[i]
        const x = trackCenter(b.s) + b.off + Math.sin(t * 0.25 + i) * 6
        const y = baseHeight(b.s) + b.rise + Math.sin(t * 0.55 + i * 2) * 2.5
        b.m.position.set(x, y, -b.s)
        b.m.rotation.z = 0.04 * Math.sin(t * 0.6 + i)
      }
    },
    applyAtmosphere(
      view: T.Camera,
      sHere: number,
      t: number,
      low: boolean,
      post: ReturnType<typeof import('./paint').vignette>
    ) {
      // Seamless lighting arc across the 5 scenic acts:
      // 0..640 warm golden afternoon/sunset → 640..1020 rosy sunset → 1020..1580 starry emerald aurora night!
      const dusk = smooth(sHere, 560, 880)
      const night = smooth(sHere, 980, 1140)
      skyDome.visible = night > 0.01
      skyDome.position.copy(view.position)
      const u = skyDome.material.uniforms
      u.time.value = low ? 0 : t
      u.night.value = night
      u.veil.value = smooth(sHere, 1020, 1180)
      u.meteor.value = low || night < 0.4 ? -1 : ((t % 6.2) - 1.5) / 1.35

      post.u.era.value = night > 0.5 ? 2 : 1
      post.u.cold.value = 0.06 * (1 - dusk)
      post.u.sunset.value = mix(0.32 + 0.34 * dusk, 0.08, night)
      post.u.memory.value = mix(0.36, 0.16, night)
      post.u.night.value = 0.64 * night
    }
  }
}

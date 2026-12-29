import * as T from 'three'
import { clamp, mix, random, smooth } from './course'
import { Paint, tau, noise, type XYZ } from './paint'
import type { MeadowPlay } from './meadowPlay'
import {
  baseHeight,
  breakaway,
  bridgeHalf,
  finishLine,
  snowBarrier,
  groundY,
  ramps,
  skyHeight,
  skyOffset,
  skyways,
  towerS,
  trackCenter
} from './starlightCourse'

const snow = 0xf6fbff,
  amber = 0xffbf53,
  pine = 0x724533,
  ice = 0x80eaff
const foot = (s: number, x: number, rise = 0): XYZ => {
  const cx = trackCenter(s) + x
  return [cx, groundY(s, cx) + rise, -s]
}
function star(p: Paint, x: number, y: number, z: number, scale: number, color: number) {
  p.add(new T.OctahedronGeometry(scale).scale(0.55, 1.54, 0.47).translate(x, y, z), color)
  p.add(new T.OctahedronGeometry(scale).scale(1.18, 0.38, 0.47).translate(x, y, z), color)
}

function highLanes(scene: T.Scene, mat: T.Material) {
  const glass = new T.MeshBasicMaterial({
    color: 0x8be8fb,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.57,
    depthWrite: false
  })
  const obstacle = new Paint()
  for (let j = -6; j <= 6; j++) {
    const pos = foot(snowBarrier, j * 1.2)
    obstacle.oval(pos, [1.73, 0.7 + 0.35 * Math.cos(j * 4), 1.95], snow, undefined, 9)
  }
  const bank = obstacle.draw(mat)
  scene.add(bank)
  const all = skyways.map((way, i) => {
    const group = new T.Group()
    scene.add(group)
    const p = new Paint()
    const len = way.end - way.start
    const deck = new T.PlaneGeometry(1, 1, 4, len)
    const v = deck.getAttribute('position')
    const at = (s: number, x: number, y: number): XYZ => [
      trackCenter(s) + skyOffset(i, s) + x,
      skyHeight(i, s) + y,
      -s
    ]
    const outer = Math.sign(way.offset)
    for (let n = 0; n <= len; n++) {
      const s = way.end - n
      for (let k = 0; k < 5; k++) v.setXYZ(5 * n + k, ...at(s, (k - 2) * 1.72, 0))
    }
    deck.computeVertexNormals()
    if (i === 0) p.add(deck, snow)
    else group.add(new T.Mesh(deck, glass))
    const colors = [0xd44a28, 0x4d91cb, 0xffbd3b, 0x21b696]
    for (let n = 0; n < len; n += 2) {
      const s = way.start + n
      for (const x of [-3.4, 3.4]) {
        const h = i === 0 ? -0.32 : -0.08
        const tint = i === 0 ? colors[Math.floor(n / 11) % 4] : i === 1 ? ice : 0x6ffad8
        p.pole(at(s, x, h), at(Math.min(s + 2, way.end), x, h), i === 0 ? 0.36 : 0.15, tint)
      }
      if (n % 6 === 0) {
        p.pole(at(s, -3.38, -0.12), at(s, 3.38, -0.12), 0.082, i === 0 ? pine : 0xbaffff)
        if (i === 0) {
          p.oval(at(s, 3.36, -0.64), [0.18, 0.29, 0.18], amber, undefined, 7)
          p.add(new T.ConeGeometry(0.17, 0.75, 6).rotateX(Math.PI).translate(...at(s - 1, 3.32, -0.67)), ice)
        }
      }
    }
    if (i === 0) {
      for (let n = 0; n < Math.floor(len / 13); n++) {
        const s = way.start + 7 + 13 * n
        // The cabins carry the overhanging eaves from outside the piste.
        const x = trackCenter(s) - 19.75,
          y = skyHeight(i, s) - 3.1
        p.box([x, y - 3.95, -s], [8.1, 8.2, 9.4], colors[n % 4], [-0.11, 0, 0])
        for (const side of [-1, 1]) {
          p.box([x + 2.3 * side, y + 0.96, -s], [5.45, 0.59, 11.4], pine, [-0.14, 0, -side * 0.43])
          p.box([x + 2.3 * side, y + 1.36, -s], [5.68, 0.66, 11.6], snow, [-0.14, 0, -side * 0.43])
        }
        for (let j = 0; j < 3; j++) {
          p.box([x + 4.1, y - 2, -s - 3 + j * 3], [0.2, 1.68, 1.68], amber)
          p.pole([x + 3.9, y - 4, -s - 3 + j * 3], at(s + 3 - j * 3, 1.3, -0.2), 0.16, pine)
        }
      }
    }
    group.add(p.draw(mat))
    const lights = way.nodes.map((s) => {
      const post = new Paint()
      const light = new Paint()
      const x = outer * 3.47
      if (i === 0) {
        post.pole([x, 0, 0], [x, 3.8, 0], 0.096, pine)
        post.pole([x, 3.8, 0], [0, 3.8, 0], 0.09, pine)
        for (const side of [-1, 0, 1]) {
          const h = 1.94 + 0.42 * Math.abs(side)
          light.pole([side * 0.68, 3.8, 0], [side * 0.68, h, 0], 0.028, amber)
          light.pole([side * 0.68, h, 0], [side * 0.68, h - 0.68, 0], 0.12, ice, 0.39)
          light.oval([side * 0.68, h - 0.73, 0], [0.13, 0.15, 0.13], amber)
        }
      } else {
        post.add(new T.TorusGeometry(3.32, 0.115, 6, 32).translate(0, 2.42, 0), i === 1 ? ice : 0x70ffcd)
        for (const sign of [-1, 1]) {
          post.pole([sign * 3.36, -0.1, 0], [sign * 3.36, 2.5, 0], 0.24, 0x3679ae, 0.096)
          post.oval([sign * 3.36, 2.48, 0], [0.32, 0.47, 0.32], amber)
        }
        star(light, 0, 2.47, 0, 0.87, amber)
      }
      const root = post.draw(mat),
        glint = light.draw(mat)
      root.add(glint)
      root.position.set(...at(s, 0, 0))
      group.add(root)
      return glint
    })
    return { group, lights }
  })
  return (m: MeadowPlay) => {
    const s = m.progressS
    const clear = m.director.trainLitAt
    bank.position.y = clear < 0 ? 0 : -1.42 * smooth(m.run.time - clear, 0, 0.51)
    bank.visible = clear < 0 || m.run.time - clear < 0.56
    all.forEach(({ group, lights }, i) => {
      group.visible = s > skyways[i].start - 210 && s < skyways[i].end + 88
      lights.forEach((item, j) => {
        const age = m.run.time - m.upperLights[i][j]
        item.scale.setScalar(m.upperLights[i][j] < 0 ? 1 : 1 - smooth(age, 0, 0.18))
      })
    })
  }
}

function thinBridge(scene: T.Scene, mat: T.Material) {
  const group = new T.Group()
  scene.add(group)
  const icework = new Paint()
  const { start, end, size, count } = breakaway
  const tiles = Array.from({ length: count }, (_, j) => {
    const s = start + j * size + size * 0.5
    const x = trackCenter(s),
      y = baseHeight(s)
    const p = new Paint(),
      flaws = new Paint()
    const slab = new T.PlaneGeometry(1, 1, 24, 4)
    const pos = slab.getAttribute('position')
    for (let n = 0; n < pos.count; n++) {
      const off = pos.getX(n) * 2 * bridgeHalf(s + pos.getY(n) * size)
      const dist = s + pos.getY(n) * size
      const pt = foot(dist, off)
      pos.setXYZ(n, pt[0] - x, pt[1] - y + 0.035, pt[2] + s)
    }
    slab.computeVertexNormals()
    p.add(slab, j % 2 ? 0x86cfe7 : 0x93dff5)
    for (const side of [-1, 1]) {
      icework.pole(
        foot(s - size * 0.5, side * bridgeHalf(s - size * 0.5)),
        foot(s + size * 0.5, side * bridgeHalf(s + size * 0.5)),
        0.25,
        snow
      )
      const tip = foot(s + size * 0.5, side * bridgeHalf(s + size * 0.5))
      icework.pole([tip[0], tip[1] - 0.24, tip[2]], [tip[0], tip[1] + 1.1, tip[2]], 0.12, 0x5483a3)
      icework.oval([tip[0], tip[1] + 1.11, tip[2]], [0.16, 0.21, 0.16], j % 3 ? ice : amber)
    }
    for (let k = -5; k <= 5; k++) {
      const u = (k * bridgeHalf(s)) / 6
      const f = (v: number, dz: number): XYZ => {
        const pt = foot(s + dz, v, 0.097)
        return [pt[0] - x, pt[1] - y, pt[2] + s]
      }
      flaws.pole(f(u, -2.4), f(u + 0.7, 0.46), 0.049, snow)
      flaws.pole(f(u + 0.7, 0.46), f(u - 0.25, 2.49), 0.044, ice)
      flaws.pole(f(u + 0.7, 0.46), f(u + 1.87, 1.45), 0.032, snow)
    }
    const mesh = p.draw(mat),
      cracks = flaws.draw(mat)
    mesh.position.set(x, y, -s)
    mesh.add(cracks)
    group.add(mesh)
    return { mesh, cracks, y }
  })
  group.add(icework.draw(mat))
  const cloud = new T.Mesh(
    new T.PlaneGeometry(64, end - start + 20, 8, 15).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      uniforms: { t: { value: 0 } },
      vertexShader: `varying vec2 p; void main(){ p=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 p; uniform float t;
    ${noise}
    void main(){
      vec2 drift=p*vec2(7.,14.)+t*vec2(.1,-.08);
      float a=brush(drift)*.58+brush(drift*2.6)*.29+brush(drift*6.4)*.13;
      gl_FragColor=vec4(mix(vec3(.34,.55,.81),vec3(.99,1.,1.),smoothstep(.16,.77,a)),.98);
    }`
    })
  )
  const mid = (start + end) / 2
  cloud.position.set(trackCenter(mid), baseHeight(mid) - 13, -mid)
  cloud.rotation.x = -0.14
  group.add(cloud)
  return (m: MeadowPlay, low: boolean) => {
    group.visible = m.progressS > start - 185 && m.progressS < end + 90
    if (!group.visible) return
    cloud.material.uniforms.t.value = low ? 0 : m.run.time
    for (let j = 0; j < count; j++) {
      const { mesh, cracks, y } = tiles[j]
      const dt = m.run.time - m.crackedAt[j]
      cracks.visible = dt > -0.59
      mesh.visible = dt < 1.06
      mesh.position.y = y - 13 * Math.max(0, dt) ** 2
      mesh.rotation.z = low ? 0 : (j % 2 ? 1 : -1) * Math.max(dt, 0) * 0.66
    }
  }
}

function lakeRings(scene: T.Scene, mat: T.Material) {
  const p = new Paint()
  for (const r of ramps) {
    const [x, y, z] = foot(r.s, r.offset)
    p.add(new T.TorusGeometry(3.25, 0.145, 7, 36).translate(x, y + 2.6, z), amber)
    for (let j = 0; j < 5; j++) {
      const a = 0.35 + 0.61 * j
      star(p, x + 3.23 * Math.cos(a), y + 2.6 + 3.23 * Math.sin(a), z, 0.44, ice)
    }
  }
  scene.add(p.draw(mat))
}

function owls(scene: T.Scene, mat: T.Material) {
  const p = new Paint(),
    wing = new Paint()
  p.oval([0, 0, 0], [0.33, 0.32, 0.66], snow)
  p.oval([0, 0.16, -0.48], [0.39, 0.35, 0.31], 0xe6fbff)
  wing.oval([0.68, 0, 0], [0.84, 0.1, 0.4], snow, [0, 0.17, 0])
  for (let j = 0; j < 5; j++)
    wing.oval(
      [1.33 + 0.067 * j, 0, j * 0.14 - 0.27],
      [0.61 - 0.05 * j, 0.066, 0.095],
      j % 2 ? 0x6584ad : snow,
      [0, -0.33, 0]
    )
  for (const sign of [-1, 1]) {
    p.oval([sign * 0.152, 0.19, -0.762], [0.064, 0.082, 0.066], amber)
  }
  wing.oval([1.73, 0.022, -0.06], [0.25, 0.043, 0.087], 0xffd575)
  const birds = [-1, 1].map((side) => {
    const body = p.draw(mat),
      left = wing.draw(mat),
      right = wing.draw(mat)
    left.scale.x = -1
    body.add(left, right)
    scene.add(body)
    return { body, left, right, side }
  })
  return (m: MeadowPlay, low: boolean) => {
    const u = clamp((m.progressS - m.director.owlS) / 108, 0, 1)
    for (const { body, left, right, side } of birds) {
      body.visible = u > 0 && u < 1
      if (!body.visible) continue
      const clock = Math.abs(m.director.owlS - towerS) < 24
      const depart = clock ? smooth(u, 0, 0.255) : 1
      const s = mix(towerS, m.progressS + 8 + side * 2.47, depart)
      const spread = clock ? 4.35 + 11 * smooth(u, 0.53, 1) : 3.1 + 15 * (1 - Math.sin(u * Math.PI))
      const x = mix(trackCenter(towerS) - 21.8 + side * 0.8, trackCenter(s) + side * spread, depart)
      const level = clock
        ? mix((m.xiao.y + m.chuan.y) / 2 + 1.3, baseHeight(s) + 6.2, smooth(u, 0.48, 1))
        : baseHeight(s) + 3.1 + 10 * (1 - Math.sin(u * Math.PI))
      const y = mix(baseHeight(towerS) + 21.3, level, depart)
      body.position.set(x, y, -s)
      body.scale.setScalar(clock ? 1.17 : 1)
      body.rotation.z = side * 0.35 * Math.cos(Math.PI * u)
      left.rotation.z = -(right.rotation.z = low ? 0.1 : 0.38 * Math.sin(m.run.time * 9))
    }
  }
}

function camp(scene: T.Scene, mat: T.Material) {
  const p = new Paint(),
    lantern = new Paint()
  const s = finishLine + 31,
    [x, y, z] = foot(s, 0)
  for (let j = 0; j < 10; j++) {
    const a = (tau * j) / 10
    p.oval([x + 2.25 * Math.sin(a), y + 0.1, z + 2.25 * Math.cos(a)], [0.76, 0.41, 0.69], 0x756568)
    p.pole([x + 1.42 * Math.sin(a), y, z + 1.42 * Math.cos(a)], [x, y + 1.9, z], 0.28, pine)
  }
  scene.add(p.draw(mat))
  const glow = new Paint()
  glow.contour(
    [
      [0, 0.71, 0.54],
      [0.52, 0.81, 0.79],
      [1.4, 0.53, 0.52],
      [2.05, 0.24, 0.25],
      [2.36, 0.01, 0.01]
    ],
    0xff8421,
    9
  )
  glow.oval([0, 0.6, 0.38], [0.61, 0.88, 0.54], 0xffd866, undefined, 8)
  const fire = new T.InstancedMesh(glow.geometry(), mat, 11)
  const pool = new T.Mesh(
    new T.PlaneGeometry(18, 18).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;void main(){float r=length(p-.5);gl_FragColor=vec4(1.,.41,.064,.81*(1.-smoothstep(.02,.5,r)));}`
    })
  )
  pool.position.set(x, y + 0.28, z)
  pool.rotation.x = -0.13
  scene.add(pool)
  lantern.pole([0, 0, 0], [0, 0.96, 0], 0.244, 0xff993b, 0.41, 8)
  lantern.oval([0, 1, 0], [0.41, 0.19, 0.41], 0xffcf66, undefined, 8)
  lantern.oval([0, 0, 0], [0.236, 0.16, 0.236], 0xffeb81, undefined, 8)
  const lamps = new T.InstancedMesh(lantern.geometry(), mat, 60),
    rnd = random(932)
  const layout = Array.from({ length: 60 }, () => [
    rnd() * 78 - 39,
    rnd() * 25,
    rnd() * 40,
    1.2 + rnd() * 2.5
  ])
  const tmp = new T.Object3D()
  fire.frustumCulled = lamps.frustumCulled = false
  scene.add(fire, lamps)
  return (m: MeadowPlay, low: boolean) => {
    const t = m.run.time
    fire.visible = m.progressS > finishLine - 165
    lamps.visible = m.finished
    if (fire.visible) {
      for (let j = 0; j < 11; j++) {
        const a = (j * tau) / 11
        tmp.position.set(x + Math.sin(a) * 0.88, y + 0.71, z + Math.cos(a) * 0.88)
        tmp.rotation.z = 0.16 * Math.sin(a + t * 2)
        tmp.scale.set(0.73, 0.55 + 0.54 * Math.sin(j * 13.4 + (low ? 0 : t * 6)) ** 2, 0.74)
        tmp.updateMatrix()
        fire.setMatrixAt(j, tmp.matrix)
      }
      fire.instanceMatrix.needsUpdate = true
    }
    if (!lamps.visible) return
    tmp.scale.setScalar(1.24)
    lamps.count = m.director.lanterns
    for (let j = 0; j < lamps.count; j++) {
      const [dx, h, dz, speed] = layout[j]
      const age = m.run.time - m.finishedAt
      tmp.position.set(
        x + dx + Math.sin(t * 0.55 + j),
        y + ((h + age * speed) % 36) * smooth(age, 0, 5.8),
        z - 1 - dz
      )
      tmp.rotation.z = 0.13 * Math.sin(t * 0.69 + j)
      tmp.updateMatrix()
      lamps.setMatrixAt(j, tmp.matrix)
    }
    lamps.instanceMatrix.needsUpdate = true
  }
}

export function starlightSet(scene: T.Scene, mat: T.Material) {
  const lanes = highLanes(scene, mat),
    bridge = thinBridge(scene, mat),
    birds = owls(scene, mat),
    fire = camp(scene, mat)
  lakeRings(scene, mat)
  return (m: MeadowPlay, low: boolean) => {
    lanes(m)
    bridge(m, low)
    birds(m, low)
    fire(m, low)
  }
}

// Six soft drifts, two body doubles and the strips a skier drops for a
// friend below. Their geometry is allocated once, alongside the scenery.
export function movingProps(scene: T.Scene, mat: T.Material, m: MeadowPlay, snowman: T.Mesh) {
  const rnd = random(520)
  const powder = new Paint()
  powder.oval([0, 0, 0], [1.55, 1.6, 1.55], 0xeaf9ff, undefined, 20)
  for (let i = 0; i < 48; i++) {
    const a = tau * rnd(),
      b = Math.acos(2 * rnd() - 1),
      r = 1.29
    powder.oval(
      [r * Math.sin(a) * Math.sin(b), r * Math.cos(b), r * Math.cos(a) * Math.sin(b)],
      [0.26 + rnd() * 0.29, 0.34, 0.31],
      i % 3 ? 0xe5f5ff : 0xc6e1f7,
      undefined,
      7
    )
  }
  const balls = new T.InstancedMesh(powder.geometry(), mat, m.rollers.length)
  balls.frustumCulled = false
  scene.add(balls)
  const tmp = new T.Object3D()
  const doubles = m.pair.map((f) => {
    const root = new T.Group(),
      snowball = new T.Mesh(balls.geometry, mat)
    const color = f.side > 0 ? 0x2056ac : 0xff7827
    const stand = snowman.clone()
    stand.rotation.y = 0.36 * f.side
    const scarf = new Paint()
    scarf.oval([0, 1.68, 0], [0.5, 0.16, 0.5], color)
    scarf.box([0.32, 1.53, 0.62], [0.29, 0.083, 1.17], color, [0.34, 0, -0.33])
    stand.add(scarf.draw(mat))
    const skis = [-1, 1].map((side) => {
      const leg = new Paint()
      leg.pole([0, 1, 0], [0, 1.91, 0], 0.169, 0x202840, 0.115)
      leg.box([0, 1.95, 0], [0.29, 0.31, 0.53], 0x40342f)
      leg.box([0, 2.12, 0], [0.28, 0.089, 2.36], color)
      leg.box([0, 2.13, -0.81], [0.29, 0.101, 0.15], 0xffe5a0)
      const mesh = leg.draw(mat)
      mesh.position.x = side * 0.36
      mesh.rotation.z = side * 0.25
      root.add(mesh)
      return mesh
    })
    root.add(snowball)
    scene.add(root, stand)
    return { root, snowball, stand, skis, f }
  })
  const iceTracks = m.golden.map((strip) => {
    const g = new T.PlaneGeometry(1, 1, 2, 15)
    const mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        uniforms: { pulse: { value: 0 }, wide: { value: 0 } },
        vertexShader: `varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 p;uniform float pulse,wide;
      void main(){
        float edge=smoothstep(0.,.15,min(p.x,1.-p.x))*smoothstep(0.,.16,min(p.y,1.-p.y));
        vec3 c=mix(vec3(1.,.71,.14),vec3(.22,1.,.85),wide);
        float streak=pow(.5+.5*sin(p.x*41.3+sin(p.y*5.+pulse)),5.);
        gl_FragColor=vec4(c+vec3(.39)*streak,edge*(.68+.29*streak));
      }`
      })
    )
    mesh.frustumCulled = false
    mesh.visible = false
    scene.add(mesh)
    return { mesh, strip, start: -1 }
  })
  return (low: boolean) => {
    const t = m.run.time
    let n = 0
    for (const ball of m.rollers) {
      if (ball.consumed || Math.abs(m.progressS - ball.s) > 160) continue
      tmp.position.set(...foot(ball.s, ball.offset, 1.52))
      tmp.rotation.x = low ? 0 : -ball.angle
      tmp.updateMatrix()
      balls.setMatrixAt(n++, tmp.matrix)
    }
    balls.count = n
    balls.instanceMatrix.needsUpdate = true
    for (const { f, root, stand, skis, snowball } of doubles) {
      const p = t - f.stateAt
      root.visible = f.state === 'snowball'
      stand.visible = f.state === 'snowman'
      if (!f.wrapped) continue
      const scale = 0.28 + 0.72 * smooth(p, 0, 0.15)
      stand.scale.setScalar(scale)
      stand.position.set(f.x, f.y, f.z)
      root.position.set(f.x, f.y + 1.48 * scale, f.z)
      root.scale.setScalar(scale)
      snowball.rotation.x = low ? 0 : -p * 9.8
      root.rotation.z = low ? 0 : 0.53 * Math.sin(p * 6.6)
      root.rotation.x = low ? 0.31 : 0.58 * Math.cos(p * 5)
      skis[0].rotation.x = 0.66 + 0.43 * Math.sin(t * 19)
      skis[1].rotation.x = -0.64 + 0.47 * Math.sin(t * 21)
    }
    for (const entry of iceTracks) {
      const { strip, mesh } = entry
      mesh.visible = strip.at >= 0 && Math.abs(m.progressS - strip.s) < 98
      if (!mesh.visible) continue
      mesh.material.uniforms.pulse.value = low ? 0 : t * 5
      if (entry.start === strip.at) continue
      entry.start = strip.at
      mesh.material.uniforms.wide.value = +strip.wide
      const v = mesh.geometry.getAttribute('position')
      for (let j = 0; j <= 15; j++) {
        const s = strip.s + (j * 29) / 15
        for (let k = 0; k < 3; k++)
          v.setXYZ(j * 3 + k, ...foot(s, strip.offset + (k - 1) * (strip.wide ? 7 : 3.6), 0.19))
      }
      v.needsUpdate = true
    }
  }
}

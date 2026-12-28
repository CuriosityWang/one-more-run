import * as T from 'three'
import { Paint, type XYZ } from './paint'
import { random, smooth } from './course'
import { floorY, ravine } from './snowPark'
import type { MeadowPlay } from './meadowPlay'
import { snowLine } from './avalanche'

export function snowSlide(scene: T.Scene, mat: T.Material, model: MeadowPlay) {
  const rng = random(35196)
  const edge = new Paint(),
    seams = new Paint()
  const { entry, crest, half, x: center } = ravine
  const post = (x: number, z: number, h: number, side: number) => {
    const y = floorY(x, z)
    edge.pole([x, y - 0.2, z], [x, y + h, z], 0.095, 0x623b2e, 0.072)
    edge.oval([x, y + h, z], [0.16, 0.13, 0.16], 0xfffcf6)
    for (let j = 0; j < 3; j++)
      edge.box(
        [x + side * (0.26 + j * 0.45), y + h - 0.51 - j * 0.044, z + 0.04 * j],
        [0.5, 0.72 - 0.115 * j, 0.044],
        j === 1 ? 0xffd570 : 0xc74c32,
        [0, 0.09, 0.1 * side]
      )
  }
  for (const side of [-1, 1]) {
    post(center + side * 11, -entry, 4.4, side)
    post(33, -3 + side * 10, 3.1, -1)
    for (let i = 0; i < 21; i++) {
      const s = entry + 4.8 * i
      const x = center + side * (half + 1.6 + rng())
      edge.oval(
        [x, floorY(x, -s), -s],
        [1.08, 0.24 + 0.42 * rng(), 2.3],
        i % 2 ? 0xc5daef : 0xf7faff,
        [0.15, 0, 0],
        6
      )
    }
    // A split in the overhanging bank and a hairline across the saddle.
    let previous: XYZ | undefined
    for (let j = 0; j <= 46; j++) {
      const s = entry - 19 + j * 0.92,
        x = center + side * (8.7 + 0.74 * Math.sin(j / 3) + 0.67 * rng())
      const y = floorY(x, -s)
      const here: XYZ = [x, y + 0.022, -s]
      if (previous) seams.pole(previous, here, 0.066 + 0.09 * rng(), 0x6886a3, 0.034, 5)
      previous = here
    }
  }
  for (let j = 0; j < 12; j++) {
    const u = j / 11
    const x = center - half + 2 * half * u,
      z = -crest + 0.54 * Math.sin(j * 0.59)
    if (Math.abs(x - center) > 7.6)
      edge.oval([x, floorY(x, z) - 0.29, z], [1.6, 0.65 + rng() * 0.45, 1.1], 0xe7f3ff, [0.12, 0.02, 0], 6)
  }
  for (const s of [crest + 1.1, entry + 1.32]) {
    let previous: XYZ | undefined
    for (let i = 0; i <= 42; i++) {
      const x = center - half + (2 * half * i) / 42,
        z = -s + 0.82 * Math.sin(i * 0.48) + rng() * 0.53
      const here: XYZ = [x, floorY(x, z) + 0.04, z]
      if (previous) seams.pole(previous, here, 0.051, 0x3d627b, 0.072, 5)
      previous = here
    }
  }
  const bank = edge.draw(mat)
  const cracks = seams.draw(mat)
  const n = 210
  const foam = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), mat, n)
  foam.frustumCulled = false
  const dot = new T.Object3D()
  const density = Array.from({ length: n }, () => [rng(), rng(), rng(), rng()])
  const count = 410
  const flakes = new T.BufferGeometry()
  const coords = new T.BufferAttribute(new Float32Array(3 * count), 3)
  const size = new T.BufferAttribute(new Float32Array(count), 1)
  flakes.setAttribute('position', coords)
  flakes.setAttribute('r', size)
  const powder = new T.Points(
    flakes,
    new T.ShaderMaterial({
      uniforms: { px: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float r;uniform float px;varying float fade;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.0);fade=smoothstep(1.9,5.5,-p.z);
      gl_Position=projectionMatrix*p;gl_PointSize=clamp(px*r/max(1.,-p.z),0.,180.);}`,
      fragmentShader: `varying float fade;
      void main(){float fog=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(.86,.94,1.,fog*fade*.7);}`
    })
  )
  const mist = Array.from({ length: count }, () => [rng(), rng(), rng(), rng()])
  powder.frustumCulled = false
  scene.add(bank, cracks, foam, powder)
  return (height: number) => {
    const { slide, run, chuan } = model
    const t = run.time,
      level = slide.level(t)
    bank.visible = cracks.visible = model.options.rescue && chuan.s < 215
    // The bank continues to travel after the pair leave the channel,
    // then settles at the run-out while the loose powder disperses.
    const time = t - slide.started
    const flowing = smooth(time, 0.13, 0.84) * (1 - smooth(time, 7.65, 9.1))
    const visible = slide.started >= 0 && chuan.s < 266 && model.options.rescue
    foam.visible = visible && time > 0.13
    powder.visible = foam.visible && flowing > 0.003
    if (!foam.visible) return
    // At the rumble, the seam opens before the rolling snow arrives.
    cracks.position.y = 0.046 * level * (1 + Math.sin(16 * t))
    const s = snowLine(time)
    const snowX = (u: number) => center + half * u
    const snowS = (u: number) => s + flowing * (13 * u * u - 0.72 * Math.sin(u * 6 + t * 4))
    const motion = smooth(t - slide.started, 0.21, 1)
    const settled = smooth(time, 7.61, 9.1)
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = density[i]
      const u = 2 * a - 1
      const x = snowX(u),
        z = -snowS(u) + 7 * b - 0.45
      const r = (0.24 + 1.3 * d) * (0.71 + 0.58 * b)
      const clear = 0.12 + 0.88 * smooth(Math.abs(x - chuan.x), 1.45, 5.35)
      const banks = 0.22 + 0.78 * Math.abs(u)
      const y = floorY(x, z) + clear * flowing * motion * (banks * 0.9 + 0.21 * Math.sin(t * 9 + 14 * c))
      dot.position.set(x, y - 0.18, z)
      dot.scale
        .set(1.35 * r, r * clear * 1.19, r)
        .multiplyScalar(flowing + settled * smooth(Math.abs(u), 0.58, 0.94) * 0.69)
      dot.rotation.set(-Math.min(time, 8.5) * 2.34 - 2 * a, b, c)
      dot.updateMatrix()
      foam.setMatrixAt(i, dot.matrix)
    }
    foam.instanceMatrix.needsUpdate = true
    if (!powder.visible) return
    powder.material.uniforms.px.value = height
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = mist[i]
      const u = a * 2 - 1,
        age = (b + 0.91 * t) % 1
      const x = snowX(u) + age * 1.4
      const wing = smooth(Math.abs(u), 0.36, 0.78)
      const z = -snowS(u) + 1 - 6.8 * age - 1.7 * d - wing * (12 * c + age * 14)
      const clear = 0.25 + 0.75 * smooth(Math.abs(x - chuan.x), 1.5, 5)
      const y = floorY(x, z) + clear * (0.56 + age * (1 - age) * (2 + 10 * c + 7 * wing))
      coords.setXYZ(i, x, y, z)
      size.setX(i, flowing * clear * motion * (1 - age) * (0.14 + 3.2 * d * d + wing * 1.7))
    }
    coords.needsUpdate = size.needsUpdate = true
  }
}

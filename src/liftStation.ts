import * as T from 'three'
import { random, smooth } from './course'
import { Paint, noise, type XYZ } from './paint'
import { chalet, gondola } from './valley'
import { sectionLength, stationMetres, type ZenPlay } from './zenCourse'

const red = 0xd6341c,
  cream = 0xfff9d8,
  steel = 0x34465b

// Broken ridgelines, one shaded and one sunlit face per spur. The summit
// seen above the flags uses the same silhouette as the one beside the lift.
export function peak(painting: T.Texture) {
  const rng = random(68)
  const g = new T.PlaneGeometry(1, 1, 106, 28)
  const points = g.getAttribute('position')
  for (let i = 0; i <= 106; i++) {
    const x = (i - 53) / 53
    const h =
      0.948 - Math.abs(x + 0.07) * 0.87 + 0.054 * Math.sin(18 * x) + 0.023 * Math.sin(31 * x) + 0.027 * rng()
    const ridge = 0.33 * Math.sin(25 * x) + 0.15 * Math.sin(49 * x)
    for (let j = 0; j <= 28; j++) {
      const v = j / 28
      points.setXYZ(
        i + 107 * j,
        (0.83 + 0.54 * v) * x - 0.15 * v + 0.009 * rng(),
        h * (1 - v) - 0.37 * v + 0.018 * v * rng(),
        0.86 * v + (0.08 + 0.49 * v) * ridge + 0.016 * rng()
      )
    }
  }
  g.computeVertexNormals()
  const normals = g.getAttribute('normal')
  const colours = new T.BufferAttribute(new Float32Array(normals.count * 3), 3)
  for (let i = 0; i < normals.count; i++) {
    const light = normals.getY(i) * 0.87 - normals.getX(i) * 0.52
    const c = light > 0.69 ? [0.97, 0.937, 0.88] : light > 0.13 ? [0.64, 0.738, 0.84] : [0.34, 0.455, 0.61]
    colours.setXYZ(i, c[0], c[1], c[2])
  }
  g.setAttribute('color', colours)
  return new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      uniforms: { opacity: { value: 1 }, mountain: { value: painting } },
      vertexColors: true,
      vertexShader: `varying vec3 tint; varying vec3 pos;
      void main(){
        pos=position; float haze=1.-smoothstep(.01,.8,position.y);
        tint=mix(color,vec3(.895,.917,.965),.89*haze);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `varying vec3 tint; varying vec3 pos; uniform float opacity; uniform sampler2D mountain;
      ${noise}
      void main(){
        vec2 p=pos.xy+vec2(.32,.12)*pos.z;
        float bands=brush(p*vec2(36.,9.)+brush(p*21.)*3.);
        float ice=brush(p*62.)+brush(p*24.)*.41;
        float rock=smoothstep(.39,.74,bands-.32*ice)*smoothstep(.06,.52,pos.y);
        vec3 c=mix(tint,vec3(.39,.496,.625),rock*.45);
        vec2 slopeUv=vec2(.47+pos.x*.303+.11*pos.z,.147+.556*pos.y+.134*pos.z);
        vec4 icefield=texture2D(mountain,slopeUv);
        c=mix(c,icefield.rgb,.48*icefield.a);
        gl_FragColor=vec4(c+.074*(ice-.71),opacity*smoothstep(-.23,.15,pos.y));
      }`
    })
  )
}

function sign() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 116
  const ink = canvas.getContext('2d')!
  ink.fillStyle = '#fff6d8'
  ink.fillRect(0, 0, 512, 116)
  ink.fillStyle = '#be3922'
  ink.fillRect(6, 6, 500, 104)
  ink.fillStyle = '#fffcde'
  ink.font = '800 77px Pines, serif'
  ink.fillText('缆 车 站', 161, 83)
  ink.lineWidth = 7
  ink.strokeStyle = '#fffcde'
  ink.lineJoin = 'round'
  ink.beginPath()
  ink.moveTo(28, 39)
  ink.lineTo(136, 19)
  ink.moveTo(83, 30)
  ink.lineTo(83, 51)
  ink.roundRect(50, 51, 66, 43, 10)
  ink.moveTo(51, 77)
  ink.lineTo(115, 77)
  ink.moveTo(83, 51)
  ink.lineTo(83, 77)
  ink.stroke()
  return new T.Mesh(
    new T.PlaneGeometry(10, 2.27),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas) })
  )
}

export function liftStation(scene: T.Scene, mat: T.Material, m: ZenPlay, painting: T.Texture) {
  const lodge = new T.Group()
  const hut = new T.Mesh(chalet(true), mat)
  hut.position.set(5.6, 0.3, 0)
  hut.rotation.y = -0.28
  hut.scale.setScalar(1.46)
  const frame = new Paint()
  // Overhang the boarding lane. There is no support across the free trail.
  for (const z of [-3, 3]) {
    frame.pole([0, -3, z], [0, 8.9, z], 0.34, steel)
    frame.pole([0, 4.4, z], [-4.3, 8.5, z], 0.22, steel)
    frame.box([-4.5, 8.5, z], [10.7, 0.44, 0.38], steel)
  }
  frame.box([-4.3, 8.95, 0], [11.3, 0.56, 8.7], red)
  frame.box([-4.3, 9.35, 0], [11.5, 0.36, 8.9], 0xfefaff)
  for (let j = 0; j < 11; j++) frame.oval([-9.2 + j, 8.38, 4.1], [0.145, 0.19, 0.14], 0xffbc41)
  const board = sign()
  board.position.set(-4.4, 7.03, 4.4)
  const at = (u: number, lane: number): XYZ => [
    -4.8 + 100 * u + lane,
    9.34 + 86 * u - 4.5 * Math.sin(u * Math.PI),
    -198 * u
  ]
  const car = gondola()
  const cabins = [0, 1, 2, 3].map(() => new T.Mesh(car, mat))
  for (const lane of [-3, 3]) {
    for (let i = 0; i < 20; i++) frame.pole(at(i / 20, lane), at((i + 1) / 20, lane), 0.095, steel)
  }
  const summit = peak(painting)
  summit.scale.set(194, 127, 149)
  summit.position.set(107, -19, -221)
  const top = hut.clone()
  top.position.set(95, 88, -198)
  top.scale.setScalar(1.65)
  frame.box([95, 86, -201], [19, 4, 18], 0x687b91)
  frame.box([95, 88, -201], [20, 1.1, 18.4], 0xfffaff)
  for (const x of [92, 98]) frame.pole([x, 86, -198], [x, 95.45, -198], 0.41, steel)
  lodge.add(top)
  lodge.add(hut, frame.draw(mat), board, ...cabins, summit)
  scene.add(lodge)
  const pennant = new Paint()
  pennant.pole([0, -0.36, 0], [0, 3.82, 0], 0.063, steel)
  pennant.box([-0.93, 3.04, 0], [1.92, 1.42, 0.051], red)
  for (const side of [-1, 1])
    pennant.box([-0.88, 3.04 + 0.2 * side, 0.033], [0.77, 0.16, 0.044], cream, [0, 0, -0.58 * side])
  const flags = new T.InstancedMesh(pennant.geometry(), mat, 8)
  flags.frustumCulled = false
  const transform = new T.Object3D()
  scene.add(flags)
  return (time: number) => {
    const c = m.course,
      gate = m.station,
      d = gate - m.progressS
    const x = c.center(gate) + c.width(gate) + 1.45
    lodge.position.set(x, c.height(gate) - m.originY, m.origin - gate)
    // Fade the mountain itself into the existing panorama between stations.
    summit.material.uniforms.opacity.value =
      0.94 * smooth(d, stationMetres - sectionLength + 1, 0) * (1 - smooth(d, 303, 472))
    summit.visible = summit.material.uniforms.opacity.value > 0
    lodge.visible = summit.visible || (d < 290 && d > -64)
    if (lodge.visible) {
      for (let j = 0; j < cabins.length; j++) {
        const lane = j % 2 ? 3 : -3
        const progress = ((j < 2 ? 0.12 : 0.62) + time * 0.058) % 1
        const u = lane < 0 ? progress : 1 - progress
        const p = at(u, lane)
        cabins[j].position.set(p[0], p[1] - 3.5, p[2])
        cabins[j].scale.setScalar(1.25 * smooth(u, 0, 0.05))
        cabins[j].rotation.y = -0.54
      }
    }
    flags.visible = d < 230 && d > -50
    if (!flags.visible) return
    for (let j = 0; j < flags.count; j++) {
      const s = gate - 33 - j * 12
      transform.position.set(c.center(s) + c.width(s) + 1.7, c.height(s) - m.originY, m.origin - s)
      transform.rotation.y = Math.sin(time * 1.7 + j) * 0.15
      transform.updateMatrix()
      flags.setMatrixAt(j, transform.matrix)
    }
    flags.instanceMatrix.needsUpdate = true
  }
}

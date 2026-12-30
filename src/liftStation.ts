import * as T from 'three'
import { random, smooth } from './course'
import {
  cabinScale,
  circuit,
  deck,
  gondolaAt,
  liftYaw,
  shoulder,
  span,
  terminalX,
  terminalZ,
  wheelRadius,
  wireHeight
} from './liftPath'
import { stationRidge } from './stationRidge'
import { enamel, Paint, noise, type XYZ } from './paint'
import { chalet, gondola } from './valley'
import type { ZenPlay } from './zenCourse'

const red = 0xd6341c,
  cream = 0xfff9d8,
  steel = 0x34465b

// Remote spurs behind the chair, outside the skiable valley.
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
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), transparent: true })
  )
}

function liftMachinery(house: T.BufferGeometry, fade: { value: number }) {
  const line = new T.Group()
  const rig = new Paint()
  const contrast = new T.ShaderMaterial({
    transparent: true,
    vertexColors: true,
    uniforms: { fade },
    vertexShader: `varying vec3 hue; varying float haze;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float shade=dot(normalize(mat3(modelMatrix)*normal),normalize(vec3(-.85,.44,.4)));
        hue=color*mix(vec3(.64,.73,.88),vec3(1.1,1.,.93),smoothstep(-.5,.4,shade));
        haze=smoothstep(100.,360.,length(v.xyz))*.39;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `uniform float fade;varying vec3 hue;varying float haze;
      void main(){gl_FragColor=vec4(mix(hue,vec3(.68,.75,.83),haze),fade);}`
  })
  const car = gondola()
  const cabins = Array.from({ length: 4 }, () => {
    const cabin = new T.Mesh(car, contrast)
    cabin.scale.setScalar(cabinScale)
    return cabin
  })
  const wire = (s: number, x: number): XYZ => [x, wireHeight(s), -s]
  for (const lane of [0, 2 * wheelRadius]) {
    for (let i = 0; i < span; i += 2) {
      const width = 0.068 + 0.133 * smooth(i, 0, 62)
      rig.pole(wire(i, lane), wire(i + 2, lane), width, 0x233544)
    }
  }
  // Thin rims with open spokes keep the skyline visible above the sign.
  const wheel = new Paint()
  for (const [height, radius, colour] of [
    [0, 0.17, steel],
    [0.24, 0.159, red],
    [0.38, 0.056, cream]
  ]) {
    wheel.add(
      new T.TorusGeometry(wheelRadius, radius, 7, 40).rotateX(Math.PI / 2).translate(0, height, 0),
      colour
    )
  }
  wheel.pole([0, -0.42, 0], [0, 0.44, 0], 0.88, red, 0.77, 20)
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5
    wheel.pole([0, 0.13, 0], [wheelRadius * Math.cos(a), 0.13, wheelRadius * Math.sin(a)], 0.095, steel)
  }
  const wheelGeometry = wheel.geometry()
  const pulleys: T.Mesh[] = []

  for (const u of [0, span]) {
    const y = wireHeight(u)
    const base = u ? deck - 0.1 : 9.28
    rig.pole([wheelRadius, base, -u], [wheelRadius, y, -u], 0.61, steel, 0.44, 12)
    rig.pole([wheelRadius, base, -u], [wheelRadius, base + 0.54, -u], 1.27, steel, 0.95, 12)
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI * 0.5
      rig.pole(
        [wheelRadius + 1.67 * Math.cos(angle), base, -u + 1.67 * Math.sin(angle)],
        [wheelRadius, y - 0.87, -u],
        0.16,
        steel
      )
    }
    const rotor = new T.Mesh(wheelGeometry, contrast)
    rotor.position.set(wheelRadius, y, -u)
    pulleys.push(rotor)
  }
  const mid = span / 2
  const h = wireHeight(mid)
  rig.pole(
    [wheelRadius, shoulder(wheelRadius, mid) - 2, -mid],
    [wheelRadius, h + 0.31, -mid],
    0.66,
    steel,
    0.47
  )
  rig.box([wheelRadius, h + 0.28, -mid], [11, 0.64, 0.85], red)
  rig.box([wheelRadius, h + 0.72, -mid], [11.2, 0.26, 0.96], 0xfffaf2)
  for (const x of [0, 2 * wheelRadius])
    rig.pole([wheelRadius, h - 2.6, -mid], [x, h + 0.17, -mid], 0.17, steel)
  const top = new T.Mesh(house, contrast)
  top.position.set(16.4, deck + 0.41, -span - 8.4)
  top.rotation.y = 0.21
  top.scale.setScalar(1.48)
  const structure = rig.draw(contrast)
  line.add(structure, top, ...pulleys, ...cabins)
  for (const component of line.children) component.renderOrder = -8.5
  function move(time: number) {
    const travel = time * 7.54
    for (const rotor of pulleys) rotor.rotation.y = -travel / wheelRadius
    for (let i = 0; i < cabins.length; i++) {
      const car = cabins[i]
      const { x, y, s, yaw } = gondolaAt(16 + travel + (i * circuit) / cabins.length)
      car.position.set(x, y, -s)
      car.rotation.y = yaw
    }
  }
  return { line, move }
}

export function liftStation(
  scene: T.Scene,
  mat: T.Material,
  m: ZenPlay,
  painting: T.Texture,
  trees: T.Texture
) {
  const lodge = new T.Group()
  const lodgePaint = enamel()
  lodgePaint.transparent = true
  const hut = new T.Mesh(chalet(true), lodgePaint)
  hut.position.set(5.6, 0.72, 0)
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
  const ridge = stationRidge(painting, trees)
  const { line, move } = liftMachinery(hut.geometry, lodgePaint.uniforms.visibility)
  const flank = ridge.group
  flank.position.set(terminalX, 0, terminalZ)
  flank.rotation.y = liftYaw
  flank.add(line)
  const platform = new T.Group()
  platform.add(hut, frame.draw(lodgePaint), board)
  for (const component of platform.children) component.renderOrder = -8.4
  lodge.add(platform, flank)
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
    ridge.fog.value = -0.35 + 1.35 * smooth(d, 492, 281) * smooth(d, -79, -34)
    ridge.fade.value = smooth(d, 358, 209) * smooth(d, -49, -19)
    ridge.day.value = m.daylight
    ridge.gold.value = smooth(m.morningTime, 7, 14) * (1 - m.daylight)
    // The whole cable line appears only once the hillside can carry it.
    lodge.visible = ridge.fog.value > -0.35
    const opacity = smooth(d, 260, 164) * smooth(d, -54, -29)
    lodgePaint.uniforms.visibility.value = board.material.opacity = opacity
    line.visible = platform.visible = opacity > 0
    if (line.visible) move(time)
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

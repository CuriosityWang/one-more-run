import * as T from 'three'
import { clamp, random, smooth } from './course'
import { cable, chairPose, deck, inlet, snowline, span } from './liftPath'
import { Paint, noise, type XYZ } from './paint'
import { chalet, gondola, landscape } from './valley'
import { buildForest } from './starlightScenery'
import type { skier } from './skier'
import { Run } from './race'
import { summitTime, type ZenPlay } from './zenCourse'
import { sunrise } from './sunrise'

const iron = 0x354858,
  vermilion = 0xcc361f,
  vanilla = 0xffedc8
export function liftTerrain() {
  const ground = new T.PlaneGeometry(476, 428, 180, 176).rotateX(-Math.PI / 2).translate(0, 0, -14)
  const points = ground.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i),
      z = points.getZ(i)
    points.setY(i, snowline(x, z))
  }
  ground.computeVertexNormals()
  return ground
}

function valley(scene: T.Scene, mat: T.Material, atlas: T.Texture) {
  const rnd = random(350036)
  const ground = liftTerrain()
  const landing = { value: 0 }
  const snow = new T.ShaderMaterial({
    uniforms: { landing },
    vertexShader: `varying vec3 p,n;
      void main(){p=position;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 p,n;
      uniform float landing;
      ${noise}
      float contact(vec2 v) {
        float skate=length(v*vec2(1.62,.68));
        vec2 axis=vec2(1.,.35);
        float u=clamp(-dot(v,axis)/dot(axis,axis),0.,3.);
        float body=length(v+axis*u);
        return .27*(1.-smoothstep(.06,1.,skate))+.22*(1.-smoothstep(.17,.59,body))*(1.-.21*u);
      }
      void main(){
        vec2 uv=p.xz;
        float grain=brush(uv*.77);
        float shade=dot(normalize(n),normalize(vec3(-.79,.7,-.23)));
        float bank=smoothstep(.05,.87,shade+brush(.074*uv)*.36);
        float valley=smoothstep(41.,136.,distance(p,cameraPosition));
        vec3 c=mix(vec3(.529,.599,.813), vec3(.971,.935,.928),bank);
        float ridges=brush(vec2(.047*p.x+.066*p.z,.135*p.y)+.25*grain);
        c=mix(c,mix(vec3(.364,.438,.645),vec3(.805,.854,.969),smoothstep(.27,.71,ridges+.20*bank)),valley);
        c+=.078*(grain-.5);
        if(landing>.5){
          vec2 feet=p.xz-vec2(-8.,-134.5);
          float shadow=contact(feet-vec2(1.33,0.))+contact(feet+vec2(1.33,0.));
          float wash=brush(uv*vec2(.31,1.05)+.17*grain);
          c=mix(c,vec3(.517,.602,.853),.22*wash+shadow);
        }
        if(p.y<-.9){
          float striae=brush(uv*vec2(.09,.94));
          float crack=brush(uv*vec2(.052,.17));
          vec3 glass=mix(vec3(.12,.52,.71),vec3(.62,.901,.982),striae*.48+crack*.64);
          c=mix(c,glass,smoothstep(.9,3.,-p.y));
        }
        gl_FragColor=vec4(mix(c,vec3(.658,.726,.864),smoothstep(142.,323.,distance(p,cameraPosition))),1.);
      }`
  })
  scene.add(new T.Mesh(ground, snow))
  const houses = new T.InstancedMesh(chalet(true), mat, 18)
  const houseSpots: [number, number][] = [
    [13, -135],
    [-21, -140],
    [7, -4]
  ]
  for (let i = 0; i < 15; i++)
    houseSpots.push([-12 - (i % 3) * 9 + rnd() * 2, (i % 3) * 4 + 6 + Math.floor(i / 3) * 13])
  const frame = new T.Object3D()
  for (const [i, [x, z]] of houseSpots.entries()) {
    frame.position.set(x, snowline(x, z), z)
    frame.rotation.y = 0.38 + (rnd() - 0.5) * 1.17
    frame.scale.setScalar(0.94 + rnd() * 0.32)
    frame.updateMatrix()
    houses.setMatrixAt(i, frame.matrix)
  }
  scene.add(houses)
  const trees = []
  for (let i = 0; i < 2700; i++) {
    const z = rnd() * 277 - 144
    const x = rnd() * 276 - 138
    if (inlet(x, z) < 1.02 || (z < 3 && Math.abs(x - 3) < 12) || (z < -100 && Math.abs(x) < 33)) continue
    if (houseSpots.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 27)) continue
    trees.push({ x, y: snowline(x, z), z, size: 4.2 + 8 * rnd() })
  }
  const grove = buildForest(scene, trees, atlas)
  grove.upload()
  return {
    focus(x: number, z: number, atSummit: boolean) {
      grove.focus(x, z)
      landing.value = +atSummit
    }
  }
}

function chair(mat: T.Material) {
  const p = new Paint()
  p.box([0, -0.09, -0.049], [2.5, 0.18, 0.59], 0x324658)
  p.box([0, -0.21, -0.016], [2.54, 0.09, 0.57], vermilion)
  p.box([0, 0.21, 0.29], [2.52, 0.51, 0.116], vermilion, [0.12, 0, 0])
  p.box([0, 0.38, 0.36], [2.54, 0.061, 0.051], vanilla)
  p.curved(
    [
      [-1.23, -0.12, 0],
      [-1.31, 0.4, 0.11],
      [-1.33, 1.34, 0.09],
      [-1.17, 1.74, 0.053],
      [0, 1.92, 0.016],
      [1.17, 1.74, 0.053],
      [1.33, 1.34, 0.09],
      [1.31, 0.4, 0.11],
      [1.23, -0.12, 0]
    ],
    0.058,
    vermilion,
    9,
    42
  )
  p.pole([0, 1.89, 0.02], [0, 3.19, 0], 0.073, iron)
  p.box([0, 2.988, 0], [0.36, 0.12, 0.83], iron, [0.44, 0, 0])
  for (const side of [-1, 1]) {
    p.pole([side * 1.295, 0.36, 0.12], [side * 1.295, 0.32, -0.61], 0.044, iron)
    p.oval([side * 1.295, 0.34, 0.12], [0.075, 0.095, 0.095], vanilla)
    p.pole([side * 0.88, 1.81, 0.054], [0, 2.45, 0], 0.032, iron)
    p.oval([side * 0.18, 3.018, 0], [0.045, 0.118, 0.118], vermilion)
  }
  p.pole([-1.33, 0.32, -0.61], [1.33, 0.32, -0.61], 0.046, iron)
  p.pole([-1.14, 0.32, -0.61], [1.14, 0.32, -0.61], 0.058, 0x9a512e)
  return p.draw(mat)
}

function cables(scene: T.Scene, mat: T.Material) {
  const p = new Paint()
  for (const s of [0, span / 2, span]) {
    const h = cable(s)
    p.pole([4.2, snowline(4.2, -s) - 2, -s], [4.2, h + 0.61, -s], 0.57, iron, 0.32)
    p.box([4.2, h + 0.5, -s], [10.76, 0.26, 0.55], vermilion)
    p.box([4.2, h + 0.684, -s], [10.86, 0.124, 0.6], 0xfffbf2)
    for (const x of [0, 8.4]) {
      p.pole([4.2, h - 2.76, -s], [x * 0.72 + 1.24, h + 0.51, -s], 0.122, iron)
      p.oval([x, h + 0.22, -s], [0.12, 0.244, 0.249], iron)
    }
  }
  for (const x of [0, 8.4]) {
    const at = (s: number): XYZ => [x, cable(s), -s]
    for (let i = 0; i < span; i += 2) p.pole(at(i), at(i + 2), 0.048, iron)
  }
  // Two pennants mark the lip of the descent.
  for (const [x, colour] of [
    [-12.5, 0x286c99],
    [-3.7, vermilion]
  ]) {
    p.pole([x, deck - 2, -132], [x, deck + 4.3, -132], 0.057, iron)
    p.box([x, deck + 2.46, -132], [0.83, 3.3, 0.055], colour)
    p.box([x, deck + 3.55, -132], [0.84, 0.16, 0.071], vanilla)
  }
  scene.add(p.draw(mat))
  const cars = [0, 1, 2].map(() => new T.Mesh(gondola(), mat))
  scene.add(...cars)
  return (s: number) => {
    for (let i = 0; i < cars.length; i++) {
      const d = (((i + 0.8) * span) / 3 + span - s) % span
      cars[i].position.set(8.4, cable(d) - 2.81, -d)
      cars[i].visible = d > 3 && d < span - 3
    }
  }
}

export function chairlift(
  sky: T.Texture,
  trees: T.Texture,
  mat: T.Material,
  m: ZenPlay,
  blue: ReturnType<typeof skier>,
  orange: ReturnType<typeof skier>,
  painting: T.Texture
) {
  const scene = new T.Scene()
  const world = landscape(sky)
  const grove = valley(scene, mat, trees)
  const ridge = sunrise(scene, painting)
  const pass = cables(scene, mat)
  const seat = chair(mat)
  scene.add(world.stage, seat, blue.root, orange.root)
  const still = new Run(1)
  still.blue.speed = still.orange.speed = 0
  const focus = new T.Vector3()
  const dusk = Math.min(1, m.progressS / 1200)
  return {
    scene,
    aim(cam: T.PerspectiveCamera, aspect: number, low: boolean) {
      const t = m.liftTime
      const time = low ? 0 : t
      const { s, h, glance, height, eye, aimY } = chairPose(t / summitTime, aspect, low)
      const end = m.atSummit
      const up = end ? 0 : low ? +(t / summitTime >= 0.69) : smooth(t, 7.6, 9.9)
      pass(s)
      seat.visible = !end
      seat.position.set(0, h, -s)
      seat.rotation.z = 0.024 * Math.sin(time * 1.7)
      seat.position.x = 3 * Math.sin(seat.rotation.z)
      still.time = time
      for (const actor of [blue, orange]) {
        const side = actor === blue ? -1 : 1
        const age = time + 0.48 * side
        actor.pose(still, age, 0, 0, 0)
        if (end) {
          actor.root.position.set(-8 - side * 1.33, deck + 0.04, -134.5)
          actor.root.rotation.set(0, Math.PI + side * 0.15, 0)
        } else {
          actor.root.position
            .set(side * 0.555, 0, 0)
            .applyQuaternion(seat.quaternion)
            .add(seat.position)
          actor.root.rotation.copy(seat.rotation)
          actor.sit(age, side * (0.16 + 0.77 * glance))
        }
      }
      if (end) {
        const distance = 6.2 * Math.max(1, 0.92 / aspect)
        cam.position.set(-8.25, deck + 1.03 + 0.235 * distance, -134.5 - distance)
        focus.set(-8, deck + 0.33, -122.5)
        cam.fov = 57
      } else {
        cam.position.set(eye.x, eye.y, eye.z)
        focus.set(0, aimY + up * 0.2 * Math.hypot(eye.x, eye.z + s), -s)
        cam.fov = low ? 51 : 47 + 6 * height
      }
      cam.aspect = aspect
      cam.lookAt(focus)
      cam.updateProjectionMatrix()
      world.sky.position.copy(cam.position)
      world.light.value = 0.12
      // The reverse shot looks down into the old valley. Turning up
      // the cable brings the original crest back, now above the shoulder.
      ridge.light(m.morningTime, m.daylight, end ? 1 : up, low)
      const wide = smooth(aspect, 0.46, 1.3)
      if (end) ridge.place(cam, Math.PI + 0.148 + 0.192 * wide, 0.232 + 0.027 * wide, 0.411 + 0.149 * wide)
      else ridge.place(cam, 0.153 - 0.11 * wide, 0.412, 0.7 + 0.063 * (s / span))
      grove.focus(focus.x, focus.z, end)
      const u = clamp(0.5 + 0.5 * (t - summitTime), 0, 1)
      return {
        fog: Math.sin(u * Math.PI) ** 6,
        dusk: end ? 0.035 : 0.102 + 0.38 * height * (1 - up) + 0.09 * dusk
      }
    }
  }
}

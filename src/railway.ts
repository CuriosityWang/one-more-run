import * as T from 'three'
import { centre, gorge, height, random, smooth, railStation as station } from './course'
import { Paint, noise } from './paint'

const mid = centre(station, 1)
const deck = height(station, 1) + gorge(station, 0, 1) + 10.8
export { station as railStation, deck as railDeck }
const snow = 0xfff6e7,
  masonry = 0x978584,
  slate = 0x333744,
  red = 0xe92e23,
  gold = 0xffca54

// The central arches cross the gully. The rails continue into two snowbanks.
export function railBank(s: number, x: number, ground: number) {
  const d = Math.abs(s - station)
  if (d > 26) return ground
  const side = Math.abs(centre(s, 1) + x - mid)
  const bank = smooth(side, 14, 23.2) * (1 - smooth(d, 7, 26))
  const hill = 12.3 * smooth(side, 26.2, 34)
  return ground + bank * Math.max(0, deck - 0.22 + hill - ground)
}

export function railPortal(stone: Paint, side: number, x: number, depth: number) {
  const vault = new T.Shape()
  vault.moveTo(-3.32, -4)
  vault.lineTo(-1.89, -4)
  vault.lineTo(-1.89, 3)
  vault.absarc(0, 3, 1.89, Math.PI, 0, true)
  vault.lineTo(1.89, -4)
  vault.lineTo(3.32, -4)
  vault.lineTo(3.32, 5.68)
  vault.lineTo(-3.32, 5.68)
  vault.closePath()
  stone.add(
    new T.ExtrudeGeometry(vault, { depth, curveSegments: 10, bevelEnabled: false })
      .rotateY((side * Math.PI) / 2)
      .translate(x, 0, 0),
    0x685464
  )
  stone.box([x + side, 5.79, 0], [2.8, 0.31, 7.18], 0x9f7362)
  stone.box([x + side, 6.13, 0], [2.84, 0.47, 7.3], snow)
  for (let k = 0; k < 13; k++) {
    const a = ((k + 0.5) * Math.PI) / 13
    stone.box([x, 3 + 2.21 * Math.sin(a), 2.21 * Math.cos(a)], [0.43, 0.49, 0.63], 0xd9bb94, [-a, 0, 0])
  }
  for (const z of [-1, 1]) {
    stone.box([x, 1.43, 2.21 * z], [0.43, 3.12, 0.66], 0xbca088)
    stone.oval([x - 0.24 * side, 2.68, 2.36 * z], [0.154, 0.22, 0.19], gold)
  }
}

function portal(stone: Paint, side: number) {
  railPortal(stone, side, 24.5 * side, 13)
  // The mouth is just visible under a drift which continues over the bore.
  const rand = random(203 + side)
  stone.oval([side * 31.8, 6.75, 0], [5.46, 1.94, 5.04], snow, [0.07, 0, side * 0.28], 16)
  for (const z of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const a = side * (21.2 + 1.25 * k + rand() * 1.7),
        b = z * (4.6 + rand() * 1.82 + k * 0.19)
      const h = (Math.abs(a) - 23) * 0.65 + rand() * 2.11 - 0.94
      const w = 1.54 + rand() * 2.09
      const tilt = side * (rand() * 0.55 - 0.19)
      const rock = new T.DodecahedronGeometry(1)
        .rotateY(rand() * Math.PI)
        .scale(w * 1.1, 5.48, 2.57)
        .rotateZ(tilt * 0.52)
        .translate(a, h - 4.7, b)
      stone.add(rock, k % 3 ? 0x635e71 : 0x82787e)
      const drift = new T.DodecahedronGeometry(1)
        .rotateY(rand() * Math.PI)
        .scale(w * 1.03, 1.12, 2.23)
        .rotateX(z * 0.18)
        .rotateZ(tilt)
        .translate(a, h - 0.36, b)
      stone.add(drift, snow)
    }
  }
}

function viaduct() {
  const stone = new Paint()
  const span = 10,
    r = 4.18,
    archY = -6.05
  const profile = new T.Shape()
  profile.moveTo(-25, -37)
  for (let x = -20; x <= 20; x += span) {
    profile.lineTo(x - r, -37)
    profile.lineTo(x - r, archY)
    profile.absarc(x, archY, r, Math.PI, 0, true)
    profile.lineTo(x + r, -37)
    for (let k = 0; k < 17; k++) {
      const a = (Math.PI * (k + 0.5)) / 17
      const key = k === 8
      stone.box(
        [x + (r + 0.27) * Math.cos(a), archY + (r + 0.27) * Math.sin(a), 1.86],
        [key ? 0.95 : 0.59, 0.793, 0.2],
        key ? 0xe1bf94 : k % 2 ? 0xb6a7a0 : 0xceb8a2,
        [0, 0, a]
      )
    }
  }
  profile.lineTo(25, -37)
  profile.lineTo(25, -0.27)
  profile.lineTo(-25, -0.27)
  profile.closePath()
  stone.add(
    new T.ExtrudeGeometry(profile, {
      depth: 3.6,
      steps: 1,
      curveSegments: 10,
      bevelEnabled: false
    }).translate(0, 0, -1.8),
    masonry
  )
  for (let x = -25; x <= 25; x += span) {
    stone.box([x, -18, 0], [1.72, 36, 4.01], 0x837276)
    stone.box([x, archY, 0], [2.09, 0.41, 4.35], 0x695654)
    stone.box([x, archY + 0.25, 0], [2.14, 0.16, 4.39], snow)
    if (Math.abs(x) === 5) {
      stone.box([x, -10.95, 0], [2.35, 1.95, 4.62], 0x63525a)
      stone.oval([x, -10.65, 0], [1.8, 0.4, 3.19], 0xbac9d9)
    }
  }
  stone.box([0, -0.35, 0], [78, 0.55, 4.16], 0x635564)
  stone.box([0, -0.083, 0], [78, 0.16, 4.26], snow)
  for (let x = -36; x <= 36; x += 0.65) stone.box([x, 0.038, 0], [0.2, 0.12, 2.13], 0x67433a)
  for (const side of [-1, 1]) {
    stone.box([0, 0.14, side * 0.82], [72, 0.14, 0.12], 0x303342)
    stone.box([0, 0.47, side * 1.94], [53, 0.085, 0.09], 0x5b4b44)
    for (let x = -26; x <= 26; x += 2) stone.box([x, 0.19, side * 1.94], [0.12, 0.6, 0.12], slate)
  }
  portal(stone, -1)
  portal(stone, 1)
  return stone
}

// The engine faces +X. The coaches and steam travel with its wheelbase.
const stackX = 2.18,
  stackY = 3.86,
  wheelR = 0.565
export function locomotive() {
  const p = new Paint()
  p.box([0, 1.07, 0], [7.25, 0.44, 2.07], slate)
  p.box([0, 1.23, 0], [7.41, 0.12, 2.14], red)
  p.box([3.64, 0.84, 0], [0.24, 0.38, 2.25], red)
  p.box([-2.28, 2.27, 0], [2.21, 2.04, 2.16], red)
  p.oval([-2.28, 3.35, 0], [1.84, 0.31, 1.57], slate, undefined, 16)
  p.box([-2.28, 3.31, 0], [2.69, 0.21, 2.51], slate)
  p.pole([-1.27, 2.07, 0], [2.44, 2.07, 0], 0.83, red, 0.83, 20)
  p.pole([2.44, 2.07, 0], [3.12, 2.07, 0], 0.835, slate, 0.835, 20)
  for (const x of [-0.99, 0.13, 1.28, 2.44, 3.1])
    p.pole([x, 2.07, 0], [x + 0.085, 2.07, 0], 0.855, 0xe5a146, 0.855, 20)
  p.pole([3.18, 2.07, 0], [3.22, 2.07, 0], 0.7, slate, 0.7, 20)
  p.pole([3.2, 2.07, 0], [3.29, 2.07, 0], 0.265, gold)
  p.pole([stackX, 2.82, 0], [stackX, stackY, 0], 0.219, slate, 0.39, 14)
  p.pole([stackX, stackY - 0.13, 0], [stackX, stackY - 0.048, 0], 0.387, 0xe39843)
  p.oval([0.6, 2.93, 0], [0.35, 0.33, 0.35], 0xbb6f33)
  p.pole([-0.5, 2.79, 0], [-0.5, 3.09, 0], 0.36, 0x952323)
  p.oval([-0.5, 3.13, 0], [0.37, 0.18, 0.37], red)
  for (const side of [-1, 1]) {
    p.pole([3.25, 1.51, 0.65 * side], [3.6, 1.51, 0.65 * side], 0.21, slate)
    p.pole([3.59, 1.51, 0.65 * side], [3.67, 1.51, 0.65 * side], 0.17, gold)
    p.box([-2.28, 2.64, 1.084 * side], [1.5, 0.73, 0.04], gold)
    p.box([-2.28, 2.64, 1.12 * side], [0.105, 0.75, 0.048], 0x6c3024)
    p.box([-2.28, 2.05, 1.09 * side], [2.21, 0.078, 0.066], 0xffdf8f)
    p.box([0.48, 1.37, 1.024 * side], [4.9, 0.079, 0.129], gold)
  }
  return p
}

function train() {
  const p = locomotive()
  for (let j = 0; j < 3; j++) {
    const x = -8.18 - 8.82 * j
    p.box([x, 0.93, 0], [9.6, 0.33, 1.84], slate)
    p.box([x, 2.05, 0], [8.27, 2.12, 2.2], red)
    p.box([x, 3.13, 0], [8.66, 0.19, 2.44], 0x312c38)
    p.pole([x - 4.23, 2.94, 0], [x + 4.23, 2.94, 0], 0.49, 0x6b1c25, 0.49, 16)
    p.box([x, 3.23, 0], [8.46, 0.19, 2.18], 0xb92627)
    for (const dx of [-2.65, -0.92, 0.92, 2.65]) p.box([x + dx, 3.42, 0], [0.37, 0.15, 0.63], 0x453443)
    for (const side of [-1, 1]) {
      p.box([x, 1.87, 1.107 * side], [8.24, 0.092, 0.05], gold)
      p.box([x, 2.98, 1.106 * side], [8.24, 0.076, 0.05], gold)
      for (let w = -3; w <= 3; w++) {
        const pos = x + 1.085 * w
        p.box([pos, 2.41, 1.107 * side], [0.91, 0.95, 0.04], 0x6c2726)
        p.box([pos, 2.41, 1.145 * side], [0.76, 0.755, 0.04], (w + 2 * j) % 4 ? 0xffcd59 : 0xffe8a0)
        p.box([pos, 2.59, 1.17 * side], [0.76, 0.041, 0.04], 0xa75429)
      }
    }
    for (const dx of [-2.94, -1.93, 1.93, 2.94]) {
      p.pole([x + dx, 0.64, -1.01], [x + dx, 0.64, 1.01], 0.43, 0x242734, 0.43, 12)
    }
  }
  return p
}

export function plume() {
  const count = 40
  const geometry = new T.PlaneGeometry(1, 1)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { seconds: { value: 0 }, whistle: { value: 0 }, density: { value: 1 } },
    vertexShader: `varying vec2 v; varying float age; uniform float seconds;
      uniform float whistle;
      void main() {
        age=fract(seconds*.66+float(gl_InstanceID)/${count}.);
        float phase=float(gl_InstanceID)*2.39;
        vec3 jet=vec3(-11.7*age+.54*cos(phase)*age, 6.*age+1.24*age*sin(phase), 2.1*cos(phase)*age);
        jet.y+=whistle*19.*age;
        jet.z+=whistle*2.7*age*cos(phase);
        vec4 c=modelViewMatrix*vec4(jet,1.);
        c.xy+=position.xy*(1.14+(5.7+4.6*whistle)*age+.47*sin(phase));
        gl_Position=projectionMatrix*c;
        v=uv;
      }`,
    fragmentShader: `varying vec2 v; varying float age; uniform float seconds,whistle,density;
      ${noise}
      void main(){
        float clouds=brush(v*4.+vec2(2.*age,seconds*.33+4.1*age));
        float radius=length(v-.5)+.17*(clouds-.55);
        float alpha=(1.-smoothstep(.18,.48,radius))*smoothstep(0.,.09,age)*pow(1.-age,1.14-.5*whistle);
        vec3 colour=mix(vec3(.44,.45,.54),vec3(1.,.989,.963),smoothstep(.24,.76,clouds+.47*(v.y-.46)));
        vec3 amber=mix(vec3(1.,.54,.11),vec3(1.,.93,.65),clouds);
        gl_FragColor=vec4(mix(colour,amber,whistle*.87),density*alpha*(.48+.48*whistle));
      }`
  })
  const m = new T.InstancedMesh(geometry, material, count)
  m.position.set(stackX, stackY, 0)
  m.frustumCulled = false
  return m
}

// A row of passengers sits just behind the warm window frames. When the
// whistle blows their mittens rise in sequence, from engine to last coach.
function passengers(paint: T.Material) {
  const crowd = new Paint(),
    arm = new Paint()
  const seats: number[] = []
  for (let j = 0; j < 3; j++) {
    const car = -8.18 - 8.82 * j
    for (const place of [-2, 0, 1, 3]) {
      const x = car + 1.085 * place - 0.11
      const cap = seats.length % 2 ? 0x256aaa : 0xe84c12
      crowd.oval([x, 2.18, 1.19], [0.22, 0.17, 0.096], slate, undefined, 7)
      crowd.oval([x, 2.42, 1.21], [0.14, 0.16, 0.12], 0xaf5c3e, undefined, 7)
      crowd.oval([x, 2.53, 1.21], [0.165, 0.1, 0.14], cap, undefined, 7)
      crowd.oval([x, 2.64, 1.21], [0.052, 0.055, 0.046], snow, undefined, 6)
      seats.push(x + 0.18)
    }
  }
  arm.pole([0, 0, 0], [0, 0.39, 0], 0.072, slate, 0.055, 7)
  arm.oval([0, 0.43, 0], [0.084, 0.11, 0.078], snow, undefined, 7)
  const riders = crowd.draw(paint)
  const arms = new T.InstancedMesh(arm.geometry(), paint, seats.length)
  const pose = new T.Matrix4()
  arms.frustumCulled = false
  return {
    riders,
    arms,
    wave(t: number, s: number, relay: boolean) {
      arms.visible = relay && s > station - 51 && s < station + 48
      if (!arms.visible) return
      seats.forEach((x, index) => {
        const u = s - station + 37 + 0.44 * x
        const lift = smooth(u, 0, 9) * (1 - smooth(u, 33, 56))
        const angle = -1.74 + lift * (1.39 + 0.53 * Math.sin(t * 10 + index * 2.4))
        arms.setMatrixAt(index, pose.makeRotationZ(angle).setPosition(x, 2.25, 1.32))
      })
      arms.instanceMatrix.needsUpdate = true
    }
  }
}

export function steamTrain(paint: T.Material) {
  const rolling = new T.Group()
  const body = train().draw(paint)
  const steam = plume()
  const crowd = passengers(paint)
  const wheel = new Paint()
  for (const side of [-1, 1]) {
    wheel.pole([0, 0, 0.71 * side], [0, 0, 0.96 * side], wheelR, slate, wheelR, 16)
    wheel.pole([0, 0, 0.95 * side], [0, 0, 1.01 * side], 0.413, 0xad1b22, 0.413, 16)
    for (let n = 0; n < 4; n++)
      wheel.box([0, 0, 1.04 * side], [0.065, 0.82, 0.053], 0xeb5731, [0, 0, (n * Math.PI) / 4])
    wheel.pole([0, 0, 1.05 * side], [0, 0, 1.11 * side], 0.131, gold)
  }
  const wheels = new T.InstancedMesh(wheel.geometry(), paint, 5)
  const piston = new Paint()
  for (const side of [-1, 1]) piston.box([0, 0, side * 1.13], [5.78, 0.088, 0.09], 0xf8c787)
  const rods = piston.draw(paint)
  const axle = new T.Matrix4()
  wheels.frustumCulled = false
  rolling.add(body, wheels, rods, steam, crowd.riders, crowd.arms)
  return {
    group: rolling,
    steam,
    move(t: number, x: number, s = station, relay = false, gold = relay, distance = x) {
      rolling.position.x = x
      crowd.wave(t, s, relay)
      steam.visible = Math.abs(x + stackX) < 24.2
      const turn = -distance / wheelR
      for (let i = 0; i < 5; i++)
        wheels.setMatrixAt(i, axle.makeRotationZ(turn).setPosition((i - 2) * 1.34, 0.21 + wheelR, 0))
      wheels.instanceMatrix.needsUpdate = true
      rods.position.set(0.247 * Math.cos(turn), 0.21 + wheelR + 0.247 * Math.sin(turn), 0)
      steam.material.uniforms.seconds.value = t
      // The whistle opens as the pair clears the lip. The wind bends the
      // sunlit jet back across the jump, then the train rolls out from it.
      steam.material.uniforms.whistle.value = gold
        ? smooth(s, station - 62, station - 21) * (1 - smooth(s, station + 5, station + 35))
        : 0
    },
    dispose() {
      for (const m of [body, wheels, rods, steam, crowd.riders, crowd.arms]) m.geometry.dispose()
      steam.material.dispose()
      steam.dispose()
      wheels.dispose()
      crowd.arms.dispose()
    }
  }
}

export function railway(paint: T.Material) {
  const group = new T.Group()
  group.position.set(mid, deck, -station)
  const bridge = viaduct().draw(paint),
    rolling = steamTrain(paint)
  group.add(bridge, rolling.group)
  const beam = new T.Mesh(
    new T.PlaneGeometry(21, 24),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { light: { value: 0 } },
      vertexShader: `varying vec2 p; void main(){
      p=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec2 p; uniform float light; void main(){
      float d=(p.x-.69+.52*p.y)/(.07+.37*p.y);
      float rays=exp(-3.*d*d)*(.83+.17*sin(47.*d));
      float alpha=rays*smoothstep(0.,.12,p.y)*(1.-smoothstep(.55,1.,p.y));
      gl_FragColor=vec4(1.,.66,.17,alpha*light);
    }`
    })
  )
  group.add(beam)
  return {
    group,
    update(t: number, s: number, relay: boolean, gold: boolean) {
      group.visible = Math.abs(s - station) < 140
      if (group.visible) {
        const x = 6.2 + 0.395 * (s - station)
        rolling.move(t, x, s, relay, gold)
        beam.position.set(x + stackX - 4, 12 + stackY, -0.44)
        beam.material.uniforms.light.value = gold ? 0.33 * smooth(s, station - 66, station - 32) : 0
      }
    },
    dispose() {
      bridge.geometry.dispose()
      beam.geometry.dispose()
      beam.material.dispose()
      rolling.dispose()
    }
  }
}

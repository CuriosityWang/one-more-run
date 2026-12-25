import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Paint, noise, tau, type XYZ } from './paint.ts'
import { clamp, mix, random, smooth } from './course.ts'
import { silkRibbon } from './ribbon.ts'
import { funeral } from './funeral.ts'
import { axleY, clearPlate, eyeZ, pinFlight, suspension } from './hitch.ts'

const ink = 0x202631,
  body = 0x26303c,
  top = 0x384855,
  steel = 0x9caaad,
  alloy = 0xc0c6bd,
  ice = 0xe7eced
const barLength = 3.12,
  arm = 1.756

function enamel() {
  return new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 P,N,C,L;
      void main(){
        mat4 m=modelMatrix;
        #ifdef USE_INSTANCING
          m=modelMatrix*instanceMatrix;
        #endif
        N=normalize(mat3(m)*normal);
        C=color;L=position;
        P=(m*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader: `
      varying vec3 P,N,C,L;
      ${noise}
      void main(){
        vec3 n=normalize(N),eye=normalize(cameraPosition-P);
        vec3 sun=normalize(vec3(-.6,.8,.41));
        float d=length(P-cameraPosition);
        float nl=dot(n,sun);
        float rim=pow(1.-abs(dot(eye,n)),3.);
        float sunward=smoothstep(-.04,.15,nl);
        vec3 c=C*mix(vec3(.59,.66,.76),vec3(1.11,1.075,1.02),sunward)*(.95+.16*nl);
        c+=vec3(.06,.079,.099)*(1.-max(0.,n.y)) + vec3(.11,.12,.12)*rim;
        c+=vec3(1.,.99,.91)*.29*pow(max(dot(reflect(-sun,n),eye),0.),26.);
        // Soft reflections in the glass and pools of bounced light on enamel.
        if(C.b-C.r>.11 && C.r>.35 && C.b<.74){
          float pane=L.x*.74+L.y*.27+L.z*.85+eye.x*.18;
          float glint=smoothstep(.23,.28,fract(pane))*(1.-smoothstep(.29,.42,fract(pane)));
          c=mix(c,vec3(.58,.72,.76),smoothstep(2.,2.66,L.y)*.46);
          c+=glint*.117+.071*brush(vec2(L.z+L.x,L.y)*5.);
        }
        if(C.r<.28)c+=.048*smoothstep(.2,.7,n.y)+.022*brush(L.xy*3.12+L.z)-.019;
        c*=.75+.25*smoothstep(0.,.57,P.y);
        c+=.041*(brush(vec2(P.x+P.z,P.y)*23.)-.5);
        c=mix(c,vec3(.98,.96,.91),.085*smoothstep(8.,28.,d));
        gl_FragColor=vec4(c,1.);
      }`
  })
}

function roundBox(p: Paint, at: XYZ, size: XYZ, r: number, color: number) {
  p.add(new RoundedBoxGeometry(...size, 3, r).translate(...at), color)
}

// Two fork plates with real drilled holes, a ring and a separate steel pin.
function clevisPlate() {
  const plate = new T.Shape()
  plate.moveTo(-0.127, -0.42)
  plate.lineTo(0.127, -0.42)
  plate.lineTo(0.103, 0)
  plate.absarc(0, 0, 0.103, 0, Math.PI, false)
  plate.closePath()
  const hole = new T.Path()
  hole.absarc(0, 0, 0.042, 0, tau, true)
  plate.holes.push(hole)
  return new T.ExtrudeGeometry(plate, {
    depth: 0.038,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.004,
    bevelThickness: 0.005
  }).rotateX(-Math.PI / 2)
}

function snowcat(material: T.Material) {
  const m = new Paint(),
    belts = new Paint(),
    rand = random(81)
  const tractor = new T.Group()
  roundBox(m, [0, 0.82, -0.1], [1.56, 0.83, 2.99], 0.12, ink)
  roundBox(m, [0, 1.16, 0], [2.29, 0.28, 3.43], 0.068, body)
  roundBox(m, [0, 1.48, 1.01], [1.61, 0.65, 1.42], 0.114, body)
  m.box([0, 1.46, 1.723], [1.05, 0.49, 0.044], ink)
  for (let k = -7; k <= 7; k++) m.box([k * 0.068, 1.46, 1.752], [0.017, 0.443, 0.012], 0x596167)
  roundBox(m, [0, 1.13, 1.76], [2.09, 0.144, 0.21], 0.041, top)
  roundBox(m, [0, 1.62, -0.58], [1.77, 1, 1.94], 0.086, body)
  roundBox(m, [0, 2.2, -0.623], [1.69, 1.01, 1.79], 0.065, 0x83a0a8)
  roundBox(m, [0, 2.77, -0.61], [1.91, 0.17, 2.09], 0.082, top)
  roundBox(m, [0, 2.86, -0.59], [1.83, 0.091, 1.994], 0.045, ice)
  m.box([0, 2.232, 0.316], [1.585, 0.894, 0.064], 0x68838d, [-0.09, 0, 0])
  m.box([0, 2.224, 0.364], [0.042, 0.88, 0.031], 0x344249, [-0.09, 0, 0])
  m.box([0, 2.27, -1.535], [1.46, 0.63, 0.057], 0x49606b)
  m.box([0, 2.615, 0.305], [1.66, 0.083, 0.081], 0xc9d4d1)
  // The driver's silhouette sits just behind the dark windscreen.
  m.oval([0.33, 2.35, 0.352], [0.14, 0.162, 0.053], 0x293742)
  m.oval([0.33, 2.018, 0.376], [0.32, 0.244, 0.04], 0x2c3c43)
  for (const side of [-1, 1]) {
    const x = side * 0.844
    m.pole([x, 1.77, 0.421], [0.951 * x, 2.72, 0.296], 0.056, ink)
    for (const z of [-1.49, -0.89, 0.26]) m.box([x, 2.26, z], [0.084, 0.95, 0.07], body)
    roundBox(m, [x * 1.065, 1.55, -0.286], [0.05, 0.672, 1.105], 0.021, ink)
    roundBox(m, [x * 1.085, 1.55, -0.286], [0.034, 0.63, 1.056], 0.013, 0x35414d)
    for (const z of [-0.776, 0.173]) m.box([x * 1.115, 1.55, z], [0.023, 0.511, 0.014], 0x657077)
    m.box([x * 1.116, 1.33, -0.29], [0.023, 0.014, 0.967], 0x657077)
    for (let j = 0; j < 3; j++) m.box([x * 1.111, 1.446 + 0.074 * j, -1.14], [0.025, 0.031, 0.342], ink)
    m.box([x * 1.132, 1.67, -0.712], [0.038, 0.038, 0.195], alloy)
    // Driver's outline through the side glass. Bright slashes in the windshield.
    m.oval([side * 0.856, 2.358, -0.237], [0.031, 0.164, 0.129], 0x3c5058)
    m.oval([side * 0.856, 2.097, -0.284], [0.041, 0.167, 0.253], 0x3d5059)
    m.pole([side * 0.868, 2.004, -0.23], [side * 0.868, 2.105, 0.19], 0.04, 0x344852)
    for (const z of [-0.97, 0.16]) m.box([x * 1.038, 2.291, z], [0.024, 0.765, 0.027], 0xa6b4b4)
    for (let j = 0; j < 8; j++) m.box([side * 0.814, 1.503, 0.704 + j * 0.087], [0.019, 0.207, 0.034], ink)
    m.box([x, 1.925, -0.593], [0.097, 0.104, 1.79], body)
    m.pole([x, 2.12, 0.287], [x * 1.32, 2.14, 0.409], 0.023, ink)
    roundBox(m, [x * 1.32, 2.26, 0.416], [0.16, 0.252, 0.12], 0.033, body)
    m.pole([x * 0.839, 1.568, 1.631], [x * 0.839, 1.568, 1.793], 0.152, ink, 0.15, 18)
    m.pole([x * 0.839, 1.568, 1.794], [x * 0.839, 1.568, 1.822], 0.128, 0xfff7d6, 0.127, 18)
    roundBox(m, [x * 0.751, 1.08, -1.728], [0.308, 0.205, 0.088], 0.036, ink)
    m.box([x * 0.751, 1.08, -1.783], [0.236, 0.133, 0.043], 0xdc4722)
    m.box([x * 0.751, 1.113, -1.81], [0.215, 0.034, 0.015], 0xff9e5d)
    m.box([x * 0.715, 1.08, -1.815], [0.041, 0.118, 0.012], 0x922b22)
    m.box([x * 0.99, 1.041, -1.696], [0.438, 0.023, 0.022], 0x506272)
    m.box([x, 1.023, -1.68], [0.634, 0.346, 0.047], ink, [-0.15, 0, 0])
    m.box([x, 1.264, 0], [0.77, 0.097, 3.32], top)
    m.box([x, 1.323, 0], [0.78, 0.041, 3.31], ice)
    for (let j = 0; j < 31; j++)
      m.oval(
        [side * 1.166, 1.32, 0.77 * Math.sin(j * 13) + 0.77 * Math.cos(8 * j)],
        [0.07 + 0.023 * rand(), 0.021 + (j % 5) * 0.008, 0.122],
        ice,
        undefined,
        6
      )
    for (let j = -4; j < 5; j++) m.box([side * 1.189, 1.181, j * 0.347], [0.013, 0.083, 0.048], 0x989589)
    const a = side * 0.94
    belts.box([a, 0.536, 0], [0.46, 0.886, 2.28], ink)
    for (let j = -2; j <= 2; j++) {
      const z = j * 0.57
      const scale = Math.abs(j) === 2 ? 0.93 : 0.716
      for (const [width, rad, tint] of [
        [0.49, 0.469, 0x28333a],
        [0.523, 0.335, 0x657479],
        [0.54, 0.228, body],
        [0.56, 0.091, 0x8e9696]
      ]) {
        belts.pole([a - width / 2, 0.51, z], [a + width / 2, 0.51, z], rad * scale, tint, rad * scale, 22)
      }
    }
  }
  m.box([0, 1.786, 1.103], [0.019, 0.022, 1.22], 0xaeb7bd)
  for (const sign of [-1, 1]) m.pole([sign * 0.672, 1.902, 0.444], [sign * 0.17, 2.069, 0.423], 0.013, ink)
  m.box([0, axleY, -1.602], [0.43, 0.515, 0.14], 0x20252c)
  for (const a of [-1, 1]) {
    m.add(clevisPlate().translate(0, axleY + 0.137 * a - 0.019, eyeZ), steel)
    for (const b of [-1, 1])
      m.pole(
        [a * 0.166, axleY + b * 0.197, -1.664],
        [a * 0.166, axleY + b * 0.197, -1.717],
        0.025,
        alloy,
        0.025,
        6
      )
  }
  const chassis = m.draw(material)
  const bogie = belts.draw(material)
  tractor.add(chassis, bogie)
  const pin = new Paint()
    .pole([0, -0.209, 0], [0, 0.235, 0], 0.029, 0x83939c, 0.029, 20)
    .pole([0, 0.213, 0], [0, 0.236, 0], 0.068, 0x765235, 0.071, 20)
    .pole([0, 0.236, 0], [0, 0.262, 0], 0.071, 0xe8b878, 0.065, 20)
    .pole([0, 0.262, 0], [0, 0.268, 0], 0.05, 0xffdf9f, 0.049, 20)
    .draw(material)
  const shoe = new Paint()
  shoe.box([0, 0, 0], [0.61, 0.086, 0.163], 0x333b43)
  shoe.box([0, 0.048, 0], [0.62, 0.041, 0.047], 0x7c8688)
  for (let j = 0; j < 7; j++)
    shoe.oval(
      [(rand() - 0.5) * 0.58, 0.041, (rand() - 0.5) * 0.112],
      [rand() * 0.106, 0.032, 0.045],
      ice,
      undefined,
      6
    )
  const length = 4.56 + tau * 0.49,
    n = 42
  const treads = new T.InstancedMesh(shoe.geometry(), material, n * 2)
  treads.frustumCulled = false
  bogie.add(treads)
  const mat = new T.Matrix4()
  function roll(distance: number) {
    for (let j = 0; j < n; j++) {
      const v = ((j * length) / n + distance) % length
      let theta = 0,
        z = 0
      if (v < 2.28) z = v - 1.14
      else if (v < 2.28 + Math.PI * 0.49) {
        theta = (v - 2.28) / 0.49
        z = 1.14 + 0.49 * Math.sin(theta)
      } else if (v < 4.56 + Math.PI * 0.49) {
        theta = Math.PI
        z = 1.14 - (v - 2.28 - Math.PI * 0.49)
      } else {
        theta = Math.PI + (v - 4.56 - Math.PI * 0.49) / 0.49
        z = -1.14 + 0.49 * Math.sin(theta)
      }
      mat.makeRotationX(theta)
      treads.setMatrixAt(j, mat.setPosition(0.94, 0.55 + 0.49 * Math.cos(theta), z))
      treads.setMatrixAt(j + n, mat.setPosition(-0.94, 0.55 + 0.49 * Math.cos(theta), z))
    }
    treads.instanceMatrix.needsUpdate = true
  }
  return { tractor, chassis, bogie, pin, roll }
}

function bier(material: T.Material) {
  const wood = new Paint(),
    randomize = random(123)
  for (const side of [-1, 1]) {
    const x = side * 0.444
    wood.curved(
      [
        [x, 0.09, -1.78],
        [x, 0.062, -1.33],
        [x, 0.061, 1.24],
        [x, 0.137, 1.63],
        [x, 0.39, 1.86]
      ],
      0.041,
      0x415261
    )
    for (let k = -1; k <= 1; k++) wood.pole([x, 0.09, k * 1.31], [x, 0.351, k * 1.31], 0.035, 0x3a4756)
  }
  roundBox(wood, [0, 0.407, 0], [1.39, 0.146, 3.24], 0.049, 0x493c35)
  roundBox(wood, [0, 0.801, 0], [1.127, 0.683, 2.916], 0.028, 0xb97951)
  for (const [y, width, depth, c] of [
    [0.52, 1.19, 3, 0x966041],
    [1.15, 1.23, 3.04, 0x936340],
    [1.226, 1.145, 2.932, 0xe1a675],
    [1.294, 1.024, 2.831, 0xeabc90]
  ]) {
    roundBox(wood, [0, y, 0], [width, 0.084, depth], 0.026, c)
  }
  for (const sign of [-1, 1]) {
    for (const z of [-1.2, 1.2]) {
      wood.box([0.579 * sign, 0.834, z], [0.044, 0.61, 0.087], 0x805332)
      wood.box([0, 1.339, z], [1.03, 0.025, 0.082], 0x926337)
      wood.box([0.603 * sign, 0.774, z], [0.039, 0.156, 0.092], 0xe9c080)
    }
    for (const z of [-0.77, 0, 0.77])
      wood.curved(
        [
          [0.561 * sign, 0.9, z - 0.145],
          [0.678 * sign, 0.8, z - 0.134],
          [0.678 * sign, 0.8, z + 0.134],
          [0.561 * sign, 0.9, z + 0.145]
        ],
        0.023,
        0x8f6939
      )
  }
  for (let j = 0; j < 28; j++) {
    const x = (randomize() - 0.5) * 0.64,
      z = (randomize() - 0.5) * 1.26
    wood.oval([x, 1.375, z], [0.095, 0.061, 0.247], 0x5c7358, [0.2, randomize() * 3, 0], 6)
    const h = 1.417 + 0.078 * randomize()
    wood.oval([x, h, z], [0.109, 0.077, 0.132], 0xfffcef, undefined, 9)
    for (let k = 0; k < 5; k++)
      wood.oval(
        [x + 0.08 * Math.cos((k * tau) / 5), h + 0.04, z + 0.087 * Math.sin((k * tau) / 5)],
        [0.049, 0.066, 0.041],
        0xfff9e3,
        undefined,
        7
      )
    wood.oval([x, h + 0.084, z], [0.046, 0.039, 0.048], 0xf7ce78, undefined, 7)
  }
  for (let side of [-1, 1]) {
    wood.box([side * 0.575, 0.576, 0], [0.039, 0.022, 2.88], 0x774831)
    wood.box([side * 0.61, 1.161, 0], [0.025, 0.035, 3.031], 0xc88f5a)
    wood.box([side * 0.591, 1.212, 0.056], [0.13, 0.207, 0.155], 0xb17e47, [0.28, 0, 0])
  }
  const bar = new Paint()
  for (const side of [-1, 1]) bar.pole([0, 0, -0.135], [0.46 * side, 0, -arm], 0.031, steel, 0.048)
  bar.add(new T.TorusGeometry(0.13, 0.034, 12, 40).rotateX(-Math.PI / 2), 0xcbd0cd)
  const sled = wood.draw(material),
    tow = bar.draw(material)
  const ribbon = silkRibbon(material, -1)
  ribbon.root.position.set(0.441, 1.37, -0.64)
  sled.add(ribbon.root)
  return { sled, tow, ribbon }
}

// The driver takes the bend. The unhitched sled keeps the tangent and runs downhill.
const bend = new T.CatmullRomCurve3(
  [
    [4.52, 0, -3.44],
    [2.46, 0, -2.81],
    [0.81, 0, -1.95],
    [-0.12, 0, -0.76],
    [-0.39, 0, 0.82],
    [0.51, 0, 2.19],
    [2.42, 0, 3.04],
    [4.72, 0, 3.43],
    [7.1, 0, 3.5]
  ].map(([x, y, z]) => new T.Vector3(x, y, z))
)
const loose = funeral.release - funeral.tow
function pose(t: number) {
  const u = clamp(t / 8, 0, 1)
  const pos = bend.getPoint(u),
    dir = bend.getTangent(u)
  const ride = suspension(t + funeral.tow)
  const hook = pos.clone().addScaledVector(dir, ride.hookZ)
  hook.y = ride.hookY
  return { pos, dir, hook, ride }
}
const origin = pose(loose)
const ejection = pose(clearPlate - funeral.tow)
const exitOffset = Math.tan(ejection.ride.pitch) * (pinFlight(clearPlate) - ejection.hook.y)
const heading = new T.Vector3(-0.928, 0, 0.373).normalize()
const crest = pose((funeral.bump + funeral.impact) / 2 - funeral.tow)
const onSnow = (z: number) => smooth(z, -0.91, -0.17) * (1 - smooth(z, 0.04, 0.91))
function travel(t: number) {
  const { pos, dir, hook, ride } = pose(t)
  const free = t - loose
  const yaw = Math.atan2(heading.x, heading.z) - 0.105 * smooth(free, 0.02, 2.1)
  // The slack drawbar clears the fork before its nose falls onto the snow.
  const eye =
    free <= 0
      ? hook
      : origin.hook
          .clone()
          .addScaledVector(heading, 1.97 * free + 0.157 * free * free - 0.95 * (1 - Math.exp(-free / 0.52)))
  // The runners climb the packed saddle between the two higher banks.
  const distance = (eye.x - crest.pos.x) * crest.dir.x + (eye.z - crest.pos.z) * crest.dir.z
  const offset = distance - barLength
  const lift = 0.16 * (smooth(offset, -2.28, -0.66) - smooth(offset, 0.65, 2.43))
  const rock = 0.085 * (onSnow(offset - 1.35) - onSnow(offset + 1.32))
  if (free > 0) eye.y = mix(origin.hook.y, 0.075 + 0.145 * onSnow(distance), smooth(free, 0.14, 0.54))
  const tilt = Math.asin((0.358 + lift - rock * (barLength - arm) - eye.y) / arm)
  const center = eye
    .clone()
    .addScaledVector(new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw)), -barLength + arm * (1 - Math.cos(tilt)))
  center.y = lift
  return { pos, dir, hook, ride, center, yaw, eye, tilt, rock }
}

// Snow stays in the path's coordinate system, shared by all three cameras.
function drift(shadows: ReturnType<typeof groundShadows>) {
  const cols = 105,
    rows = 43
  const geo = new T.PlaneGeometry(5.2, 2.1, cols - 1, rows - 1).rotateX(-Math.PI / 2)
  const vertices = geo.getAttribute('position')
  const tint = new T.BufferAttribute(new Float32Array(vertices.count * 3), 3)
  geo.setAttribute('color', tint)
  const rand = random(728)
  const ridge = new T.Mesh(geo, snowSurface(shadows, true))
  ridge.name = 'snow-ridge'
  ridge.position.copy(crest.pos)
  ridge.rotation.y = Math.atan2(crest.dir.x, crest.dir.z)
  ridge.updateMatrix()
  ridge.material.uniforms.toGround.value = ridge.matrix
  const profile = Array.from({ length: vertices.count }, (_, j) => {
    const x = vertices.getX(j),
      z = vertices.getZ(j)
    const d = z + 0.055 * Math.sin(x * 3.7) + 0.026 * Math.sin(12 * x)
    const rim = smooth(Math.abs(x), 1.04, 2.56)
    const shape = smooth(d, -0.99, 0) * (1 - smooth(d, 0.025, 0.86)) * (1 - rim)
    const grain = rand() - 0.5
    const bank =
      shape *
      (0.23 + 0.34 * smooth(Math.abs(x), 0.51, 0.85) + 0.033 * Math.sin(7 * x) + 0.015 * grain) *
      (1 - 0.46 * smooth(Math.abs(x), 1.06, 1.63))
    const world = new T.Vector3(x, 0, z).applyQuaternion(ridge.quaternion).add(crest.pos)
    const shoulder = 1 - smooth(Math.abs(Math.abs(x) - 1.96), 0.05, 0.58)
    const sideRow = 2 * Math.floor(j / cols) + Number(x > 0)
    return { bank, world, shoulder, sideRow }
  })
  // Retain each point's deepest impression. Redistribute part of the displaced
  // volume to the nearest shoulder in the same row; the rest densifies.
  const cut = new Float32Array(vertices.count)
  const piles = new Float32Array(rows * 2)
  const shoulderWeight = profile.slice(0, cols).reduce((sum, p) => sum + p.shoulder, 0) / 2
  const pushedFraction = 0.44
  function press(time: number) {
    const { pos, dir, ride, center, yaw, eye, tilt, rock } = travel(time)
    const slope = Math.tan(ride.trackPitch)
    const height = ride.trackLift + 0.55 * (1 - 1 / Math.cos(ride.trackPitch))
    const sx = Math.sin(yaw),
      sz = Math.cos(yaw)
    const drawbar = Math.tan(tilt)
    for (let j = 0; j < profile.length; j++) {
      const { bank, world, sideRow } = profile[j]
      if (bank <= 0) continue
      const dx = world.x - pos.x,
        dz = world.z - pos.z
      const along = dx * dir.x + dz * dir.z
      const across = Math.abs(dx * dir.z - dz * dir.x)
      let surface = bank
      // Each belt is 61 cm across, with a rounded return at each end.
      const edge = Math.abs(across - 0.94) - 0.305
      if (edge < 0.09 && Math.abs(along) < 1.64) {
        const under = height - slope * along + 0.023 + Math.max(0, Math.abs(along) - 1.14) ** 2
        surface = Math.min(surface, Math.max(0.014, under) + Math.max(0, edge) * 6)
      }
      const fx = world.x - center.x,
        fz = world.z - center.z
      const s = fx * sx + fz * sz
      const cross = Math.abs(fx * sz - fz * sx)
      if (s >= -1.78 && s <= 1.86 && Math.abs(cross - 0.444) < 0.073) {
        const runner = center.y - rock * s + 0.021 + Math.max(0, s - 1.24) ** 2 * 0.79
        surface = Math.min(surface, Math.max(0.014, runner))
      }
      const reach = (eye.x - world.x) * sx + (eye.z - world.z) * sz
      const fromBar = Math.abs(cross - (reach * 0.46) / arm)
      if (reach >= 0 && reach <= arm && fromBar < 0.11) {
        const underside = eye.y + reach * drawbar - 0.034
        surface = Math.min(surface, underside + Math.max(0, fromBar - 0.043) * 3.6)
      }
      const next = Math.fround(bank - surface)
      if (next <= cut[j]) continue
      piles[sideRow] += ((next - cut[j]) * pushedFraction) / shoulderWeight
      cut[j] = next
    }
  }

  // Sweep the contact patches at a fixed rate, including dropped frames.
  // Rebuild only on rewind, never when the lens changes.
  let step = -1
  function compress(t: number) {
    const target = Math.floor(t * 60 + 1e-8)
    if (target === step) return
    if (target < step) {
      step = -1
      cut.fill(0)
      piles.fill(0)
    }
    while (step < target) press(++step / 60)
    for (let j = 0; j < profile.length; j++) {
      const { bank, shoulder, sideRow } = profile[j]
      const extra = piles[sideRow] * shoulder
      const y = bank - cut[j] + extra
      vertices.setY(j, y - 0.005)
      tint.setXYZ(j, smooth(cut[j], 0.01, 0.125), smooth(y, 0, 0.085), vertices.getZ(j))
    }
    geo.computeVertexNormals()
    vertices.needsUpdate = tint.needsUpdate = true
  }
  return { ridge, compress }
}

// Individual clods leave the contact patch, then drop under gravity. Use
// absolute shot time so scrubbing the close-up never leaves stale particles.
function scatter() {
  const rand = random(392)
  const clods = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: 0xf1f8ff }),
    64
  )
  clods.frustumCulled = false
  const grains = Array.from({ length: clods.count }, () => [rand(), rand(), rand(), rand()])
  const matrix = new T.Matrix4()
  function burst(age: number, strength: number, drift: number) {
    let count = 0
    for (const [a, b, c, d] of grains) {
      const t = age - 0.042 * b
      const y = t * (strength * (0.68 + 1.86 * a) - 4.905 * t)
      if (t < 0 || y < 0) continue
      const radius = strength * (0.011 + 0.035 * c ** 2)
      matrix.makeScale(radius, radius * (0.68 + d), radius)
      matrix.setPosition(
        t * strength * (1.6 * b - 0.4),
        y,
        strength * ((d - 0.5) * 0.18 + (2 * c - 1 - drift) * t)
      )
      clods.setMatrixAt(count++, matrix)
    }
    clods.count = count
    clods.instanceMatrix.needsUpdate = true
  }
  return { clods, burst }
}

// The ground and the ridge receive the same projected contact shadows.
function groundShadows() {
  return { car: { value: new T.Vector4() }, bier: { value: new T.Vector4() } }
}
function snowSurface(shadows: ReturnType<typeof groundShadows>, raised: boolean) {
  return new T.ShaderMaterial({
    uniforms: { ...shadows, toGround: { value: new T.Matrix4() } },
    vertexColors: raised,
    vertexShader: `varying vec3 v;
      uniform mat4 toGround;
      varying vec3 shading;
      void main(){
        v=position;
        shading=vec3(0.);
        #ifdef USE_COLOR
          v=(toGround * vec4(position,1.)).xyz;
          float slope=dot(normal,vec3(.52,0.,.82));
          float shade=(.78*slope + .28*(1.-normal.y))*color.y;
          shading=vec3(shade,color.r,color.b);
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec3 v;
      varying vec3 shading;
      uniform vec4 car,bier;
      float shadow(vec4 objectPose, vec2 size){
        vec2 r = v.xz - objectPose.xy;
        vec2 d = vec2(dot(r,vec2(objectPose.w, -objectPose.z)),dot(r,objectPose.zw))/size;
        return .64*(1.-smoothstep(.21,1.,length(d*d)));
      }
      ${noise}
      void main(){
        float a=brush(v.xz*.4);
        float b=brush(v.xz*vec2(.62,1.9)+.7*a);
        float hill=1.-smoothstep(.17,1.8,abs(v.z+5.+.27*v.x-.5*a));
        vec3 c=mix(vec3(.876,.90,.928),vec3(1.,.982,.955),.29+.42*a+.215*b);
        c+=.049*smoothstep(-1.,4.,v.z+.7*a);
        c+=.027*(brush(v.xz*8.)-.5)+.032*(brush(v.xz*42.)-.5);
        c-=hill*vec3(.096,.072,.04);
        c=mix(c,vec3(.992,.973,.935),smoothstep(4.,19.,-v.z));
        float shade=shading.x+shading.y*(.42+.09*cos(shading.z*32.));
        c-=vec3(.41,.29,.15)*max(-.19,shade);
        float contact=max(shadow(car,vec2(1.81,2.55)),shadow(bier,vec2(1.455,2.445)));
        c=mix(c,vec3(.17,.293,.39),contact);
        gl_FragColor=vec4(c,1.);
      }`
  })
}

function contact(width: number, len: number) {
  const shadow = new T.Mesh(
    new T.PlaneGeometry(width, len).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;void main(){
      vec2 d=abs(2.*p-1.);
      gl_FragColor=vec4(.17,.293,.39,.64*(1.-smoothstep(.21,1.,length(d*d))));
    }`
    })
  )
  shadow.position.y = 0.021
  return shadow
}

function trail(sled: boolean, side: number) {
  const n = 196
  const g = new T.PlaneGeometry(1, 1, 1, n),
    p = g.getAttribute('position')
  for (let j = 0; j <= n; j++) {
    const t = (8 * j) / n
    const { center, pos, dir, yaw } = travel(t)
    const x = sled ? center.x : pos.x,
      z = sled ? center.z : pos.z
    const a = sled ? yaw : Math.atan2(dir.x, dir.z)
    for (let k = 0; k < 2; k++) {
      const d = (sled ? 0.444 : 0.94) * side + (k - 0.5) * (sled ? 0.065 : 0.584)
      p.setXYZ(2 * j + k, x + d * Math.cos(a), 0.009, z - d * Math.sin(a))
    }
  }
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;void main(){
       float edge=abs(v.x-.5);
       float tread=step(.42,fract(v.y*93.));
       gl_FragColor=vec4(.39,.53,.645,(.08+.115*tread+.136*smoothstep(.37,.48,edge))*(1.-smoothstep(.8,1.,v.y)));
    }`
    })
  )
  mesh.frustumCulled = false
  return {
    mesh,
    update(t: number) {
      g.setDrawRange(0, 6 * Math.floor((n * t) / 8))
    }
  }
}

function powder() {
  const rng = random(816),
    n = 480,
    cloud = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(n * 3), 3)
  const size = new T.BufferAttribute(new Float32Array(n), 1)
  cloud.setAttribute('position', position)
  cloud.setAttribute('size', size)
  const particles = new T.Points(
    cloud,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float size;varying float alpha;
    void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.);
      alpha=.45*smoothstep(.23,1.,-mv.z);
      gl_PointSize=clamp(size*945./-mv.z,1.,78.);
      gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `varying float alpha;void main(){
      float amount=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(.996,.997,1.,amount*alpha);
    }`
    })
  )
  particles.frustumCulled = false
  const seeds = Array.from({ length: n }, () => [rng(), rng(), rng(), rng()])
  return {
    particles,
    update(t: number) {
      for (let j = 0; j < n; j++) {
        const [init, dx, dy, width] = seeds[j],
          life = (t * 1.67 + init) % 1
        const sign = j % 2 ? 1 : -1
        position.setXYZ(
          j,
          sign * (0.97 + dx * (0.41 + life * 0.61)),
          0.071 + dy * (0.063 + life * (1 - life) * 1.5),
          1.26 - 2.66 * dy - life * (0.8 + dx)
        )
        size.setX(j, (1 - life) * (0.055 + 0.73 * width ** 3))
      }
      position.needsUpdate = size.needsUpdate = true
    }
  }
}

export function procession(renderer: T.WebGLRenderer) {
  const stage = new T.Scene()
  stage.background = new T.Color().setRGB(0.99, 0.972, 0.935)
  const rig = new T.Group()
  rig.rotation.z = 0.069
  stage.add(rig)
  const camera = new T.PerspectiveCamera(24, 1, 0.035, 245)
  const mat = enamel(),
    { tractor, chassis, bogie, pin, roll } = snowcat(mat),
    { sled, tow, ribbon } = bier(mat)
  const treads = [trail(false, -1), trail(false, 1), trail(true, -1), trail(true, 1)]
  const shadows = groundShadows()
  const mound = drift(shadows),
    kick = scatter(),
    flecks = scatter()
  rig.add(mound.ridge, kick.clods, flecks.clods)
  const rest = contact(0.185, 0.63)
  rig.add(rest)
  const snow = powder(),
    spray = powder()
  const field = new T.Mesh(new T.PlaneGeometry(450, 450).rotateX(-Math.PI / 2), snowSurface(shadows, false))
  rig.add(field, tractor, sled, tow, pin, ...treads.map((t) => t.mesh))
  tractor.add(snow.particles)
  sled.add(spray.particles)
  spray.particles.scale.set(0.65, 0.74, 1.53)
  const local = new T.Vector3(),
    aim = new T.Vector3()
  return function draw(age: number, aspect: number, low: boolean) {
    const t = age - funeral.tow
    const close = age >= funeral.close && age < funeral.wide
    const { pos, dir, hook, ride, center, yaw, eye, tilt, rock } = travel(t)
    const elapsed = age - funeral.pin
    ribbon.fly(t, smooth(elapsed, 0, 0.38))
    const narrow = clamp((1.57 - aspect) * 0.82, 0, 1)
    const carAngle = Math.atan2(dir.x, dir.z)
    shadows.car.value.set(pos.x, pos.z, dir.x, dir.z)
    shadows.bier.value.set(center.x, center.z, Math.sin(yaw), Math.cos(yaw))
    tractor.position.copy(pos)
    tractor.rotation.y = carAngle
    // The cab pitches about axle height. Only the running gear follows the
    // snow directly; the undercarriage shadow stays on the ground.
    chassis.rotation.x = ride.pitch
    chassis.position.set(0, ride.lift + axleY * (1 - Math.cos(ride.pitch)), -axleY * Math.sin(ride.pitch))
    bogie.rotation.x = ride.trackPitch
    bogie.position.set(
      0,
      ride.trackLift + 0.55 * (1 - Math.cos(ride.trackPitch)),
      -0.55 * Math.sin(ride.trackPitch)
    )
    roll(2 * t)
    mound.compress(t)
    const hit = age < funeral.impact ? funeral.bump : funeral.impact
    kick.clods.position.copy(mound.ridge.position)
    kick.clods.rotation.y = mound.ridge.rotation.y
    kick.clods.translateX(1.27)
    kick.clods.position.y = 0.39
    kick.burst(age - hit, hit === funeral.bump ? 0.9 : 1.3, 0.86)
    snow.update(t)
    spray.update(t * 1.29)
    for (const track of treads) track.update(t)
    sled.position.copy(center)
    sled.rotation.set(rock + 0.018 * smooth(t, 5.24, 6.95), yaw, 0, 'YXZ')
    tow.position.copy(eye)
    tow.rotation.set(tilt, yaw, 0, 'YXZ')
    // Follow the bore until the bottom of the pin clears it. In free flight
    // the pin belongs to the snowfield, not the turning vehicle.
    if (age <= clearPlate) {
      const up = age <= funeral.pin ? 0 : pinFlight(age) - hook.y
      pin.position.copy(hook).addScaledVector(dir, Math.tan(ride.pitch) * up)
      pin.position.y += up
      pin.rotation.set(ride.pitch, carAngle, 0, 'YXZ')
    } else {
      const freeTime = Math.min(age, funeral.drop) - clearPlate
      const spin = freeTime / (funeral.drop - clearPlate)
      // Land in the nearer tread groove, clear of both the wheel and the following runner.
      pin.position.copy(ejection.hook).addScaledVector(ejection.dir, exitOffset + 1.31 * freeTime)
      pin.position.x += ejection.dir.z * 2.02 * freeTime
      pin.position.z -= ejection.dir.x * 2.02 * freeTime
      pin.position.y = pinFlight(age)
      pin.rotation.set(
        mix(ejection.ride.pitch, -1.5 * Math.PI, spin),
        Math.atan2(ejection.dir.x, ejection.dir.z) + 0.99 * spin,
        0,
        'YXZ'
      )
    }
    flecks.clods.position.copy(pin.position).setY(0.026)
    flecks.burst(age - funeral.drop, 0.68, 0)
    rest.position.copy(flecks.clods.position)
    rest.rotation.y = pin.rotation.y
    rest.visible = age > funeral.drop - 0.24
    rest.scale.setScalar(0.12 + 0.88 * smooth(age, funeral.drop - 0.24, funeral.drop))
    camera.aspect = aspect
    if (close) {
      const descend = smooth(age, funeral.pin + 0.24, funeral.drop)
      // Track the tow point only horizontally. Do not lock the lens to the
      // heaving body or spin it away from the pin as the driver turns.
      const target = aim.copy(hook)
      target.addScaledVector(origin.dir, -0.09 - 0.26 * descend)
      target.lerp(pin.position, 0.55 * descend)
      target.y = 0.89 + 0.16 * (1 - smooth(age, funeral.close, funeral.pin)) - 0.64 * descend
      camera.position.copy(target).addScaledVector(local.set(0.973, 0, 0.23), 2.89 + narrow * 1.08)
      camera.position.y = 1.31 + 0.63 * descend
      camera.fov = 33.8 + 20 * narrow + 9 * smooth(aspect, 1.8, 2.6)
      camera.lookAt(target)
      camera.rotateZ(-0.035)
    } else {
      const split = age >= funeral.wide
      const a = split ? smooth(t, 3.16, 7.23) : 0
      const framing = split ? -0.34 - 0.9 * a : 2.43 - 0.97 * smooth(t, 0, 1.91)
      const x = mix(framing, split ? mix(pos.x, center.x, 0.52) : (center.x + pos.x) * 0.5, narrow)
      camera.fov = 24.1 + narrow * 9.9 - (low ? 0 : 0.65 * a)
      const separation = Math.abs(center.x - pos.x)
      const fit = (separation + 4.6) / (2 * aspect * Math.tan((camera.fov * Math.PI) / 360))
      const pullBack = 3.7 + fit
      const distance = mix(split ? 17.4 : 14.65, Math.max(31, pullBack), smooth(narrow, 0.34, 0.87))
      camera.position.set(x, 4.8 + narrow * 3.3, distance)
      camera.lookAt(x, 1.03 + 0.18 * narrow, 0)
    }
    camera.updateProjectionMatrix()
    renderer.render(stage, camera)
  }
}

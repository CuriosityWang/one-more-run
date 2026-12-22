import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { Paint, noise, tau, type XYZ } from './paint'
import { clamp, mix, random, smooth } from './course'
import { silkRibbon } from './ribbon'
import { funeral } from './funeral'

const ink = 0x202631,
  body = 0x26303c,
  top = 0x384855,
  steel = 0x9caaad,
  alloy = 0xc0c6bd,
  ice = 0xe7eced
const axleY = 0.72,
  eyeZ = -2.02,
  barLength = 3.12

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
    m.box([a, 0.536, 0], [0.46, 0.886, 2.28], ink)
    for (let j = -2; j <= 2; j++) {
      const z = j * 0.57
      const scale = Math.abs(j) === 2 ? 0.93 : 0.716
      for (const [width, rad, tint] of [
        [0.49, 0.469, 0x28333a],
        [0.523, 0.335, 0x657479],
        [0.54, 0.228, body],
        [0.56, 0.091, 0x8e9696]
      ]) {
        m.pole([a - width / 2, 0.51, z], [a + width / 2, 0.51, z], rad * scale, tint, rad * scale, 22)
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
  tractor.add(m.draw(material))
  const pin = new Paint()
    .pole([0, -0.238, 0], [0, 0.235, 0], 0.029, 0x83939c, 0.029, 20)
    .pole([0, 0.222, 0], [0, 0.26, 0], 0.065, alloy, 0.063, 20)
    .draw(material)
  tractor.add(pin)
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
  tractor.add(treads)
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
  return { tractor, pin, roll }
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
  for (const side of [-1, 1]) bar.pole([0, 0, -0.135], [0.46 * side, 0, -1.756], 0.031, steel, 0.048)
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
const loose = funeral.pin - funeral.tow + 0.16
function pose(t: number) {
  const u = clamp(t / 8, 0, 1)
  const pos = bend.getPoint(u),
    dir = bend.getTangent(u)
  const hook = pos.clone().addScaledVector(dir, eyeZ)
  return { pos, dir, hook }
}
const origin = pose(loose)
const heading = new T.Vector3(-0.928, 0, 0.373).normalize()
function travel(t: number) {
  const { pos, dir, hook } = pose(t)
  const free = t - loose
  const center =
    free <= 0
      ? hook.clone().addScaledVector(heading, -barLength)
      : origin.hook.clone().addScaledVector(heading, -barLength + 1.97 * free + 0.157 * free * free)
  const yaw = Math.atan2(heading.x, heading.z) - 0.105 * smooth(free, 0.02, 2.1)
  return { pos, dir, hook, center, yaw }
}

function field() {
  const snow = new T.Mesh(
    new T.PlaneGeometry(450, 450).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      vertexShader: `varying vec3 v;
      void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 v;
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
        gl_FragColor=vec4(c,1.);
      }`
    })
  )
  return snow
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
    { tractor, pin, roll } = snowcat(mat),
    { sled, tow, ribbon } = bier(mat)
  const treads = [trail(false, -1), trail(false, 1), trail(true, -1), trail(true, 1)]
  const snow = powder(),
    spray = powder()
  rig.add(field(), tractor, sled, tow, ...treads.map((t) => t.mesh))
  tractor.add(contact(3.62, 5.1), snow.particles)
  sled.add(contact(2.91, 4.89), spray.particles)
  spray.particles.scale.set(0.65, 0.74, 1.53)
  const local = new T.Vector3(),
    aim = new T.Vector3()
  return function draw(age: number, aspect: number, low: boolean) {
    const t = age - funeral.tow
    const close = age >= funeral.close && age < funeral.wide
    const { pos, dir, hook, center, yaw } = travel(t)
    sled.visible = !close
    const elapsed = age - funeral.pin
    ribbon.fly(t, smooth(elapsed, 0, 0.38))
    const narrow = clamp((1.57 - aspect) * 0.82, 0, 1)
    const carAngle = Math.atan2(dir.x, dir.z)
    tractor.position.copy(pos)
    tractor.rotation.y = carAngle
    roll(2 * t)
    snow.update(t)
    spray.update(t * 1.29)
    for (const track of treads) track.update(t)
    sled.position.copy(center)
    sled.rotation.y = yaw
    sled.rotation.x = 0.018 * smooth(t, 5.24, 6.95)
    const fall = smooth(t - loose, 0, 0.61)
    tow.position.copy(sled.position).addScaledVector(local.set(Math.sin(yaw), 0, Math.cos(yaw)), barLength)
    tow.position.y += axleY - 0.554 * fall
    tow.rotation.set(0.14 * fall, yaw, 0, 'YXZ')
    // The retaining pin jumps vertically, tumbles and falls clear of both fork plates.
    const u = clamp(elapsed / (funeral.drop - funeral.pin), 0, 1)
    pin.position.set(
      0.098 * u,
      axleY + 2.03 * u * (1 - u) - 0.677 * u * u,
      eyeZ - 0.76 * smooth(u, 0.175, 0.82)
    )
    pin.rotation.x = -1.47 * smooth(u, 0.15, 0.99)
    pin.rotation.z = 0.18 * u
    pin.visible = age < funeral.wide
    const jolt = low ? 0 : 0.006 * Math.sin(t * 48)
    camera.aspect = aspect
    if (close) {
      tractor.updateWorldMatrix(true, false)
      const from = tractor.localToWorld(local.set(2.45 + narrow * 1.68, 1.26 + jolt, -3.33 - narrow * 0.61))
      camera.position.copy(from)
      const target = tractor.localToWorld(
        aim.set(0.038, axleY + 0.026 - 0.167 * u, eyeZ - 0.15 - 0.22 * u - 0.17 * narrow)
      )
      // The eye drops under its own weight during the brief slow-motion insert.
      tow.position.copy(hook).addScaledVector(dir, -0.71 * smooth(elapsed, 0.16, 0.99))
      tow.position.y = axleY - 0.245 * smooth(elapsed, 0.17, 0.93)
      tow.rotation.set(-0.14 * smooth(elapsed, 0.16, 0.89), carAngle - 0.137, 0, 'YXZ')
      camera.fov = 28.5 + 13 * narrow
      camera.lookAt(target)
      camera.rotateZ(-0.05)
    } else {
      const split = age >= funeral.wide
      const a = split ? smooth(t, 3.16, 7.23) : 0
      const framing = split ? -0.34 - 0.9 * a : 1.41
      const x = mix(framing, split ? mix(pos.x, center.x, 0.52) : (center.x + pos.x) * 0.5, narrow)
      camera.fov = 24.1 + narrow * 9.9 - (low ? 0 : 0.65 * a)
      const separation = Math.abs(center.x - pos.x)
      const fit = (separation + 4.6) / (2 * aspect * Math.tan((camera.fov * Math.PI) / 360))
      const pullBack = 3.7 + fit
      const distance = mix(17.4, Math.max(31, pullBack), smooth(narrow, 0.34, 0.87))
      camera.position.set(x, 4.8 + narrow * 3.3, distance)
      camera.lookAt(x, 1.03 + 0.18 * narrow, 0)
    }
    camera.updateProjectionMatrix()
    renderer.render(stage, camera)
  }
}

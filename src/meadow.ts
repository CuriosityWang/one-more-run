import * as T from 'three'
import { clamp, mix, random, smooth } from './course'
import { pairFraming } from './framing'
import { enamel, noise, Paint, tau, vignette } from './paint'
import type { Change, Input, Run } from './race'
import { skier } from './skier'
import { snowFan } from './snowFan'
import { landscape } from './valley'
import { floorY, MeadowPlay, width, wrap } from './meadowPlay'

type Mark = MeadowPlay['marks'][number]
type Rider = ReturnType<typeof skier>
type Pose = MeadowPlay['chuan']

// One repeating sheet with the shadows of nearby branches pressed into it.
// The UVs are tied to the same world-space positions as the physical snow.
function meadowFloor(marks: Mark[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  const k = canvas.width / width
  ctx.scale(k, k)
  ctx.translate(width / 2, width / 2)
  ctx.fillStyle = '#fff'
  for (const m of marks) {
    for (const shiftX of [-width, 0, width]) {
      for (const shiftZ of [-width, 0, width]) {
        const x = m.x + shiftX,
          z = m.z + shiftZ
        if (Math.max(Math.abs(x), Math.abs(z)) > width * 0.62) continue
        ctx.save()
        ctx.translate(x, z)
        ctx.rotate(0.6)
        ctx.scale(m.size, m.size)
        ctx.beginPath()
        if (m.snowman) ctx.ellipse(1, 0, 1.49, 0.61, 0, 0, tau)
        else {
          ctx.moveTo(-0.06, 0)
          for (const side of [-1, 1]) {
            for (let i = 0; i <= 18; i++) {
              const j = side < 0 ? i : 18 - i
              ctx.lineTo(j / 13, side * (1 - j / 18) * (j % 2 ? 0.28 : 0.17))
            }
          }
        }
        ctx.fill()
        ctx.restore()
      }
    }
  }
  const imprint = new T.CanvasTexture(canvas)
  imprint.wrapS = imprint.wrapT = T.RepeatWrapping
  const fabric = new T.ShaderMaterial({
    uniforms: { imprint: { value: imprint } },
    vertexShader: `
      varying vec3 v;
      void main() {
        v=(modelMatrix*vec4(position,1.)).xyz;
        float a=${tau / width};
        v.y=.74*sin((v.x+3.*v.z)*a)+.35*cos((4.*v.x-2.*v.z)*a)+.19*sin((5.*v.x+6.*v.z)*a);
        gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
      }`,
    fragmentShader: `
      uniform sampler2D imprint;
      varying vec3 v;
      ${noise}
      void main() {
        vec2 loc=v.xz;
        float shade=texture2D(imprint,vec2(.5)+loc*vec2(1.,-1.)/${width}.).a;
        float grain=brush(loc*vec2(23.,24.));
        float clouds=brush(loc*.043+.16*brush(loc*.48));
        float ripple=brush(loc*vec2(.19,.93)+.24*clouds);
        vec3 c=mix(vec3(1.,.989,.94),vec3(.60,.759,.98),.46*clouds+.29*ripple+.12*v.y);
        c=mix(c,vec3(.44,.63,.87),shade*.63);
        c+=.058*(grain-.46)+.025*(brush(loc*2.6)-.52);
        c+=smoothstep(.912,.99,grain)*vec3(.44,.4,.35)*(1.-shade);
        gl_FragColor=vec4(haze(c,v),1.);
      }`
  })
  const surface = new T.Mesh(new T.PlaneGeometry(330, 330, 224, 224).rotateX(-Math.PI / 2), fabric)
  return { surface, imprint }
}

function snowman(mat: T.Material) {
  const p = new Paint()
  p.oval([0, 0.52, 0], [0.69, 0.69, 0.69], 0xf7faff)
  p.oval([0, 1.36, 0], [0.51, 0.53, 0.51], 0xfaf9f1)
  p.oval([0, 2, 0], [0.396, 0.394, 0.396], 0xfff9ee)
  for (const side of [-1, 1]) {
    p.oval([0.169 * side, 2.07, 0.355], [0.053, 0.065, 0.044], 0x342b25)
    p.pole([0.39 * side, 1.44, 0], [0.98 * side, 1.72, 0], 0.049, 0x745345, 0.027)
    p.pole([0.81 * side, 1.64, 0], [0.8 * side, 1.87, 0], 0.03, 0x725240, 0.014)
    p.oval([side * 0.255, 1.96, 0.295], [0.067, 0.041, 0.036], 0xff967c)
  }
  for (let i = -2; i <= 2; i++)
    p.oval([i * 0.067, 1.848 + i * i * 0.014, 0.361], [0.019, 0.022, 0.021], 0x422323)
  for (let i = 0; i < 3; i++)
    p.oval([0, 1.49 - i * 0.18, 0.487 - i * i * 0.006], [0.062, 0.062, 0.058], 0x3a2932)
  p.pole([0, 1.98, 0.35], [0.074, 1.95, 0.755], 0.075, 0xff821e, 0.012)
  p.oval([0, 1.722, 0], [0.437, 0.119, 0.439], 0xd4341f)
  p.curved(
    [
      [0.29, 1.69, 0.27],
      [0.42, 1.465, 0.31],
      [0.485, 1.1, 0.42]
    ],
    0.105,
    0xd4341f
  )
  p.curved(
    [
      [0.485, 1.13, 0.41],
      [0.485, 1.09, 0.42],
      [0.485, 1.05, 0.42]
    ],
    0.106,
    0xffdd69
  )
  const figure = p.draw(mat)
  const hat = new Paint()
  hat.pole([0, 0.02, 0], [0, 0.077, 0], 0.515, 0x1a2738, 0.515, 20)
  hat.pole([0, 0.06, 0], [0, 0.56, 0], 0.327, 0x223244, 0.378, 20)
  hat.pole([0, 0.08, 0], [0, 0.218, 0], 0.343, 0xda411f, 0.359, 20)
  hat.oval([0.085, 0.552, 0], [0.32, 0.045, 0.337], 0xfff9ea)
  return { figure, hat: hat.draw(mat) }
}

function visitors(scene: T.Scene, model: MeadowPlay, mat: T.Material, blue: Rider, orange: Rider) {
  const { figure, hat } = snowman(mat)
  scene.add(hat)
  const start = new T.Vector3()
  const crown = new T.Vector3()
  const head = (actor: Rider) => actor.head.localToWorld(crown.set(0, 0.305, 0.02))
  const visitors = model.marks
    .filter((m) => m.snowman)
    .map((m, j) => {
      const friend = figure.clone(),
        cap = hat.clone()
      cap.position.y = 2.2
      cap.rotation.z = 0.13
      friend.add(cap)
      friend.rotation.y = j ? j * 2.39 : -0.15
      scene.add(friend)
      return { friend, cap, m }
    })
  return (x: number, z: number) => {
    for (const { friend, cap, m } of visitors) {
      const dx = wrap(m.x - x),
        dz = wrap(m.z - z)
      const distance = Math.hypot(dx, dz)
      const age = model.run.time - m.hit
      const scale = m.size * (1 - smooth(distance, 86, 126))
      friend.visible = scale > 0 && !(Math.abs(dx) < 0.65 && Math.abs(dz) < 0.65)
      if (!friend.visible) continue
      friend.position.set(x + dx, floorY(m.x, m.z), z + dz)
      friend.scale.setScalar(scale)
      friend.rotation.z = 0.3 * Math.sin(age * 13) * Math.exp(-3 * age)
      cap.visible = age >= 6
    }
    const source = model.hatSource,
      elapsed = model.run.time - model.hatAt
    hat.visible = !!model.hat
    if (!hat.visible) return
    const from = model.hat < 0 ? blue : orange,
      to = model.hat < 0 ? orange : blue
    const progress = smooth(elapsed, 0, 0.32),
      arc = 4 * progress * (1 - progress)
    if (source)
      start.set(
        x + wrap(source.x - x),
        floorY(source.x, source.z) + 2.2 * source.size,
        z + wrap(source.z - z)
      )
    else start.copy(head(from))
    hat.position.lerpVectors(start, head(to), progress)
    hat.position.y += 0.91 * arc
    to.head.getWorldQuaternion(hat.quaternion)
    hat.rotateZ(-0.07 + 0.72 * arc)
    hat.scale.setScalar(mix(1, 0.78, progress) * (1 - smooth(elapsed, 5.82, 6)))
  }
}

function forest(scene: T.Scene, model: MeadowPlay, atlas: T.Texture) {
  const mat = new T.ShaderMaterial({
    uniforms: { atlas: { value: atlas }, eye: { value: new T.Vector3() } },
    vertexShader: `
      uniform vec3 eye;
      varying vec2 tex;
      varying vec3 v;
      varying float fade;
      void main(){
        vec3 root=instanceMatrix[3].xyz;
        float size=instanceMatrix[0].x;
        vec3 right=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]);
        float sway=instanceMatrix[0].y;
        v=root+size*(position.x*right+vec3(0.,position.y,0.)+right*sway*uv.y*uv.y);
        tex=uv;
        float along=dot(root.xz-eye.xz,vec2(-viewMatrix[0][2],-viewMatrix[2][2]));
        float behind=smoothstep(-3.6,-.45,along);
        float crossAxis=abs(dot(root-eye,right));
        fade=mix(smoothstep(2.2,3.6+size*.22,crossAxis),1.,behind);
        fade*=1.-smoothstep(96.,136.,distance(root.xz,eye.xz));
        gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
      }`,
    fragmentShader: `
      varying vec2 tex;
      varying vec3 v;
      varying float fade;
      uniform sampler2D atlas;
      ${noise}
      void main(){
        vec4 col=texture2D(atlas,tex);
        if(col.a<.36 || hash(floor(gl_FragCoord.xy))>=fade) discard;
        gl_FragColor=vec4(haze(col.rgb*vec3(1.,.986,1.07)*(.87+.17*tex.y),v),1.);
      }`
  })
  const trees = model.marks.filter((m) => !m.snowman)
  const crossSections = [
    [0, 588, 287],
    [596, 952, 774],
    [955, 1536, 1096]
  ]
  const groups = crossSections.map(([left, right, mid], index) => {
    const g = new T.PlaneGeometry(1, 1, 1, 6)
    const pos = g.getAttribute('position'),
      uv = g.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) {
      const pix = mix(left, right, uv.getX(i))
      pos.setXY(i, (pix - mid) / 930, uv.getY(i) - 0.057)
      uv.setX(i, pix / 1536)
    }
    const marks = trees.filter((m, j) => j % 3 === index)
    const mesh = new T.InstancedMesh(g, mat, marks.length)
    mesh.frustumCulled = false
    scene.add(mesh)
    return { marks, mesh }
  })
  const transform = new T.Matrix4()
  return (x: number, z: number) => {
    mat.uniforms.eye.value.set(x, 0, z)
    for (const { marks, mesh } of groups) {
      let j = 0
      for (const m of marks) {
        const dx = wrap(m.x - x),
          dz = wrap(m.z - z)
        if (dx * dx + dz * dz > 136 * 136) continue
        const age = model.run.time - m.hit
        transform.makeTranslation(x + dx, floorY(m.x, m.z), z + dz)
        transform.elements[0] = m.size
        transform.elements[1] = 0.051 * Math.sin(age * 11) * Math.exp(-2.7 * age)
        mesh.setMatrixAt(j++, transform)
      }
      mesh.count = j
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}

// Striped paper balloons above the valley. Build a single mesh per balloon.
function balloon(color: number, mat: T.Material) {
  const p = new Paint()
  for (let i = 0; i < 12; i++) {
    const g = new T.SphereGeometry(1, 5, 16, (i * tau) / 12, tau / 12, 0, 2.94)
    const pos = g.getAttribute('position')
    for (let j = 0; j < pos.count; j++) {
      const r = (1 + 0.29 * pos.getY(j)) * (1 + 0.045 * Math.sin(Math.PI * g.getAttribute('uv').getX(j)))
      pos.setXYZ(j, pos.getX(j) * r, pos.getY(j) * 1.25, pos.getZ(j) * r)
    }
    g.computeVertexNormals()
    p.add(g, i % 2 ? color : 0xffefbe)
  }
  p.pole([0, -1.65, 0], [0, -1.46, 0], 0.105, 0x67432b, 0.14)
  p.pole([0, -1.465, 0], [0, -1.44, 0], 0.155, 0xf4b055)
  p.oval([0, -1.316, 0], [0.054, 0.102, 0.063], 0xffcd4c)
  for (const side of [-0.1, 0.1])
    for (const z of [-0.1, 0.1]) {
      p.pole([side, -1.43, z], [side * 1.6, -1.2, z * 1.6], 0.009, 0x47372d)
    }
  return p.draw(mat)
}

function shadow(scene: T.Scene) {
  const disk = new T.Mesh(
    new T.PlaneGeometry(1.8, 3.6).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { light: { value: 1 } },
      vertexShader: `varying vec2 p;
    void main(){
      p=2.*uv-1.;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `varying vec2 p;
    uniform float light;
    void main(){gl_FragColor=vec4(.24,.34,.55,(1.-smoothstep(.04,1.,length(p)))*light);}`
    })
  )
  scene.add(disk)
  return (at: Pose, lift: number) => {
    const { x, z, heading } = at
    const a = 0.7 * Math.sin(heading),
      b = 0.7 * Math.cos(heading)
    disk.position.set(x + 0.09 + lift * 0.4, floorY(x, z) + 0.025, z + 0.04 + lift * 0.17)
    disk.rotation.set(
      Math.atan((floorY(x + a, z - b) - floorY(x - a, z + b)) / 1.4),
      -heading,
      Math.atan((floorY(x + b, z + a) - floorY(x - b, z - a)) / 1.4),
      'YXZ'
    )
    disk.material.uniforms.light.value = 0.41 - lift * 0.12
  }
}

function trail(scene: T.Scene, color: number) {
  // Retain actual tracks for a full turn and a second pass over the drawing.
  const count = 640,
    mesh = new T.PlaneGeometry(1, 1, 1, count - 1)
  const pos = mesh.getAttribute('position')
  const shade = new T.BufferAttribute(new Float32Array(2 * count), 1)
  mesh.setAttribute('tint', shade)
  const path = new T.Mesh(
    mesh,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { ink: { value: new T.Color(color) } },
      vertexShader: `
      varying float u,v,a;attribute float tint;
      void main(){
        u=uv.x*2.-1.;
        v=uv.y;
        a=tint;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying float u,v,a;uniform vec3 ink;
      void main(){
        if(a<.6)discard;
        float line=1.-smoothstep(.042,.16,abs(abs(u)-.58));
        float flare=1.-smoothstep(.0,.022,1.-v);
        gl_FragColor=vec4(mix(ink,vec3(1.,.94,.72),flare*.78),
          (.19+.55*line)*smoothstep(.0,.38,v)*(1.-smoothstep(.75,1.,abs(u))));
      }`
    })
  )
  path.frustumCulled = false
  scene.add(path)
  let x0 = 0,
    z0 = 0,
    rows = 0
  return (at: Pose, air: boolean) => {
    const { x, z, heading } = at
    if (rows && Math.hypot(x - x0, z - z0) < 0.31) return
    x0 = x
    z0 = z
    pos.array.copyWithin(6, 0, pos.array.length - 6)
    shade.array.copyWithin(2, 0, shade.array.length - 2)
    const s = Math.sin(heading),
      c = Math.cos(heading)
    for (let i = 0; i < 2; i++) {
      const d = (i - 0.5) * 0.78
      const a = x - 0.77 * s + c * d,
        b = z + 0.77 * c + s * d
      pos.setXYZ(i, a, floorY(a, b) + 0.023, b)
      shade.setX(i, air ? 0 : 1)
    }
    pos.needsUpdate = shade.needsUpdate = true
    rows = Math.min(count, rows + 1)
    mesh.setDrawRange(0, (rows - 1) * 6)
  }
}

function powder(scene: T.Scene, model: MeadowPlay) {
  const rand = random(17),
    n = 1100
  const g = new T.BufferGeometry(),
    point = new T.BufferAttribute(new Float32Array(n * 3), 3),
    scale = new T.BufferAttribute(new Float32Array(n), 1)
  g.setAttribute('position', point)
  g.setAttribute('scale', scale)
  const dust = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { pixels: { value: 0 } },
      vertexShader: `
      attribute float scale;uniform float pixels;varying float opacity;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        opacity=smoothstep(.5,1.8,-eye.z);
        gl_PointSize=clamp(pixels*scale/max(.1,-eye.z),.5,68.);
      }`,
      fragmentShader: `
      varying float opacity;
      void main(){
        float r=distance(gl_PointCoord,vec2(.5));
        gl_FragColor=vec4(mix(vec3(1.),vec3(.72,.83,.99),r*1.8),opacity*(1.-smoothstep(.12,.5,r)));
      }`
    })
  )
  dust.frustumCulled = false
  scene.add(dust)
  const grains = Array.from({ length: n }, () => [rand(), rand(), rand(), rand()])
  return (pixels: number) => {
    dust.material.uniforms.pixels.value = pixels
    const t = model.run.time
    let j = 0
    for (const m of model.marks) {
      const age = t - m.hit
      if (age > 1.15 || j >= 500) continue
      const x = model.chuan.x + wrap(m.x - model.chuan.x),
        z = model.chuan.z + wrap(m.z - model.chuan.z)
      for (let k = 0; k < 250; k++) {
        const [a, b, c, d] = grains[k]
        const u = age - a * 0.23
        if (u < 0) continue
        const h = m.snowman ? u * (4 * b - 6 * u) : 1.66 + 2 * b - 6 * u * u
        if (h < 0) continue
        const radius = (0.4 + 2.3 * u) * d + 0.1
        point.setXYZ(j, x + radius * Math.cos(c * tau), floorY(x, z) + h, z + radius * Math.sin(c * tau))
        scale.setX(j++, (0.08 + 0.52 * d ** 3) * (1 - u))
      }
    }
    for (const [at, r, side] of [
      [model.chuan, model.run.blue, 1],
      [model.xiao, model.run.orange, -1]
    ] as const) {
      const sin = Math.sin(at.heading),
        cos = Math.cos(at.heading)
      // A few of the clumps that hit a skier tumble over the shoulders,
      // carrying forward until they drop behind the tips.
      if (side === model.dustOn && t - model.dustAt < 0.95) {
        for (let k = 0; k < 75; k++) {
          const [a, b, c, d] = grains[k + 890]
          const u = t - model.dustAt - a * 0.18
          if (u < 0 || u > 0.72) continue
          const across = (c - 0.5) * (0.9 + 1.7 * u),
            behind = -0.6 + 5 * u * u
          const x = at.x + across * cos - behind * sin,
            z = at.z + across * sin + behind * cos
          point.setXYZ(j, x, floorY(at.x, at.z) + r.lift + 2.13 + 0.53 * b - 5 * u * u, z)
          scale.setX(j++, (0.054 + 0.25 * d ** 3) * (1 - u / 0.72))
        }
      }
      if (r.airDuration) continue
      const spray = 1 + Math.abs(r.lean) * 1.5 + 2 * r.landing
      for (let k = 0; k < 135; k++) {
        const [a, b, c, d] = grains[k + 670]
        const age = (a + t * 2.95) % 1
        const across = (b - 0.5) * (0.39 + 1.76 * age) - age * r.lean * 1.1
        const behind = 0.59 + age * 0.27 * r.speed
        const x = at.x + across * cos - behind * sin,
          z = at.z + across * sin + behind * cos
        point.setXYZ(j, x, floorY(x, z) + 0.06 + age * (1 - age) * c * spray, z)
        scale.setX(j++, (0.025 + 0.12 * d * spray) * (1 - age))
      }
    }
    point.needsUpdate = scale.needsUpdate = true
    g.setDrawRange(0, j)
  }
}

export function meadow(
  renderer: T.WebGLRenderer,
  sky: T.Texture,
  trees: T.Texture,
  action: (cue: Change, run: Run) => void
) {
  const model = new MeadowPlay(action)
  const { run } = model
  const scene = new T.Scene(),
    view = new T.PerspectiveCamera(56, 1, 0.06, 1000)
  const post = vignette(),
    world = landscape(sky)
  const mat = enamel(),
    fabric = enamel(true)
  const a = skier(true, fabric),
    b = skier(false, fabric)
  const { surface, imprint } = meadowFloor(model.marks)
  scene.add(world.stage, surface, a.root, b.root)
  const grove = forest(scene, model, trees),
    friends = visitors(scene, model, mat, a, b)
  const flakes = powder(scene, model)
  const toss = snowFan(scene, a, b),
    fit = pairFraming()
  const trailA = trail(scene, 0x328bd8),
    trailB = trail(scene, 0xed7826)
  const shadowA = shadow(scene),
    shadowB = shadow(scene)
  const balloons = [0xda3820, 0x1089a9, 0xffa120].map((color, j) => {
    const object = balloon(color, mat)
    scene.add(object)
    object.scale.setScalar(4.5 + j)
    return object
  })
  const look = new T.Vector3()
  function body(person: Rider, at: Pose, blue: boolean) {
    const r = blue ? run.blue : run.orange
    const { x, z, heading } = at
    const a = 0.7 * Math.sin(heading),
      b = 0.7 * Math.cos(heading)
    const pitch = Math.atan((floorY(x + a, z - b) - floorY(x - a, z + b)) / 1.4)
    const air = Math.sin((Math.PI * r.airTime) / (r.airDuration || 1))
    const side = blue ? 1 : -1
    person.root.position.set(x, floorY(x, z) + r.lift + 0.019, z)
    person.root.rotation.set(pitch * (1 - air) - air * 0.14, -heading + air * 0.33 * side, 0, 'YXZ')
    const age = run.time - model.dustAt,
      dust = smooth(age, 0.11, 0.27) * (1 - smooth(age, 0.31, 0.63))
    person.pose(
      run,
      run.time + (blue ? 0 : 0.42),
      side * (0.35 + 0.53 * air + 0.35 * Math.sin(run.time * 2)),
      air,
      0,
      model.dustOn === side ? dust * 0.45 : 0
    )
  }
  function tick(dt: number, input: Input) {
    model.tick(dt, input)
    trailA(model.chuan, !!run.blue.airDuration)
    trailB(model.xiao, !!run.orange.airDuration)
  }
  let last = 0
  function draw(aspect: number, low: boolean) {
    const { chuan: me, xiao: pal } = model
    const t = run.time
    const width = renderer.domElement.width,
      height = renderer.domElement.height
    if (post.target.width !== width || post.target.height !== height) post.resize(width, height)
    const dt = t - last
    last = t
    view.aspect = aspect
    const narrow = clamp(1.5 - aspect, 0, 1)
    const circle = low ? 0 : model.circle
    const h = low ? me.heading : model.cameraHeading
    const right = Math.cos(h),
      forward = Math.sin(h)
    const dist = mix(6.3 + narrow * 3.2, 2.5, circle)
    const midX = mix(mix(me.x, pal.x, 0.47), me.x + Math.cos(me.heading) * model.radius, circle),
      midZ = mix(mix(me.z, pal.z, 0.47), me.z + Math.sin(me.heading) * model.radius, circle)
    const y = floorY(midX, midZ)
    const air = run.blue.lift
    const crane = ((Math.abs(model.radius) + 5.3) * 1.93 * circle) / Math.min(aspect * 1.12, 1)
    const offset = 1.05 * (1 - circle)
    view.position.set(
      midX - forward * dist + right * offset,
      y + 2.5 + air * 0.39 + crane,
      midZ + right * dist + forward * offset
    )
    look.set(
      midX + forward * 2 * (1 - circle) + right * offset * 0.85,
      y + 1 + air * 0.64,
      midZ - right * 2 * (1 - circle) + forward * offset * 0.85
    )
    view.lookAt(look)
    if (!low) view.rotateZ(-0.056 * run.blue.lean * (1 - circle))
    view.fov = 53 + 13 * narrow + (low ? 0 : 6 * run.blue.tuck + 3 * run.blue.stomp)
    view.updateProjectionMatrix()
    body(a, me, true)
    body(b, pal, false)
    shadowA(me, run.blue.lift)
    shadowB(pal, run.orange.lift)
    fit(view, a, b, dt, 1)
    surface.position.set(Math.round(midX), 0, Math.round(midZ))
    world.sky.position.copy(view.position)
    world.light.value = 0.13
    grove(me.x, me.z)
    friends(me.x, me.z)
    for (let j = 0; j < balloons.length; j++) {
      const flight = balloons[j]
      const angle = -0.21 + j * 2.38 + t * 0.014
      flight.position.set(
        midX + Math.sin(angle) * (63 + 17 * j),
        14 + j * 5 + 1.85 * Math.sin(t * 0.34 + j),
        midZ - Math.cos(angle) * (63 + 17 * j)
      )
      flight.rotation.z = 0.039 * Math.sin(t * 0.55 + j)
    }
    flakes(height)
    toss(run, view, height)
    const u = post.u
    u.era.value = 1
    u.sunset.value = 0.56
    u.memory.value = 0.49
    u.speed.value = low ? 0 : run.blue.tuck * 0.4
    u.glow.value = air * 0.25
    u.travel.value = run.blue.s
    u.powder.value = low || run.prank.result !== 'hit' ? 0 : run.prank.flinch
    renderer.setRenderTarget(post.target)
    renderer.render(scene, view)
    renderer.setRenderTarget(null)
    renderer.render(post.scene, post.camera)
  }
  function dispose() {
    post.target.dispose()
    imprint.dispose()
    const materials = new Set<T.Material>()
    for (const s of [scene, post.scene]) {
      s.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Sprite || o instanceof T.Points) {
          if (o instanceof T.InstancedMesh) o.dispose()
          if (!(o instanceof T.Sprite)) o.geometry.dispose()
          materials.add(o.material)
        }
      })
    }
    for (const material of materials) {
      if ('map' in material && material.map instanceof T.CanvasTexture) material.map.dispose()
      material.dispose()
    }
  }
  return {
    run,
    tick,
    draw,
    dispose,
    get hint() {
      return model.hint
    },
    get canSpray() {
      return model.canSpray
    }
  }
}

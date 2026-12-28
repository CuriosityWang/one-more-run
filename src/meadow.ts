import * as T from 'three'
import { clamp, mix, random, smooth } from './course'
import { pairFraming } from './framing'
import { enamel, noise, Paint, tau, vignette } from './paint'
import type { Input } from './race'
import { skier } from './skier'
import { crossing } from './parkCrossing'
import { parkLift } from './parkLift'
import { snowChute } from './parkBall'
import { sharedPole } from './parkTow'
import { woodenSled } from './parkSled'
import { snowSlide } from './parkSlide'
import { springboards } from './parkRocker'
import { almanac } from './parkWeather'
import { rideTime } from './chairlift'
import { trail } from './fieldTracks'
import { fieldFans } from './snowFan'
import { landscape } from './valley'
import { MeadowPlay, type MeadowAction } from './meadowPlay'
import { floorY, distance, rail, roof } from './snowPark'
import { meadowFloor, landmarks, lowSpruce } from './parkScenery'
import { shakeTime, driftHeight } from './lowBranches'

type Mark = MeadowPlay['marks'][number]
type Rider = ReturnType<typeof skier>
type Pose = MeadowPlay['chuan']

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
  hat.pole([0, 0.08, 0], [0, 0.218, 0], 0.343, 0xffcd62, 0.359, 20)
  hat.oval([0.085, 0.552, 0], [0.32, 0.045, 0.337], 0xfff9ea)
  return { figure, hat: hat.draw(mat) }
}

function visitors(scene: T.Scene, model: MeadowPlay, mat: T.Material, blue: Rider, orange: Rider) {
  const { figure, hat } = snowman(mat)
  scene.add(hat)
  const start = new T.Vector3()
  const end = new T.Vector3()
  const { duel, park } = model
  const people = park.snowmen.map((m, j) => {
    const friend = figure.clone()
    friend.rotation.y = j ? j * 0.47 : -0.15
    scene.add(friend)
    friend.position.set(m.x, floorY(m.x, m.z), m.z)
    return { friend, m }
  })
  function head(at: typeof duel.owner, v: T.Vector3) {
    if ('snowman' in at) return v.set(at.x, floorY(at.x, at.z) + 2.22, at.z)
    return (at === model.chuan ? blue : orange).head.localToWorld(v.set(0, 0.31, 0.02))
  }
  return () => {
    const time = model.run.time
    for (const { friend, m } of people) {
      const age = time - m.hit
      const d = distance(model.chuan, m)
      friend.visible = d < 157
      friend.rotation.x = -0.12 * (1 - smooth(d, 2.5, 8))
      friend.rotation.z = 0.28 * Math.sin(age * 13) * Math.exp(-3 * age)
    }
    const flight = duel.hatFlight
    const to = flight?.to ?? duel.owner
    head(to, end)
    hat.visible = Math.hypot(model.chuan.x - end.x, model.chuan.z - end.z) < 155
    if (!hat.visible) return
    const u = flight ? smooth(time - flight.at, 0, flight.duration) : 1
    const arc = 4 * u * (1 - u)
    if (flight) head(flight.from, start)
    hat.position.lerpVectors(start, end, u)
    hat.position.y += arc * 1.18
    const wobble = flight ? 0 : Math.sin((time - duel.landed) * 19) * Math.exp(-4 * (time - duel.landed))
    if ('snowman' in to) hat.rotation.set(0, 0, 0.13)
    else (to === model.chuan ? blue : orange).head.getWorldQuaternion(hat.quaternion)
    hat.rotateZ(-0.1 + 0.85 * arc + wobble * 0.44)
    hat.rotateX(arc * 0.56)
    hat.scale.setScalar('snowman' in to ? 1 : 0.82 + 0.18 * arc)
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
        // Use the line from the actual camera to Chuan. Its lateral
        // offset changes while the two skiers overtake one another.
        vec2 ray=eye.xz-cameraPosition.xz;
        float f=clamp(dot(root.xz-cameraPosition.xz,ray)/max(.01,dot(ray,ray)),0.,1.);
        float radius=mix(1.42+size*.34,.95+size*.18,f);
        float clear=distance(root.xz,cameraPosition.xz+f*ray);
        fade=step(radius,clear + step(.999,f)*radius);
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
        if(col.a<.36 || fade<.03) discard;
        col.rgb=mix(vec3(.887,.888,.965),col.rgb,smoothstep(.03,.92,fade));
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
        const dx = m.x - x,
          dz = m.z - z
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
    disk.position.set(x + 0.09 + lift * 0.4, at.ground + 0.047, z + 0.04 + lift * 0.17)
    disk.rotation.set(
      Math.atan((at.surface(x + a, z - b) - at.surface(x - a, z + b)) / 1.4),
      -heading,
      Math.atan((at.surface(x + b, z + a) - at.surface(x - b, z - a)) / 1.4),
      'YXZ'
    )
    disk.visible = lift < 3.4 && (!at.seated || at.sleigh > 0)
    disk.material.uniforms.light.value = 0.41 - lift * 0.12
  }
}

function powder(scene: T.Scene, model: MeadowPlay) {
  const rand = random(17),
    n = 1650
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
    const ball = model.ball
    if (ball.broken && t - ball.burstAt < 1.13) {
      for (let k = 0; k < 555; k++) {
        const [a, b, c, d] = grains[1000 + k]
        const age = t - ball.burstAt - a * 0.085
        if (age < 0 || age > 1) continue
        const wide = (1.17 + 5.3 * age) * b
        const x = ball.x + wide * Math.cos(c * tau)
        const z = ball.z + wide * Math.sin(c * tau) - age * 4.42
        const y = ball.y + 2.16 * d - 1.41 + age * (3.21 * d - 6.8 * age)
        if (y < floorY(x, z)) continue
        point.setXYZ(j, x, y, z)
        scale.setX(j++, (0.08 + 0.54 * a) * (1 - age) ** 2)
      }
    }
    for (const m of [...model.park.snowmen, ...model.park.branches]) {
      const branch = 'tree' in m
      const age = t - (branch ? m.tree.hit + shakeTime : m.hit)
      if (age > 1.15 || j >= 500) continue
      const x = m.x,
        z = m.z
      const y = floorY(x, z)
      for (let k = 0; k < 250; k++) {
        const [a, b, c, d] = grains[k]
        const u = age - a * (branch ? 0.107 : 0.23)
        if (u < 0) continue
        const h = branch ? driftHeight(u + shakeTime) + b - 0.67 : u * (4 * b - 6 * u)
        if (h < 0) continue
        const radius = (branch ? 0.87 + u * 1.44 : 0.4 + 2.3 * u) * d + 0.1
        point.setXYZ(j, x + radius * Math.cos(c * tau), y + h, z + radius * Math.sin(c * tau))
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
      if (t - at.buriedAt < 0.95) {
        for (let k = 0; k < 75; k++) {
          const [a, b, c, d] = grains[k + 890]
          const u = t - at.buriedAt - a * 0.18
          if (u < 0 || u > 0.72) continue
          const across = (c - 0.5) * (0.9 + 1.7 * u),
            behind = -0.6 + 5 * u * u
          const x = at.x + across * cos - behind * sin,
            z = at.z + across * sin + behind * cos
          point.setXYZ(j, x, at.y + 2.13 + 0.53 * b - 5 * u * u, z)
          scale.setX(j++, (0.054 + 0.25 * d ** 3) * (1 - u / 0.72))
        }
      }
      if (r.airDuration || (at.seated && !at.sleigh) || r.lift > 0.1 || r.speed < 1) continue
      const spray = 1 + Math.abs(r.lean) * 1.5 + 2 * r.landing
      for (let k = 0; k < 135; k++) {
        const [a, b, c, d] = grains[k + 670]
        const age = (a + t * 2.95) % 1
        const across = (b - 0.5) * (0.39 + 1.76 * age) - age * r.lean * 1.1
        const behind = 0.59 + age * 0.27 * r.speed
        const x = at.x + across * cos - behind * sin,
          z = at.z + across * sin + behind * cos
        point.setXYZ(j, x, at.surface(x, z) + 0.06 + age * (1 - age) * c * spray, z)
        scale.setX(j++, (0.025 + 0.12 * d * spray) * (1 - age))
      }
    }
    point.needsUpdate = scale.needsUpdate = true
    g.setDrawRange(0, j)
  }
}

export function meadow(renderer: T.WebGLRenderer, sky: T.Texture, trees: T.Texture, action: MeadowAction) {
  const model = new MeadowPlay(action)
  const { run } = model
  const scene = new T.Scene(),
    view = new T.PerspectiveCamera(56, 1, 1.2, 1000)
  const post = vignette(),
    world = landscape(sky)
  const mat = enamel(),
    fabric = enamel(true)
  const a = skier(true, fabric),
    b = skier(false, fabric)
  const { imprint, shadow: ballShade, dawn } = meadowFloor(scene, model.marks)
  const weather = almanac(scene, model, mat, post, dawn)
  const ballArt = snowChute(scene, mat, model, ballShade)
  const pole = sharedPole(scene, mat, a, b)
  const toboggan = woodenSled(scene, mat, model)
  const front = snowSlide(scene, mat, model)
  const boards = springboards(scene, mat, model)
  scene.add(world.stage, a.root, b.root)
  landmarks(scene, mat)
  const tracks = crossing(scene, mat, model)
  const chairs = parkLift(scene, mat, model)
  const branches = lowSpruce(scene, mat, model.park.branches)
  const grove = forest(scene, model, trees),
    friends = visitors(scene, model, mat, a, b)
  const flakes = powder(scene, model)
  const toss = fieldFans(scene, model.duel),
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
  let lowMotion = false
  function body(person: Rider, at: Pose, blue: boolean) {
    const r = blue ? run.blue : run.orange
    const { x, z, heading } = at
    const a = 0.7 * Math.sin(heading),
      b = 0.7 * Math.cos(heading)
    const pitch = Math.atan((at.surface(x + a, z - b) - at.surface(x - a, z + b)) / 1.4)
    const air = Math.max(0, Math.sin((Math.PI * r.airTime) / (r.airDuration || 1)))
    const side = blue ? 1 : -1
    person.root.position.set(x, at.y + 0.019, z)
    const bank = Math.atan((at.surface(x + b, z + a) - at.surface(x - b, z - a)) / 1.4)
    const grounded = (1 - air) * (1 - at.seated)
    person.root.rotation.set(
      pitch * grounded + r.pitch * air * 0.5 + at.sleigh * model.sled.tilt,
      -heading + (lowMotion ? 0 : r.spin) + air * 0.28 * side,
      bank * grounded,
      'YXZ'
    )
    const age = run.time - at.buriedAt,
      dust = smooth(age, 0.11, 0.27) * (1 - smooth(age, 0.31, 0.63))
    person.pose(
      run,
      run.time + (blue ? 0 : 0.42),
      side * (0.35 + 0.53 * air + 0.35 * Math.sin(run.time * 2)),
      air,
      0,
      Math.max(at.impact * 0.32, dust * 0.55),
      0,
      undefined,
      blue,
      at
    )
  }
  function tick(dt: number, input: Input) {
    model.tick(dt, input)
    if (model.lift.riding || (model.sled.riding && model.sled.speed < 1.5)) return
    trailA(model.chuan, !!run.blue.airDuration || model.sled.bounce > 0.03)
    trailB(model.xiao, !!run.orange.airDuration || model.sled.bounce > 0.03)
  }
  let last = 0
  let restAngle = 0,
    sledView = 0,
    seesawFrame = 0,
    restSign = 1,
    sideView = 0,
    anticipate = 0
  const railView = new T.Vector3()
  function draw(aspect: number, low: boolean) {
    const { chuan: me, xiao: pal } = model
    const t = run.time
    lowMotion = low
    const width = renderer.domElement.width,
      height = renderer.domElement.height
    if (post.target.width !== width || post.target.height !== height) post.resize(width, height)
    const dt = t - last
    last = t
    view.aspect = aspect
    const narrow = clamp(1.5 - aspect, 0, 1)
    const circle = low ? 0 : model.circle
    if (!me.rest) restSign = Math.sign(run.orange.x * run.gap) || 1
    restAngle = mix(
      restAngle,
      me.rest ? restSign * (low ? 0.38 : 0.93) : 0,
      1 - Math.exp(-dt * (me.rest ? 1.45 : 4.8))
    )
    const h = model.cameraHeading - restAngle
    const right = Math.cos(h),
      forward = Math.sin(h)
    const dist = mix(6.3 + narrow * 3.2, 2.5, circle) + Math.abs(restAngle)
    const near = (1 - smooth(distance(me, pal), 7.4, 14)) * (1 - smooth(Math.abs(me.y - pal.y), 3.2, 7))
    const midX = mix(mix(me.x, pal.x, 0.43 * near), me.x + Math.cos(me.heading) * model.radius, circle),
      midZ = mix(mix(me.z, pal.z, 0.43 * near), me.z + Math.sin(me.heading) * model.radius, circle)
    const y = me.y
    const air = smooth(run.blue.lift, 0.2, 2.3)
    const jump = me.airborne && me.jump === 'roof'
    const over =
      !low && jump
        ? smooth(run.blue.airTime, 0, 0.5) * smooth(run.blue.airDuration - run.blue.airTime, 0.04, 0.85)
        : 0
    // Low route: let the other skier cross the sky above the train. We
    // keep looking down the trail and ease back before reaching the arch.
    const glance =
      smooth(pal.y - y, 8, 15) *
      smooth(me.s, roof.eave - 32, roof.eave - 8) *
      (1 - smooth(me.s, rail.s - 3, rail.s + 10)) *
      smooth(right, 0.5, 0.92) *
      (1 - smooth(Math.abs(me.x - pal.x), 23, 35)) *
      (1 - circle)
    const aside = clamp(pal.x - me.x, -21, 21)
    const chase = near * clamp(-run.gap - 2, 0, 6) * 0.7 * (1 - circle)
    const far = dist + over * 3 + glance * (3.9 + narrow * 5.8) + chase
    const aheadY = me.onRoof || me.airborne ? y : floorY(me.x + forward * 5, me.z - right * 5)
    const tilt = clamp((aheadY - y) / 5, -0.39, 0.27)
    const gapPeek = low
      ? 0
      : me.onRoof
        ? smooth(me.s, roof.eave - 18, roof.eave)
        : jump
          ? 1 - smooth(run.blue.airTime, 0, 0.5)
          : 0
    const crane = ((Math.abs(model.radius) + 5.3) * 1.93 * circle) / Math.min(aspect * 1.12, 1)
    const occlusion = smooth(Math.abs(run.gap), 0.95, 3.3) * (1 - smooth(Math.abs(run.orange.x), 0.9, 2.8))
    const offset = (0.64 + 1.54 * occlusion * near) * (1 - circle)
    view.position.set(
      midX - forward * far + right * (offset + over * 2.8) - glance * aside * (0.24 + 0.53 * narrow),
      y +
        2.75 +
        0.48 * occlusion * near +
        crane +
        over * 3.6 +
        gapPeek * 1.5 -
        tilt * dist -
        0.48 * air -
        0.84 * glance,
      midZ + right * far + forward * (offset + over * 2.8)
    )
    look.set(
      midX + forward * 2 * (1 - circle) + right * offset * 0.85 + glance * aside * (0.29 + 0.14 * narrow),
      y + 1 + tilt * 1.6 - over * 1.3 - gapPeek * 0.55 + glance * (5.7 + narrow * 2.7),
      midZ - right * 2 * (1 - circle) + forward * offset * 0.85
    )
    const sling = model.tow.strength(t)
    if (sling && !low) {
      view.position.z += 1.34 * right * sling
      view.position.x -= 1.34 * forward * sling
      look.y += (model.tow.lastFlight < 0 ? 1.32 : 0.44) * sling
    }
    const demo = model.friend.guide.frame * (1 - circle)
    if (demo > 0.001) {
      const reveal = demo * smooth(Math.abs(aside), 3.5, 12)
      const back = 3 + narrow * 10.8
      view.position.z += right * back * reveal
      view.position.x -= narrow * reveal * aside * 0.28
      view.position.y += reveal * 1.68
      look.x += reveal * aside * (0.36 * (1 - near) + narrow * 0.026)
      look.y += reveal * 1.25
    }
    const lift = model.lift
    const ball = model.ball
    const clear =
      right > 0.38 &&
      (1 - smooth(distance(me, ball), 45, 59)) * (ball.rolling ? 1 : 1 - smooth(t - ball.burstAt, 0.38, 1.16))
    sideView = mix(
      sideView,
      clear ? smooth(ball.s, 302, 317) * (1 - smooth(ball.s, 354, 373)) * clear : 0,
      1 - Math.exp(-dt * 4.8)
    )
    anticipate = mix(
      anticipate,
      ball.rolling && ball.s < 294 && right > 0.35 ? 1 - smooth(distance(me, ball), 7, 22) : 0,
      1 - Math.exp(-dt * 5.4)
    )
    if (anticipate > 0.001) {
      // Keep both sets of tips and the tiny ball clear of the coats.
      // Stay on the same side until it has rolled out of their reach.
      const close = anticipate * smooth(me.s, 253, 265) * (low ? 0.55 : 1)
      view.position.y += 2.17 * anticipate + 1.55 * close
      view.position.x -= 4.1 * anticipate + 2.6 * close
      view.position.z -= 3.75 * close
      look.y -= 0.64 * anticipate
      look.z -= 0.43 * close
    }
    if (!ball.broken && right > 0.5) {
      // Before contact the ball is less than a metre high. See around
      // Chuan's shoulder far enough in advance to line up the tips.
      const onLine = 1 - smooth(Math.abs(me.x - ball.x), 1.4, 6)
      const reveal =
        (1 - anticipate) * onLine * smooth(ball.s - me.s, -1, 3) * (1 - smooth(distance(me, ball), 16, 33))
      view.position.y += reveal * (low ? 2.1 : 3.25)
      view.position.x -= reveal * (low ? 1.7 : 3.5)
      look.z -= reveal * 2
    }
    if (sideView > 0.001) {
      view.position.lerp(
        railView.set(
          me.x - (low ? 6 : 12) - narrow * 7,
          y + (low ? 7 : 10) + narrow * 3,
          me.z + 10.8 + narrow * 4
        ),
        sideView
      )
      look.lerp(railView.set(me.x + 3.6, y + 0.62, me.z - 0.55), sideView)
    }
    const wave = model.slide.level(t)
    const launchTime = t - model.rockers.view
    const seesaw = smooth(launchTime, 0, 0.41) * (1 - smooth(launchTime, 1.08, 1.94))
    const paired = (model.rockers.active && me.s > 92) || seesaw > 0.08
    seesawFrame = mix(
      seesawFrame,
      paired ? (1 - smooth(Math.abs(aside), 10, 15)) * smooth(Math.abs(right), 0.74, 0.94) : 0,
      1 - Math.exp(-dt * 6.5)
    )
    if (seesawFrame > 0.001) {
      const center = aside * (0.46 - 0.43 * near) * seesawFrame
      look.x += center
      view.position.x += center
      view.position.z += narrow * 3.22 * seesawFrame * right
      view.position.y += 1.01 * seesawFrame
    }
    if (seesaw > 0) {
      const amount = seesaw * (low ? 0.35 : 1)
      view.position.y += 0.85 * amount
      view.position.z += right * (1.8 + 3.2 * narrow) * amount
      look.y += clamp((pal.y - me.y) * 0.46, -2.5, 2.5) * amount
    }
    if (wave > 0) {
      const close = wave * (1 - smooth(me.s - model.slide.front, 4, 24))
      view.position.y += 1.45 * wave + (low ? 0 : 2.6) * close
      view.position.x -= forward * wave * 2.4
      view.position.z += right * wave * 2.4
      look.y -= close * 0.36
    }
    const sled = model.sled
    sledView = mix(sledView, +(sled.riding || sled.waiting), 1 - Math.exp(-dt * 6))
    if (sledView > 0.001) {
      const weight = me.sleigh
      const dx = sled.x - me.x,
        dz = sled.z - me.z
      look.x += dx * (0.56 - 0.41 * weight) * sledView
      look.z += dz * (0.56 - 0.41 * weight) * sledView
      view.position.y += (0.57 + weight * 0.35) * sledView
      // Keep the two faces separated. On the eastern approach the lift
      // canopy limits how far sideways we can track the two seats.
      // Wait for the runners to clear the terminal before moving behind
      // the sled. A portrait lens sits further back, inside the canopy
      // if the move starts as soon as the riders sit down.
      const boarding = sledView * (1 - smooth(sled.progress, 1.4, 8.2))
      const bayEye = Math.min(sled.x + 3.4, midX + restSign * 4.6)
      view.position.lerp(railView.set(bayEye, y + 5.5 + narrow * 1.5, midZ + 7.4 + narrow * 2.4), boarding)
      look.lerp(railView.set((me.x + sled.x) / 2, y + 0.76, (me.z + sled.z) / 2), boarding)
    }
    const ride = lift.riding
      ? smooth(lift.phase, 0, 1.22) * (1 - smooth(lift.phase, rideTime - 1.28, rideTime))
      : 0
    if (ride) {
      // Look across the two places, with the last pair of tracks beneath.
      // The party stays the same size as the clock and roof drift past.
      const arrival = smooth(lift.travel, 0.954, 0.992)
      const arc = (low ? -0.66 : -0.78 + 0.55 * Math.sin(lift.travel * Math.PI)) - 0.35 * arrival
      const radius = 5.48 + 2.15 * narrow
      const skyward =
        model.park.light === 'night'
          ? smooth(lift.phase, 1.66, 3.72) * (1 - smooth(lift.phase, 5.28, 6.54))
          : 0
      view.position.lerp(
        look.set(
          (me.x + pal.x) * 0.5 + radius * Math.sin(arc),
          y +
            mix(2.28 + (low ? 0.38 : 2.6) * Math.sin(lift.travel * Math.PI) - 0.98 * arrival, 0.51, skyward),
          me.z + radius * Math.cos(arc)
        ),
        ride
      )
      look.set(midX, y + 1.05 - 0.42 * ride + 1.12 * skyward, midZ - (1 - ride) * 2)
    }
    view.lookAt(look)
    if (!low) view.rotateZ(-0.056 * run.blue.lean * (1 - circle))
    view.fov =
      53 +
      13 * narrow +
      (low
        ? 5
        : 6 * run.blue.tuck + 3 * run.blue.stomp + glance * (12 + narrow * 6) + over * 4 + 5.7 * sideView)
    view.updateProjectionMatrix()
    body(a, me, true)
    body(b, pal, false)
    pole(model.slide.running ? model.slide.pole : model.tow)
    toboggan()
    boards()
    shadowA(me, run.blue.lift)
    shadowB(pal, run.orange.lift)
    fit(view, a, b, dt, near * (1 - circle) * (1 - ride))
    view.position.y = Math.max(view.position.y, floorY(view.position.x, view.position.z) + 1.15)
    world.sky.position.copy(view.position)
    world.light.value = 0.13
    grove(me.x, me.z)
    friends()
    tracks()
    chairs()
    branches(me.x, me.z, t, h)
    ballArt()
    front(height)
    for (let j = 0; j < balloons.length; j++) {
      const flight = balloons[j]
      const angle = -0.74 + j * 2.38 + t * 0.008
      flight.position.set(
        Math.sin(angle) * (82 + 17 * j),
        51 + j * 5 + 1.85 * Math.sin(t * 0.34 + j),
        -92 - j * 174 - Math.cos(angle) * 47
      )
      flight.rotation.z = 0.039 * Math.sin(t * 0.55 + j)
    }
    flakes(height)
    toss(t, height / (2 * Math.tan((view.fov * Math.PI) / 360)))
    const u = post.u
    weather(view, height, low)
    u.speed.value = low ? 0 : run.blue.tuck * 0.4
    u.glow.value = air * 0.25
    u.travel.value = run.blue.s
    u.powder.value = low ? 0 : Math.max(me.gesture.flinch, me.recovery)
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
    resetControls: () => model.resetControls(),
    cancelTuck: () => model.cancelTuck(),
    draw,
    dispose,
    get hint() {
      return model.hint
    },
    get nearby() {
      return model.nearby
    },
    options: model.options,
    get helped() {
      return model.options.habits && model.habits.held
    },
    get canSpray() {
      return model.canSpray
    },
    get onSled() {
      return model.sled.riding
    }
  }
}

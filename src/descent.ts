import * as T from 'three'
import { timing } from './story'
import { gripFrames as g } from './grip'
import { handleCloseup } from './handle'
import { skyURL, spruceURL } from './images'
import { enamel, vignette } from './paint'
import type { Run, Skier } from './race'
import {
  clamp,
  centre,
  cliffs,
  damp,
  grade,
  height,
  island,
  nightPosts,
  nightJump,
  memoryJumps,
  mix,
  random,
  shoulder as bankRise,
  smooth,
  surface
} from './course'
import { procession } from './procession'
import { skier, sled } from './skier'
import { courseBuilder, landscape } from './valley'

function tracks(stage: T.Object3D) {
  const g = new T.PlaneGeometry(1, 1, 1, 118)
  const positions = g.getAttribute('position')
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      color: 0x334667,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.235,
      depthWrite: false
    })
  )
  mesh.frustumCulled = false
  stage.add(mesh)
  let count = 0,
    last = -1000
  const past = new Float32Array(119 * 3)
  return (run: Run, f: Skier, side: number) => {
    if (f.s < last || f.lift > 0.08) {
      count = 0
      last = -1000
    }
    if (f.lift > 0.08) {
      g.setDrawRange(0, 0)
      return
    }
    const s = f.s - 0.84,
      x = f.x + side * 0.221 + (f.speed > 2 ? (-0.65 * f.lateral) / f.speed : 0)
    if (s - last > 0.24) {
      past.copyWithin(3, 0, 118 * 3)
      past[0] = centre(s, run.index) + x
      past[1] = surface(s, x, run.index) + 0.041
      past[2] = -s
      count = Math.min(119, count + 1)
      last = s
    }
    for (let j = 0; j < count; j++) {
      const k = j * 3,
        w = 0.043 - j * 0.000328
      positions.setXYZ(2 * j, past[k] - w, past[k + 1], past[k + 2])
      positions.setXYZ(2 * j + 1, past[k] + w, past[k + 1], past[k + 2])
    }
    positions.needsUpdate = true
    g.setDrawRange(0, Math.max(0, count - 1) * 6)
  }
}

// The orange wash and both contact lines use the same path used for drag.
function wakeRibbon(stage: T.Object3D) {
  const steps = 86
  const g = new T.PlaneGeometry(1, 1, 2, steps)
  const points = g.getAttribute('position')
  const signal = { value: 0 }
  const ribbon = new T.Mesh(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { signal },
      vertexShader: `varying vec2 path;
      void main(){path=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 path;uniform float signal;
      void main(){
        float x=abs(path.x-.5)*2., life=path.y;
        float rim=1.-smoothstep(.50,.99,x);
        float line=1.-smoothstep(.025,.101,abs(x-.249));
        float gleam=pow(.5+.5*cos(life*65.+x*5.),7.);
        float streak=.79+.21*sin(241.*x+sin(life*36.)+.68*sin(life*89.));
        float alpha=(.247*rim+.51*line+.16*gleam*rim)*smoothstep(.0,.67,life)*(.78+.26*signal)*streak;
        vec3 c=mix(vec3(1.,.405,.067),vec3(1.,.78,.29),gleam*.39+.22*signal);
        gl_FragColor=vec4(c,alpha);
      }`
    })
  )
  ribbon.frustumCulled = false
  ribbon.renderOrder = 1
  stage.add(ribbon)
  let start = 0
  return (r: Run) => {
    const pal = r.orange
    if (pal.airDuration) start = pal.s
    else if (pal.s < start || !r.last) start = 0
    ribbon.visible = (r.last && !pal.airDuration) || r.index === 2
    if (!ribbon.visible) return
    signal.value = r.draft
    const head = Math.min(r.stage.length, pal.s - 0.7)
    let rows = 0
    for (let k = 0; k <= steps; k++) {
      const s = head - 0.31 * k
      if (s < start) break
      const x = r.wake.at(s)
      for (let j = 0; j < 3; j++) {
        const u = x + (j - 1) * 0.872
        points.setXYZ(k * 3 + j, centre(s, r.index) + u, surface(s, u, r.index) + 0.061, -s)
      }
      rows++
    }
    g.setDrawRange(0, Math.max(0, rows - 1) * 12)
    points.needsUpdate = true
  }
}

function effects(stage: T.Object3D, body: T.Group, rnd: () => number) {
  const left = tracks(stage),
    right = tracks(stage)
  const n = 560
  const position = new T.BufferAttribute(new Float32Array(n * 3), 3)
  const size = new T.BufferAttribute(new Float32Array(n), 1)
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', position)
  geom.setAttribute('radius', size)
  const snow = new T.Points(
    geom,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { braking: { value: 0 }, racing: { value: 0 } },
      vertexShader: `
    attribute float radius;varying float alpha,mist;uniform float braking,racing;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      alpha=(1.-.36*braking)*smoothstep(0.,.04,radius)*mix(smoothstep(1.,3.,-p.z),smoothstep(.08,.43,-p.z),braking);
      mist=smoothstep(.12,.26,radius)*racing;
      gl_PointSize=clamp(radius*(660.+470.*mist)/-p.z,.2,30.+braking*62.+mist*48.);
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `varying float alpha,mist;uniform float braking;
    void main(){
      vec2 uv=gl_PointCoord-.5;
      uv.y+=(uv.y*.57-uv.x*.24)*braking;
      float d=length(uv)*(1.+.19*sin(uv.x*17.)*cos(uv.y*15.));
      vec3 powder=mix(vec3(1.),vec3(.66,.82,.96),smoothstep(.03,.45,d));
      powder=mix(powder,vec3(.74,.85,.97)+vec3(.17)*uv.y,mist);
      gl_FragColor=vec4(powder,alpha*(1.-.82*mist)*(1.-smoothstep(.04,.49,d)));
    }`
    })
  )
  snow.frustumCulled = false
  stage.add(snow)
  const particles = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, age: 1, r: 0 }))
  const disk = new T.Mesh(
    new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { dark: { value: 0.46 } },
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform float dark;void main(){
   float fall=1.-smoothstep(.11,.5,length(v-.5));gl_FragColor=vec4(.174,.293,.49,dark*fall);}`
    })
  )
  disk.scale.set(0.787, 1, 1.81)
  stage.add(disk)
  const broad = disk.clone()
  broad.scale.set(1.45, 1, 1.32)
  broad.material = disk.material.clone()
  broad.material.uniforms.dark.value = 0.24
  stage.add(broad)
  let current = 0,
    bucket = 0,
    previousStomp = 0,
    oldRun: Run
  return function update(run: Run, f: Skier, dt: number) {
    if (oldRun !== run) {
      oldRun = run
      bucket = previousStomp = 0
      particles.forEach((p) => (p.age = 1))
    }
    const flight = f.lift
    left(run, f, -1)
    right(run, f, 1)
    const player = f === run.blue
    const spray = player ? run.impact + run.powder * 0.63 + run.splash + run.blocked * 0.57 : 0
    const carving = player && !run.chase ? run.carveLoad * Math.abs(f.lean) : 0
    const gentle = run.index === 2 || (run.last && f.launchS === memoryJumps[0].s)
    const stomp = smooth(f.stomp, 1.22, 1.53) * (gentle ? 0.36 : 1)
    const touchdown = f.stomp > previousStomp
    previousStomp = f.stomp
    if (touchdown) bucket += gentle ? 40 : 92
    const sideSpeed = (centre(f.s + 1, run.index) - centre(f.s - 1, run.index)) * f.speed * 0.5 + f.lateral
    const fall = grade(f.s, run.index) * f.speed
    const braking = player && (run.shot === 'skis' || run.shot === 'wedge')
    snow.material.uniforms.braking.value = Number(braking)
    snow.material.uniforms.racing.value = Number(!run.chase)
    const crash = player && run.shot === 'fork' && run.forkTime < 0.39
    const burst = (braking ? 1.34 : 0) + f.landing + spray + (crash ? (run.torn ? 1.5 : 1.04) : 0)
    disk.position.copy(body.position)
    disk.position.y += 0.043 - flight
    disk.rotation.copy(body.rotation)
    if (flight > 0.01) disk.rotation.x = Math.atan(grade(f.s, run.index))
    disk.material.uniforms.dark.value = (0.46 - 0.19 * smooth(flight, 0, 3)) * (1 - smooth(flight, 4, 8))
    broad.position.copy(disk.position)
    broad.position.x += 0.707
    broad.position.y += 0.014
    broad.rotation.copy(disk.rotation)
    if (!f.airDuration)
      bucket +=
        dt *
        Math.min(1, f.speed * 0.09) *
        (138 +
          burst * 630 +
          1460 * stomp +
          570 * carving +
          258 * Math.abs(f.lean) +
          60 * f.tuck +
          run.tension * 226 +
          (run.torn && run.releaseTime < 0.46 ? 495 : 0))
    while (bucket >= 1) {
      bucket--
      const side = rnd() > 0.5 ? 1 : -1
      const p = particles[current++ % n]
      p.x = body.position.x + side * 0.211
      p.y = body.position.y + 0.191
      p.z = body.position.z + 0.52
      p.dx = 2.2 * side * rnd() - f.lean * 3
      p.dy = 0.9 + rnd() * (1.42 + 1.86 * Math.abs(f.lean))
      p.dz = 1.2 - rnd() * f.speed * 0.23
      p.age = 0
      p.r = 0.017 + 0.095 * rnd() ** 2
      if (braking) {
        const z = -1.13 + rnd() * 1.32
        p.z = body.position.z + z
        p.x = body.position.x + side * (0.31 - z * 0.127)
        p.y = surface(f.s - z, f.x, run.index) + 0.069
        p.dx = side * (0.38 + rnd() * 0.81)
        p.dy = 0.12 + rnd() * 0.92
        p.dz = -f.speed * (0.43 + 0.36 * rnd())
        p.r = 0.034 + rnd() ** 3 * 0.241
      } else if (stomp > 0.01 || carving > 0.1) {
        // Snow inherits some downhill velocity. The inside of the turn stays
        // readable while a sheet rolls off the outer edge of the loaded ski.
        const fan = stomp > 0.01 ? side : -Math.sign(f.lean)
        const kick = Math.max(stomp, carving * 0.68)
        const v = 0.23 + 0.48 * rnd()
        p.dx = sideSpeed * v + fan * (2.5 + (4.7 + 11 * rnd()) * kick)
        p.dy = fall * v + 1.2 + (0.83 + rnd() * 4.81) * kick
        p.dz = -f.speed * v
        p.r = rnd() < 0.6 ? 0.027 + rnd() * 0.047 : 0.2 + 0.29 * kick * rnd()
        p.x = body.position.x + fan * (0.22 + 0.22 * rnd())
        p.z = body.position.z + rnd() * 0.9
      } else if (burst > 0.01) {
        p.dx += side * burst * (1.12 + rnd() * 2.64)
        p.dy += burst * (1.93 + rnd() * 1.83)
        p.r += 0.134 * rnd() * burst
        // A short fan from the outside edge falls back across Xiaoman's
        // line. Account for the bend and the drop during the flight.
        if (player && run.index === 0 && run.splash > 0.47 && Math.abs(run.orange.x - f.x) < 4.6) {
          const pal = run.orange,
            flightTime = 0.17 + 0.1 * rnd()
          const s = pal.s + flightTime * pal.speed
          const targetX = centre(s, 0) + pal.x + pal.lateral * 0.11
          p.x = body.position.x + run.passingSide * 0.24
          p.dx = (targetX - p.x + (rnd() - 0.5) * 1.73) / flightTime
          p.dy = (height(s, 0) + 0.39 + 1.44 * rnd() - p.y) / flightTime + 5.85 * flightTime
          p.dz = (0.84 + (rnd() - 0.5) * 1.22 - s - p.z) / flightTime
          p.r = 0.078 + 0.443 * rnd() ** 2
        }
      }
    }
    for (let j = 0; j < n; j++) {
      const p = particles[j]
      if (p.age < 1) {
        p.x += p.dx * dt
        p.z += p.dz * dt
        p.y += p.dy * dt
        p.dy -= dt * 11.7
        p.age += dt * 2.26
        position.setXYZ(j, p.x, p.y, p.z)
      }
      size.setX(j, p.age >= 1 ? 0 : p.r * (1 - p.age))
    }
    position.needsUpdate = size.needsUpdate = true
  }
}
function flakes(stage: T.Object3D) {
  const count = 420,
    pos = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const g = new T.BufferGeometry()
  g.setAttribute('position', pos)
  const r = random(56)
  const data = Array.from({ length: count }, () => [r() * 46 - 23, r() * 20 - 5, r() * 48])
  const points = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: { scale: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `uniform float scale;varying float alpha;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      alpha=smoothstep(.37,3.9,-v.z);
      gl_PointSize=clamp(scale/-v.z,.46,12.);
      gl_Position=projectionMatrix*v;
    }`,
      fragmentShader: `varying float alpha;void main(){
      gl_FragColor=vec4(1.,.985,.955,alpha*(1.-smoothstep(.15,.5,length(gl_PointCoord-.5))));
    }`
    })
  )
  points.frustumCulled = false
  stage.add(points)
  return (run: Run) => {
    const t = run.time,
      s = run.blue.s
    points.material.uniforms.scale.value = run.chase ? 63 : run.last ? 26 + 33 * (1 - run.closeness) : 21
    for (let j = 0; j < count; j++) {
      const p = data[j],
        d = s + ((p[2] - s + 4800) % 48) - 13
      pos.setXYZ(
        j,
        centre(d, run.index) + p[0] + Math.sin(t + p[2]),
        height(d, run.index) + ((p[1] - t * 1.48 + 4800) % 20) - 5,
        -d
      )
    }
    pos.needsUpdate = true
  }
}

function airtime(skier: Skier) {
  return smooth(skier.airTime, 0, 0.25) * smooth(skier.airDuration - skier.airTime, 0.25, 0.48)
}

// Follow the rider's continuous world-space trajectory. Measure view slopes on
// an unbroken grade so neither the look-ahead nor the trailing camera drops
// into the ravine when it crosses the lip. Average a half wave over the rollers.
function viewGrade(s: number, i: number) {
  if (i === 0 && s > 175 && s < 211) return (height(s - 3.25, i) + height(s + 3.25, i)) * 0.5
  let y = height(s, i)
  for (const cliff of cliffs[i]) y += cliff.drop * smooth(s, cliff.s, cliff.s + 4)
  return y
}

export async function slope(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', alpha: false })
  const scene = new T.Scene()
  const loader = new T.TextureLoader()
  const [sky, evergreen] = await Promise.all([skyURL, spruceURL].map((url) => loader.loadAsync(url)))
  const world = landscape(sky)
  scene.add(world.stage)
  const paint = enamel(),
    fabric = enamel(true)
  const course = courseBuilder(paint, evergreen)
  const camera = new T.PerspectiveCamera(52, 1, 0.097, 1000)
  const post = vignette()
  const convoy = procession(renderer)
  const handle = handleCloseup(renderer)
  function project() {
    renderer.setRenderTarget(null)
    renderer.render(post.scene, post.camera)
  }
  function memorial(time: number) {
    post.u.sunset.value = post.u.night.value = post.u.memory.value = 0
    post.u.era.value = -1
    post.u.glow.value = 0
    post.u.cold.value = post.u.fog.value = post.u.speed.value = post.u.rush.value = 0
    renderer.setRenderTarget(post.target)
    convoy(time, camera.aspect, low)
    project()
  }
  const player = skier(true, fabric),
    pal = skier(false, fabric),
    { base: sledge, fly } = sled(paint)
  const companion = new T.Group()
  companion.add(pal.root, sledge)
  scene.add(player.root, companion)
  const otherFx = effects(scene, companion, random(201))
  const playerFx = effects(scene, player.root, random(411))
  const snow = flakes(scene),
    wake = wakeRibbon(scene)
  let track: ReturnType<typeof course>
  const target = new T.Vector3(),
    across = new T.Vector3(1, 0, 0)
  let wing = 0,
    pressure = 0,
    glanceShot = 0,
    peek = 0,
    peekSide = 1
  const low = matchMedia('(prefers-reduced-motion: reduce)').matches
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio, 1.7, Math.sqrt(2450000 / (w * h)))
    renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false)
    camera.aspect = w / h
    post.resize(canvas.width, canvas.height)
  }
  resize()
  function begin(run: Run) {
    if (track) {
      scene.remove(track.stage)
      track.dispose()
    }
    wing = pressure = glanceShot = peek = 0
    track = course(run)
    scene.add(track.stage)
    pal.root.visible = !run.chase
    sledge.visible = run.chase
  }
  function draw(run: Run, dt: number, back: boolean) {
    if (run.shot === 'handle' || run.shot === 'slip') {
      post.u.sunset.value =
        post.u.night.value =
        post.u.memory.value =
        post.u.cold.value =
        post.u.fog.value =
        post.u.speed.value =
        post.u.rush.value =
          0
      post.u.era.value = -1
      renderer.setRenderTarget(post.target)
      handle(run.gripFrame, camera.aspect, low)
      project()
      return
    }
    const { blue, orange, index: i, fraction: p } = run
    const t = run.time + run.braking
    const narrow = clamp((1.38 - camera.aspect) * 1.15, 0, 1)
    const steer = (f: Skier, root: T.Group) => {
      const s = f.s
      const nearLip = cliffs[i].find((lip) => lip.s >= s && lip.s < s + 0.62)
      const span = nearLip ? nearLip.s - s : 0.62
      const pitch = f.airDuration
        ? f.pitch
        : Math.atan((surface(s + span, f.x, i) - surface(s - 0.62, f.x, i)) / (span + 0.62))
      root.position.set(centre(s, i) + f.x, surface(s, f.x, i) + 0.023 + f.lift, -s)
      root.rotation.set(
        pitch,
        -Math.atan(
          (centre(s + 1, i) - centre(s - 1, i)) * 0.5 + clamp(f.lateral / Math.max(14, f.speed), -0.43, 0.43)
        ),
        0,
        run.chase ? 'XYZ' : 'YXZ'
      )
    }
    steer(blue, player.root)
    steer(orange, companion)
    sledge.visible = run.chase && run.shot !== 'wedge' && run.shot !== 'skis'
    const grip = run.contact
    const plow =
      run.shot === 'wedge' || run.shot === 'skis'
        ? 0.01 + 0.99 * smooth(run.gripFrame, g.brake, g.edge + 3)
        : 0
    const launch = airtime(blue)
    const palLaunch = airtime(orange)
    const flight = blue.airDuration ? blue.airTime / blue.airDuration : 0
    const crossing = blue.airDuration ? cliffs[i].find((lip) => lip.s === blue.launchS) : undefined
    const creek = crossing?.kind === 'creek'
    const railway = crossing?.kind === 'rail'
    const cloud = crossing?.kind === 'cloud'
    const lanternS = i === 2 ? nightJump.s : memoryJumps[0].s
    const lantern =
      i === 2 || run.last ? smooth(blue.s - lanternS, -23, -4) * (1 - smooth(blue.s - lanternS, 34, 60)) : 0
    const stumble = !low && i === 2 ? run.stumble : 0
    const side = run.pairSide
    const divided = i === 1 ? island(blue.s) : 0
    const jumpSide = i === 1 && blue.launchS > 172 && !divided ? -1 : 1
    player.root.rotation.y += launch * (side ? -0.39 * side : -0.38 * jumpSide) + (low ? 0 : blue.spin)
    companion.rotation.y += palLaunch * (side ? 0.61 * side : 0.29)
    // Keep one screen direction through the jump. Only the presentation gets
    // this extra shoulder room; the collision and finish positions stay intact.
    const acrossGap = companion.position.x - player.root.position.x
    if (!crossing) wing = 0
    else if (!wing) wing = side || (acrossGap >= 0 ? 1 : -1)
    if (wing) {
      const clear = (creek ? 2.68 : railway ? 3.05 : 2.46) - 0.4 * narrow
      const room = clamp(clear - wing * acrossGap, 0, 2.56) * (1 - smooth(Math.abs(run.gap), 4, 8))
      const offset = wing * room * 0.5 * launch
      player.root.position.x -= offset
      companion.position.x += offset
    }
    if (run.retry) companion.rotation.y = 0.99 * smooth(run.braking, 0, 0.5)
    if (run.chase) {
      fly(t, 0.8 + 0.2 * smooth(orange.speed, 8, 20), smooth(run.releaseTime, 0, 0.44), narrow)
      companion.position.y += 0.017 * Math.sin(t * 29) + 0.014 * Math.cos(t * 17)
      companion.rotation.z = 0.025 * Math.sin(t * 12) + 0.015 * Math.sin(t * 29)
      if (plow) player.root.rotation.y = 0
      else player.root.rotation.y -= grip * 0.17
    }
    const lookBack = run.last ? 1 - smooth(t, 0.11, 0.57) : run.glance
    const glance =
      -Math.sign(orange.x - blue.x) *
      (back
        ? 0.97
        : (run.retries ? 0 : 0.69 * (1 - smooth(t, 0.11, 1.35))) + 0.86 * run.splash + 0.53 * run.blocked)
    player.pose(
      t,
      run.winter,
      blue.lean,
      run.last && !run.playing ? smooth(run.time, 0, 0.21) : blue.tuck,
      blue.speed,
      run.chase
        ? -grip * 0.26
        : side
          ? -0.74 * side
          : mix(glance, clamp(blue.x - orange.x, -1, 1) * 0.78, stumble),
      run.winter === 74,
      run.chase ? companion : undefined,
      grip,
      run.tension,
      launch,
      run.loosen,
      run.releaseTime,
      blue.landing,
      plow,
      0,
      blue.trick,
      0,
      blue.linked ? launch : 0
    )
    const flinch = i === 0 ? smooth(run.splash, 0, 0.37) * (1 - smooth(run.splash, 0.37, 0.7)) : 0
    if (!run.chase)
      pal.pose(
        t + 0.62,
        run.winter,
        orange.lean + 0.47 * flinch * run.passingSide,
        (run.last && !run.playing ? smooth(t, 0.27, 0.59) : orange.tuck) * (1 - flinch),
        orange.speed,
        run.retry
          ? 0.78
          : side
            ? 0.72 * side
            : mix(-glance - 0.57 * flinch * run.passingSide, run.glanceSide * 1.31, lookBack),
        false,
        undefined,
        0,
        0,
        palLaunch,
        0,
        0,
        orange.landing,
        0,
        run.charge,
        orange.trick,
        stumble,
        orange.linked ? palLaunch : 0
      )
    otherFx(run, orange, dt)
    playerFx(run, blue, dt)
    wake(run)
    snow(run)
    track.update()

    const s = blue.s,
      y = height(s, i),
      near = run.last ? run.closeness : 0
    const lamps = run.last ? smooth(s, 22, 98) * (1 - smooth(s, 147, 235)) : 0
    const cold = run.chase ? 1 : run.last ? 0.91 * (1 - smooth(s, 6, 156)) : 0
    const incoming =
      !low && !run.retries && (run.racing || run.last) ? 1 - smooth(t, 0, run.last ? 1.36 : 2.25) : 0
    const portrait =
      run.racing && !low && !run.retries
        ? (1 - smooth(camera.aspect, 0.5, 0.85)) * (1 - smooth(t, 0.6, 2.25))
        : 0
    const rearView = back && i === 2 && run.playing && !run.retry
    if (rearView && peek < 0.01) peekSide = blue.x > 0 ? -1 : 1
    peek = damp(peek, +rearView, 8.7, dt)
    const zoom = clamp(blue.speed / 21, 0, 1) * blue.tuck
    const force =
      (1 - lantern * 0.61) *
      Math.min(1, 0.82 * zoom + 0.62 * run.dive + 0.62 * run.draft + 0.48 * run.ice + 0.55 * run.carveLoad)
    pressure = damp(pressure, low || run.chase || run.retry ? 0 : force, 6.7, dt)
    const touch = 1.6 - blue.stomp
    const slam = low ? 0 : (1 - lantern) * smooth(touch, 0, 0.15) * (1 - smooth(touch, 0.15, 1.25))
    const impact = low ? 0 : (1 - lantern) * (1 - smooth(touch, 0.035, 0.31))
    const miss = low ? 0 : smooth(run.nearMiss, 0.43, 0.85)
    const spring = low ? 0 : smooth(run.carveBoost, 0.12, 0.9)
    const close = smooth(Math.abs(run.gap), 4, 16)
    // Finish a passing pan before takeoff and let the camera settle on landing.
    let groundPan = 1
    for (const lip of cliffs[i]) {
      const d = s - lip.s
      groundPan -= smooth(d, -17, -1) * (1 - smooth(d, lip.span + 8, lip.span + 36))
    }
    const atCreek = cliffs[i].find((c) => c.kind === 'creek')
    const creekView = atCreek ? smooth(s - atCreek.s, -30, -2) * (1 - smooth(s - atCreek.s, 47, 79)) : 0
    const rearRoom = creekView * Math.max(0, Math.min(-run.gap, 9) - 1)
    const duel = run.racing ? smooth(p, 0.83, 0.94) * (1 - smooth(Math.abs(run.gap), 7, 13)) : 0
    const center = mix(blue.x, orange.x, (run.last ? 0.37 : 0.25 + 0.24 * duel) * (1 - close) * (1 - divided))
    // Only rear and rear-quarter angles in 3D. A glance tracks the pair from the side.
    const angle = incoming * 0.604
    const dist =
      6.68 +
      narrow * 2.44 -
      incoming * 0.98 -
      near * 0.61 +
      launch * 0.62 -
      pressure * 1.22 +
      (run.chase ? 0.42 : 0) +
      portrait * Math.max(0, 4.8 / camera.aspect - 8) +
      duel * (2.25 + narrow * 3.3) +
      divided * 1.1 +
      rearRoom
    const behind = s - dist * Math.cos(angle)
    const special = incoming
    const ahead = s + mix(13, 1.86, special)
    const x = run.releaseTime > 0 ? 0 : mix(center, (blue.x + orange.x) * 0.5, incoming)
    const reference = viewGrade(s, i)
    const rolling = i === 0 && s >= 175 && s <= 211
    // If Xiaoman touches down first, lead the longer flight into his landing.
    // This keeps the receiving slope visible even with a reduced field of view.
    const descent = crossing ? smooth(flight, 0.62, 0.91) * (1 - close) : 0
    const landingLead = descent * clamp(blue.lift - orange.lift, 0, 6) * 0.46
    const groundY = rolling ? mix(reference, y, 0.22) : player.root.position.y - landingLead
    const slopeHeight = groundY + viewGrade(behind, i) - reference
    const eye = run.chase
      ? y + 3.96 + (surface(s, blue.x, i) - y) * 0.61 + bankRise(s, blue.x, i) * 0.55
      : slopeHeight + 3.03 - pressure * 1.08 + duel * 0.61 - special * 1.52
    camera.position.set(
      centre(behind, i) + x * 0.84 + Math.sin(angle) * dist - blue.lean * 0.29,
      eye + narrow * 0.48,
      -behind
    )
    target.set(
      centre(ahead, i) + x * mix(0.52, 1, special),
      (run.chase ? height(ahead, i) : groundY + viewGrade(ahead, i) - reference) +
        mix(2.07 - pressure * 0.48, 1.23, special),
      -ahead
    )

    // Follow the selected exit until both skiers fit after the wooded split.
    if (i === 1 && s > 419 && s < 470) {
      const separation = Math.abs(orange.x - blue.x)
      const lock = smooth(s, 419, 442) * (1 - smooth(s, 456, 470)) * smooth(separation, 5, 12)
      target.x = mix(target.x, player.root.position.x + (target.x - camera.position.x) * 0.5, lock)
    }
    // Keep both skis and their landing shadows in frame on a jump.
    if (!low) {
      const pocket = run.last || i === 2 ? run.draft * (1 - launch) : 0
      camera.position.x += pocket * 1.49
      if (run.overtaken && i < 2 && !divided && groundPan > 0) {
        const sweep =
          groundPan * run.passingSide * smooth(-run.gap, 0.25, 2.64) * (1 - smooth(-run.gap, 3.45, 6.89))
        camera.position.x -= sweep * 1.83
        target.x += sweep * 2.97
      }
      if (launch > 0 && !crossing) {
        const mid = player.root.position.x
        const hop = smooth(blue.airDuration, 0.72, 1.45)
        const reach = (1.1 + 1.15 * hop) * (1 - narrow * 0.68)
        camera.position.x += launch * jumpSide * reach * (1 - lantern)
        target.lerp(new T.Vector3(mid, groundY + 0.61, -s), launch * (0.48 + 0.37 * hop))
      }
      // One low rear-quarter view is shared by the lantern jump and its echo.
      if (lantern > 0) {
        const mid = mix(player.root.position.x, companion.position.x, 0.39 * (1 - close))
        const recover = smooth(s - lanternS, 3, 17)
        const d = 4.9 - 1.25 * recover + 3.23 * narrow + 0.63 * Math.max(0, -run.gap)
        camera.position.lerp(
          new T.Vector3(mid + 3.52 + 0.7 * recover - narrow, groundY + height(s - d, i) - y + 1.86, -s + d),
          lantern
        )
        target.lerp(new T.Vector3(mid, groundY + 1.01, -s - 0.32 * run.gap * (1 - close)), lantern)
      }
    }
    if (crossing) {
      const wide = smooth(blue.airTime, 0, railway ? 0.52 : 0.35) * (1 - smooth(flight, 0.61, 1))
      const reveal = railway ? 0.34 : cloud ? 0.28 : 0.13
      const arc = low ? 0 : smooth(flight, reveal, reveal + 0.32) * (1 - smooth(flight, 0.71, 0.93))
      const separation = Math.abs(player.root.position.x - companion.position.x)
      const balance = 0.5 * (1 - close) * (1 - smooth(separation, 7, 16))
      const mid = mix(player.root.position.x, companion.position.x, balance)
      // Hang back over the viaduct for the train to cross beneath the racers.
      // Ease into the same rear skyline silhouette used at the childhood creek.
      const span = (railway ? 1 : cloud ? 0.14 : 0) * (low ? 0.56 : 1) * (1 - smooth(flight, 0.39, 0.73))
      const setback =
        (creek ? 4.92 : 5.73) +
        9.3 * span +
        3.1 * narrow +
        Math.min(3.65, separation * 0.44) +
        (low ? 0 : 0.44 * arc) -
        balance * Math.max(0, run.gap) * 0.53 +
        Math.max(0, -run.gap) * (1 - smooth(-run.gap, 11, 22))
      const truck = low ? 0 : wing * clamp(run.gap / 2.6, -1, 1) * (1.68 + arc * 1.9 + 3 * span)
      const level = mix(groundY, companion.position.y, balance * 0.8)
      camera.position.lerp(
        new T.Vector3(mid + truck, level + 3.34 - 3.73 * arc + 2.2 * span, -s + setback),
        wide
      )
      target.lerp(new T.Vector3(mid, level - 0.83 + arc * 1.82 - 4.1 * span, -s - run.gap * balance), wide)
    }
    if (divided > 0) {
      // Stay outside the trees on the rider's chosen side, including in mid-air.
      const side = run.playerSide
      const spread = island(behind)
      camera.position.x = mix(camera.position.x, centre(behind, i) + side * (7.65 + 1.2 * launch), spread)
      camera.position.y += divided * 0.84
      target.x = mix(target.x, centre(ahead, i) + side * 7.36 * island(ahead), divided)
    }
    if (i === 2 && !run.retry) {
      const shoulder = s - 4.92 - narrow
      const cx = centre(shoulder, i) + clamp(blue.x + peekSide * 4.69, -4.55, 4.55)
      camera.position.lerp(new T.Vector3(cx, height(shoulder, i) + 2.76, -shoulder), peek)
      const mid = s + clamp(run.gap * 0.44, -0.9, 3.0)
      target.lerp(
        new T.Vector3(centre(mid, i) + mix(blue.x, orange.x, 0.4), height(mid, i) + 1.09, -mid),
        peek
      )
      camera.position.y = Math.max(camera.position.y, height(-camera.position.z, i) + 1.8)
    }
    // Move to a rear quarter when Xiaoman rises and turns a shoulder.
    if (run.racing && !low) {
      const seen =
        (1 - smooth(Math.abs(blue.x - orange.x), 3.3, 7.2)) * (1 - smooth(Math.abs(run.gap), 3, 7.5))
      glanceShot = damp(glanceShot, run.glance * seen, 4.3, dt)
      const amount = groundPan * glanceShot * (1 - launch) * (1 - divided) * (1 - peek) * (1 - lantern)
      if (amount > 0.001) {
        const xMid = (player.root.position.x + companion.position.x) / 2
        const focus = s + run.gap * 0.5
        const d = 4.7 + narrow * 3.7
        camera.position.lerp(new T.Vector3(xMid + 2.7, height(focus - d, i) + 1.78, -focus + d), amount)
        target.lerp(new T.Vector3(xMid, height(focus, i) + 1.28, -focus), amount)
      }
    }
    if (i === 2 && !run.retry) {
      const cam = -camera.position.z
      const middle = centre(cam, i)
      for (const lamp of nightPosts) {
        const weight = 1 - smooth(Math.abs(cam - lamp), 3, 11)
        camera.position.x = mix(
          camera.position.x,
          middle + clamp(camera.position.x - middle, -3.04, 3.04),
          weight
        )
      }
    }
    if (run.chase && run.shot === 'approach') {
      const reach = 0.41 * (1 - smooth(run.gap, 2.7, 8.35))
      camera.position.lerp(
        new T.Vector3(player.root.position.x + 2.1, y + 2.22, -s + 2.3 + narrow * 2.6),
        reach
      )
      target.lerp(new T.Vector3(companion.position.x, y + 0.87, -s - 1.18), reach)
    }
    if (!low) {
      const jolt = run.impact + blue.landing * 0.55
      camera.position.y += 0.083 * jolt * Math.sin(42 * t)
      camera.position.x += 0.05 * jolt * Math.cos(38 * t) + run.nearSide * miss * 0.046 * Math.sin(t * 69)
      camera.position.y += impact * (-0.38 + 0.064 * Math.cos(touch * 78))
    }
    if (run.retry) {
      const at = companion.position
      camera.position.set(at.x + 1.95, at.y + 1.81, at.z + 4.8 + narrow * 1.2)
      target.set(at.x, at.y + 0.934, at.z)
      if (!low) {
        const rewind = smooth(run.braking, 0.72, timing.retry)
        const pos = mix(orange.s, run.finalBend, rewind)
        camera.position.lerp(
          new T.Vector3(centre(pos - 8, i), height(pos - 8, i) + 5, -pos + 8),
          smooth(rewind, 0, 0.24)
        )
        target.lerp(new T.Vector3(centre(pos + 5, i), height(pos + 5, i), -pos - 5), smooth(rewind, 0, 0.24))
      }
    }
    camera.fov = run.chase
      ? 53 +
        12 * narrow +
        (low ? 0 : 5.86 * zoom + 4.2 * run.kick + run.draft * 3.34 + run.ice * 4.74 - 4 * run.impact)
      : 53 +
        12 * narrow +
        3.1 * duel +
        (1 - 0.57 * narrow) *
          ((23 * pressure + 3.4 * spring + 2.7 * miss) * (1 - launch * 0.37) +
            16 * slam +
            (low ? 0 : 4.2 * run.kick - 4 * run.impact))
    // The two braking shots travel with the bindings on the actual incline.
    if (run.shot === 'wedge' || run.shot === 'skis') {
      const boot = player.root.position
      const downhill = (x: number, h: number, z: number) =>
        new T.Vector3(x, h, z).applyAxisAngle(across, Math.atan(grade(s, i))).add(boot)
      if (run.shot === 'wedge') {
        const u = smooth(run.gripFrame, g.brake, g.edge)
        camera.position.copy(downhill(0.055, 1.79 + 0.39 * narrow, -1.75 - 0.18 * u))
        target.copy(downhill(0, 0.09, -0.68))
        camera.fov = 34 + 21 * narrow
      } else {
        const u = smooth(run.gripFrame, g.edge, g.pull)
        camera.position.copy(
          downhill(1.63 + 0.65 * u - 0.32 * narrow, 0.46 + 0.32 * u - 0.18 * narrow, -0.74 + 0.49 * u)
        )
        target.copy(downhill(0.14, 0.21 + u * (0.17 - 0.13 * narrow), -0.54 + 0.31 * u + 0.18 * narrow))
        camera.fov = 34 + 6 * u + narrow
      }
    } else if (run.shot === 'pine') {
      const tree = run.obstacleTreeS
      camera.position.set(centre(s, i) + 0.84, y + 2.11 + 0.31 * narrow, -s + 2.9 + narrow * 1.31)
      target.set(centre(tree, i) + 0.72, height(tree, i) + 5.38, -tree)
      camera.fov = 28 + 14 * narrow
    } else if (run.shot === 'fork' || run.shot === 'white') {
      // Rise into the wide fork, then pass the pine on the skier's side.
      const tree = run.obstacleTreeS,
        left = tree - s
      const passing = low ? 0 : 1 - smooth(left, -3.9, 6.7)
      const center = centre(s, i)
      const pivot = mix(center, centre(tree, i), 1 - smooth(left, 6, 31))
      const follow = 2.86 + 1.86 * narrow
      const distance = mix(8.82 + 9.14 * narrow, follow, passing)
      camera.position.set(
        pivot + (3.18 + 0.69 * narrow) * passing,
        y + mix(6.36 + narrow * 2.17, 2.49, passing),
        -s + distance
      )
      target.set(pivot + passing * (1.08 + 2.09 * narrow), height(s + 4.52, i) + 0.85, -s - 4.52)
      camera.fov = 56 + narrow * 15 + passing * (10 + 11 * narrow)
    }
    if ((run.racing || run.last) && !run.retry && camera.aspect < 1) {
      // Frame the pair when space permits. At the fork keep the rider in the middle third.
      const { x, z } = camera.position
      const heading = Math.atan2(target.x - x, z - target.z)
      const aim = (p: T.Vector3) => Math.atan2(p.x - x, z - p.z)
      const rider = aim(player.root.position)
      const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)
      const shared = 0.5 * (1 - close) * (1 - divided)
      const middle = mix(rider, aim(companion.position), shared)
      const bias = clamp(mix(middle, heading, 0.12) - rider, -half * 0.55, half * 0.55)
      const angle = mix(heading, rider + bias, 1 - smooth(camera.aspect, 0.56, 1))
      const distance = Math.hypot(target.x - x, target.z - z)
      target.x = x + Math.sin(angle) * distance
      target.z = z - Math.cos(angle) * distance
    }
    camera.lookAt(target)
    if (!low) {
      if (run.chase && run.shot === 'approach') camera.rotateZ(-0.047 * blue.lean)
      if (!run.chase && !run.retry)
        camera.rotateZ(-blue.lean * (0.048 + pressure * 0.082) * (1 - launch) + run.nearSide * miss * 0.013)
      if (run.shot === 'skis') camera.rotateZ(-0.068)
    }
    camera.updateProjectionMatrix()
    world.sky.position.copy(camera.position)
    world.light.value = cold
    post.u.sunset.value =
      i === 1 ? 1 : run.last ? 0.8 * smooth(p, 0.23, 0.43) * (1 - smooth(p, 0.59, 0.76)) : 0
    post.u.night.value = i === 2 ? 0.81 : 0.78 * lamps
    post.u.glow.value = Math.max(0.5 * creekView, (railway ? 1 : 0.45) * run.flightHold) * (low ? 0 : 1)
    post.u.era.value = run.racing ? i : -1
    post.u.cold.value = cold
    post.u.memory.value = run.last ? (0.19 + 0.63 * near) * (0.48 + smooth(p, 0.47, 0.82) * 0.63) : 0
    post.u.fog.value = run.chase
      ? 0.116 + 0.24 * run.impact
      : run.last
        ? (0.04 + 0.34 * (1 - near)) * (1 - 0.63 * smooth(p, 0.66, 0.89)) + 0.5 * (1 - smooth(p, 0, 0.067))
        : 0
    post.u.speed.value =
      low || run.retry
        ? 0
        : (zoom * (run.last ? 0.69 : 0.5) + 0.54 * run.draft + 0.54 * run.ice) * (1 - 0.83 * grip) +
          run.tension * 0.19 +
          0.28 * run.kick
    post.u.rush.value =
      low || run.retry || run.chase
        ? 0
        : Math.min(1, pressure * 0.37 + slam * 0.84 + miss * 0.57 + spring * 0.56) * (1 - 0.93 * launch)
    post.u.travel.value = s
    post.u.flow.value.set(0.5 - blue.lean * 0.08, 0.535 - run.dive * 0.05)
    if (!run.chase) post.u.speed.value *= 1 - 0.86 * launch
    if (run.chase && run.shot !== 'approach') {
      post.u.speed.value = 0
      post.u.fog.value = 0
      post.u.cold.value = 0.6
    }
    renderer.setRenderTarget(post.target)
    renderer.render(scene, camera)
    project()
  }
  return { resize, begin, draw, memorial }
}

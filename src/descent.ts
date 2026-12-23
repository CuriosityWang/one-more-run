import * as T from 'three'
import { gripFrames as g } from './grip'
import { handleCloseup } from './handle'
import { skyURL, spruceURL } from './images'
import { enamel, vignette } from './paint'
import type { Run, Skier } from './race'
import { clamp, centre, damp, drift, grade, height, mix, random, smooth, surface } from './course'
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
  return (r: Run) => {
    const pal = r.orange
    ribbon.visible = r.last || r.index === 2
    if (!ribbon.visible) return
    signal.value = r.draft
    const head = Math.min(r.stage.length, pal.s - 0.7)
    let rows = 0
    for (let k = 0; k <= steps; k++) {
      const s = head - 0.31 * k
      if (s < 0) break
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
  const n = 310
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
      uniforms: { braking: { value: 0 } },
      vertexShader: `
    attribute float radius;varying float alpha;uniform float braking;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      alpha=(1.-.36*braking)*smoothstep(0.,.04,radius)*mix(smoothstep(1.,3.,-p.z),smoothstep(.08,.43,-p.z),braking);
      gl_PointSize=clamp(radius*660./-p.z,.2,30.+braking*62.);
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `varying float alpha;uniform float braking;
    void main(){
      vec2 uv=gl_PointCoord-.5;
      uv.y+=(uv.y*.57-uv.x*.24)*braking;
      float d=length(uv)*(1.+.19*sin(uv.x*17.)*cos(uv.y*15.));
      vec3 powder=mix(vec3(1.),vec3(.66,.82,.96),smoothstep(.03,.45,d));
      gl_FragColor=vec4(powder,alpha*(1.-smoothstep(.04,.49,d)));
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
    oldRun: Run
  return function update(run: Run, f: Skier, dt: number) {
    if (oldRun !== run) {
      oldRun = run
      particles.forEach((p) => (p.age = 1))
    }
    const flight = f.lift
    left(run, f, -1)
    right(run, f, 1)
    const player = f === run.blue
    const spray = player ? run.impact + run.powder * 0.63 + run.splash + run.blocked * 0.57 : 0
    const braking = player && (run.shot === 'skis' || run.shot === 'wedge')
    snow.material.uniforms.braking.value = Number(braking)
    const crash = player && run.shot === 'fork' && run.forkTime < 0.39
    const burst = (braking ? 1.34 : 0) + f.landing + spray + (crash ? (run.torn ? 1.5 : 1.04) : 0)
    disk.position.copy(body.position)
    disk.position.y += 0.043 - flight
    disk.rotation.copy(body.rotation)
    if (flight > 0.01) disk.rotation.x = Math.atan(grade(f.s, run.index))
    disk.material.uniforms.dark.value = 0.46 - 0.19 * smooth(flight, 0, 3)
    broad.position.copy(disk.position)
    broad.position.x += 0.707
    broad.position.y += 0.014
    broad.rotation.copy(disk.rotation)
    if (flight < 0.15)
      bucket +=
        dt *
        Math.min(1, f.speed * 0.09) *
        (138 +
          burst * 630 +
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
    post.u.cold.value = post.u.fog.value = post.u.speed.value = 0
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
  let peek = 0,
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
    peek = 0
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
      const pitch =
        f.lift > 0
          ? Math.atan(grade(s, i)) + f.pitch
          : Math.atan((surface(s + 0.62, f.x, i) - surface(s - 0.62, f.x, i)) / 1.24)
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
    const launch = smooth(blue.lift, 0, 2.34)
    const side = run.pairSide
    const jumpSide = i === 1 && blue.s > 172 ? -1 : 1
    if (launch > 0) player.root.rotation.y += launch * (side ? -0.39 * side : -0.38 * jumpSide)
    companion.rotation.y += smooth(orange.lift, 0, 2.32) * (side ? 0.61 * side : 0.29)
    if (side) {
      const dx = companion.position.x - player.root.position.x
      const part = Math.max(0, 1.96 - side * dx) * 0.5 * launch * side
      player.root.position.x -= part
      companion.position.x += part
    }
    if (run.retry) companion.rotation.y = 0.99 * smooth(run.braking, 0, 0.5)
    if (run.chase) {
      fly(t, 0.8 + 0.2 * smooth(orange.speed, 8, 20), smooth(run.releaseTime, 0, 0.44), narrow)
      companion.position.y += 0.017 * Math.sin(t * 29) + 0.014 * Math.cos(t * 17)
      companion.rotation.z = 0.025 * Math.sin(t * 12) + 0.015 * Math.sin(t * 29)
      if (plow) player.root.rotation.y = 0
      else player.root.rotation.y -= grip * 0.17
    }
    const glance =
      -Math.sign(orange.x - blue.x) *
      (back ? 0.97 : 0.69 * (1 - smooth(t, 0.11, 1.35)) + 0.86 * run.splash + 0.53 * run.blocked)
    player.pose(
      t,
      run.winter,
      blue.lean,
      run.last && !run.playing ? smooth(run.time, 0, 0.21) : blue.tuck,
      blue.speed,
      run.chase ? -grip * 0.26 : side ? -0.74 * side : glance,
      run.winter === 74,
      run.chase ? companion : undefined,
      grip,
      run.tension,
      smooth(blue.lift, 0, 1.8),
      run.loosen,
      run.releaseTime,
      blue.landing,
      plow
    )
    const flinch = i === 0 ? smooth(run.splash, 0, 0.37) * (1 - smooth(run.splash, 0.37, 0.7)) : 0
    if (!run.chase)
      pal.pose(
        t + 0.62,
        run.winter,
        orange.lean + 0.47 * flinch * run.passingSide,
        orange.tuck * (1 - flinch),
        orange.speed,
        run.retry ? 0.78 : side ? 0.72 * side : -glance - 0.57 * flinch * run.passingSide,
        false,
        undefined,
        0,
        0,
        smooth(orange.lift, 0, 1.8),
        0,
        0,
        orange.landing
      )
    otherFx(run, orange, dt)
    playerFx(run, blue, dt)
    wake(run)
    snow(run)
    track.update()

    const s = blue.s,
      y = height(s, i),
      near = run.last ? run.closeness : 0
    const cold = run.chase ? 1 : run.last ? 0.91 * (1 - smooth(p, 0.19, 0.4)) : 0
    const incoming = !low && (run.racing || run.last) ? 1 - smooth(t, 0, run.last ? 1.36 : 2.25) : 0
    const portrait =
      run.racing && !low ? (1 - smooth(camera.aspect, 0.5, 0.85)) * (1 - smooth(t, 0.6, 2.25)) : 0
    const rearView = back && i === 2 && run.playing && !run.retry
    if (rearView && peek < 0.01) peekSide = blue.x > 0 ? -1 : 1
    peek = damp(peek, +rearView, 8.7, dt)
    const zoom = clamp(blue.speed / 21, 0, 1) * blue.tuck
    const close = smooth(Math.abs(run.gap), 4, 16)
    const center = mix(blue.x, orange.x, (run.last ? 0.37 : 0.25) * (1 - close))
    // Only rear and rear-quarter angles in 3D. A glance tracks the pair from the side.
    const angle = incoming * 0.604
    const lift = blue.lift
    const dist =
      6.68 +
      narrow * 2.44 -
      incoming * 0.98 -
      near * 0.61 +
      lift * 0.5 +
      (run.chase ? 0.42 : 0) +
      portrait * Math.max(0, 4.8 / camera.aspect - 8)
    const behind = s - dist * Math.cos(angle)
    const special = incoming
    const ahead = s + mix(13, 1.86, special)
    const x = run.releaseTime > 0 ? 0 : mix(center, (blue.x + orange.x) * 0.5, incoming)
    camera.position.set(
      centre(behind, i) + x * 0.84 + Math.sin(angle) * dist - blue.lean * 0.29,
      y +
        3.03 +
        narrow * 0.48 +
        drift(blue.x) * 0.55 +
        lift * 0.56 +
        (surface(s, blue.x, i) - height(s, i)) * 0.61 -
        1.52 * special +
        0.93 * Number(run.chase),
      -behind
    )
    target.set(
      centre(ahead, i) + x * mix(0.52, 1, special),
      height(ahead, i) + mix(2.07, 1.23, special) + lift * 0.64,
      -ahead
    )

    // In portrait a bend can put the nearer skier outside the opening two-shot.
    if (portrait > 0) {
      const midX = (player.root.position.x + companion.position.x) / 2
      const midZ = (player.root.position.z + companion.position.z) / 2
      const aim = (camera.position.z - target.z) / (camera.position.z - midZ)
      const framed = camera.position.x + (midX - camera.position.x) * aim
      target.x = mix(target.x, framed, portrait)
    }
    // Keep both skis and their landing shadows in frame on a jump.
    if (!low) {
      const pocket = run.last || i === 2 ? run.draft * (1 - launch) : 0
      camera.position.x += pocket * 1.49
      if (run.overtaken && i < 2) {
        const sweep = run.passingSide * smooth(-run.gap, 0.25, 2.64) * (1 - smooth(-run.gap, 3.45, 6.89))
        camera.position.x -= sweep * 1.83
        target.x += sweep * 2.97
      }
      if (launch > 0) {
        const mid = side ? (player.root.position.x + companion.position.x) * 0.5 : player.root.position.x
        const follow = centre(behind, i) + x + jumpSide * (3.9 - narrow * 1.32)
        camera.position.x = mix(camera.position.x, side ? mid + 1.71 * side : follow, launch)
        camera.position.y += launch * 1.15
        target.lerp(new T.Vector3(mid, player.root.position.y + 0.77, -s - 2.34), launch * 0.87)
      }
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
      camera.position.y = Math.max(camera.position.y, height(-camera.position.z, i) + 2.53)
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
      camera.position.x += 0.05 * jolt * Math.cos(38 * t)
    }
    if (run.retry) {
      const at = companion.position
      camera.position.set(at.x + 1.95, at.y + 1.81, at.z + 4.8 + narrow * 1.2)
      target.set(at.x, at.y + 0.934, at.z)
    }
    camera.fov =
      53 +
      12 * narrow +
      (low ? 0 : 5.86 * zoom + 4.2 * run.kick + run.draft * 3.34 + run.ice * 4.74 - 4 * run.impact)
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
    camera.lookAt(target)
    if (!low) {
      if (run.shot === 'approach') camera.rotateZ(-0.047 * blue.lean)
      if (run.shot === 'skis') camera.rotateZ(-0.068)
    }
    camera.updateProjectionMatrix()
    world.sky.position.copy(camera.position)
    world.light.value = cold
    post.u.sunset.value =
      i === 1 ? 1 : run.last ? 0.79 * smooth(p, 0.17, 0.35) * (1 - smooth(p, 0.51, 0.7)) : 0
    post.u.night.value = i === 2 ? 0.81 : 0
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

import * as T from 'three'
import { clamp, damp, mix, random, smooth } from './course'
import { enamel, vignette } from './paint'
import { landscape } from './valley'
import { skier } from './skier'
import { pairFraming } from './framing'
import { disposeViews, flightPitch, followLift, shadowDisk, tipTime } from './fieldView'
import { skiTrail, buildPartnerRibbon, snowballs } from './starlightEffects'
import type { FieldSkier } from './fieldSkier'
import type { DualInput, MeadowAction } from './meadowPlay'
import { ZenPlay, sector, season } from './zenCourse'
import { chairlift } from './chairlift'
import { liftStation } from './liftStation'
import { zenScenery } from './zenScenery'
import { sunrise } from './sunrise'

function spindrift(scene: T.Scene) {
  const rnd = random(361)
  const g = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(640 * 3), 3)
  const sizes = new T.BufferAttribute(new Float32Array(640), 1)
  const seeds = Array.from({ length: 640 }, () => [rnd(), rnd(), rnd() - 0.5])
  g.setAttribute('position', pos)
  g.setAttribute('radius', sizes)
  const p = new T.Points(
    g,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { gold: { value: 0 } },
      vertexShader: `attribute float radius; varying float a;void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(radius*690./-v.z,.1,26.);
      a=smoothstep(0.,.05,radius)*smoothstep(1.6,3.5,-v.z);
    }`,
      fragmentShader: `varying float a;uniform float gold;void main(){
      vec3 tint=mix(vec3(.87,.94,1.),vec3(1.,.87,.47),gold);
      gl_FragColor=vec4(tint,a*(1.-smoothstep(.02,.5,length(gl_PointCoord-.5))));
    }`
    })
  )
  p.frustumCulled = false
  scene.add(p)
  return (m: ZenPlay, low: boolean) => {
    let j = 0
    p.material.uniforms.gold.value = smooth(m.run.flow.level, 1, 3) * 0.67
    for (const f of m.pair) {
      if (f.airborne || f.rest) continue
      const n = low ? 48 : 156
      const amount = 0.54 + Math.abs(f.pose.lean) * 0.71 + f.pose.landing * 1.43
      for (let i = 0; i < n; i++) {
        const [start, b, z] = seeds[j]
        const age = (start + m.run.time * 2.4) % 1
        const s = f.s - 0.48 - age * 6.7
        const x =
          m.course.center(s) + f.offset + (i % 2 ? 0.21 : -0.21) + z * 3.3 * age * amount - 0.22 * age * f.vx
        pos.setXYZ(
          j,
          x,
          m.course.height(s) - m.originY + 0.073 + age * (1 - age) * b * 2.3 * amount,
          m.origin - s
        )
        sizes.setX(j++, (0.042 + 0.071 * b * amount) * (1 - age))
      }
    }
    for (const ball of m.pelts) {
      if (!ball.hit) continue
      const u = (m.run.time - ball.burstAt) / 0.55
      for (let i = 0; i < (low ? 9 : 38); i++) {
        const [a, b, c] = seeds[i]
        const r = a * (0.36 + 2.55 * u)
        pos.setXYZ(
          j,
          ball.x + Math.cos(b * 6.28) * r,
          ball.y + c * r - u * u,
          ball.z + Math.sin(b * 6.28) * r
        )
        sizes.setX(j++, (0.12 + 0.23 * a) * (1 - u))
      }
    }
    g.setDrawRange(0, j)
    sizes.needsUpdate = pos.needsUpdate = true
  }
}

export function zenMode(
  renderer: T.WebGLRenderer,
  sky: T.Texture,
  trees: T.Texture,
  action: MeadowAction,
  seed: number,
  section: number,
  painting: T.Texture
) {
  const model = new ZenPlay(action, seed, section)
  const { course: c, run, chuan: a, xiao: b } = model
  const scene = new T.Scene()
  const world = landscape(sky)
  if (section === 0) model.watchDawn()
  scene.add(world.stage)
  const mat = enamel()
  const props = zenScenery(scene, mat, trees, model)
  const dawn = sunrise(props.subjects, painting)
  const drawPelts = snowballs(scene, mat)
  const station = liftStation(scene, mat, model, painting, trees)
  const clothes = enamel(true)
  const blue = skier(true, clothes),
    orange = skier(false, clothes)
  props.subjects.add(blue.root, orange.root)
  const cam = new T.PerspectiveCamera(56, 1, 0.23, 1000)
  const post = vignette(true)
  const ribbon = buildPartnerRibbon(scene)
  const dust = spindrift(scene)
  const trails = [skiTrail(scene, 0x4b8697), skiTrail(scene, 0xd9753f)]
  const floor = (s: number, x: number) => c.surface(s, x - c.center(s))
  const shadows = [shadowDisk(scene, floor), shadowDisk(scene, floor)]
  const gaze = new T.Vector3()
  let fit = pairFraming()
  let frameTime = 0
  let energy = 0
  let full = model.soloAssist
  let lift: ReturnType<typeof chairlift> | undefined
  let vista = ''
  const label = renderer.domElement.getAttribute('aria-label')!
  function tick(dt: number, input: DualInput) {
    const y = model.originY,
      origin = model.origin
    frameTime = dt
    model.tick(dt, input)
    if (model.atFoot) return
    for (let j = 0; j < 2; j++) {
      if (origin !== model.origin) trails[j].shift(y - model.originY, model.origin - origin)
      trails[j].push(model.pair[j])
    }
  }
  function pose(f: FieldSkier, other: FieldSkier, actor: typeof blue, own: boolean) {
    const p = f.pose,
      t = model.morningTime
    const air = f.airborne ? Math.sin(Math.PI * clamp(p.airTime / p.airDuration, 0, 1)) : 0
    const s = f.airborne && p.airTime < tipTime ? p.launchS : f.s
    const slope = Math.atan((c.height(s + 0.45) - c.height(s - 0.45)) / 0.9)
    const pitch = flightPitch(p, slope, f.overIce ? 0.56 * p.pitch : p.pitch)
    const side = other.offset > f.offset ? 1 : -1
    const look = Math.max(
      own ? 0 : model.glance,
      (0.12 + 0.57 * smooth(Math.sin(0.59 * t + (own ? 0 : 0.71)), 0.37, 0.95)) *
        (1 - smooth(Math.abs(f.s - other.s), 3, 8))
    )
    actor.root.position.set(f.x, f.y + 0.02, f.z)
    const first = model.firstView
    const exchange = smooth(t, 13.4, 14.1) * (1 - smooth(t, 15.2, 16.1))
    actor.root.rotation.set(
      pitch,
      -f.heading - 0.18 * side * air - 0.087 * side * first,
      -p.lean * 0.106,
      'YXZ'
    )
    actor.pose(
      run,
      t + (own ? 0 : 0.58),
      -side * mix(look, exchange * 0.91, first),
      air,
      0,
      0,
      0,
      undefined,
      own,
      f,
      own ? 0 : model.peakGesture || f.point
    )
    actor.head.rotation.x += first * 0.41
  }
  function aim(f: FieldSkier, aspect: number, low: boolean) {
    const s = full ? model.progressS : f.s
    const i = sector(s)
    const ice = season(i) === 2
    const d = ice ? s - c.shape(i).iceLip : season(i) === 1 ? s - c.shape(i).lip : -200
    const over = smooth(d, -14, 21) * (1 - smooth(d, 38, 82))
    const mid = full ? (a.x + b.x) * 0.5 : f.x
    const offset = full ? (a.offset + b.offset) * 0.5 : f.offset
    // Keep the horizon level on a short hop. Follow just enough of the
    // higher rider to leave headroom, without pitching toward them.
    const ground = full ? (a.ground + b.ground) * 0.5 : f.ground
    const rise = (full ? Math.max(a.y, b.y) : f.y) - ground
    const ref = ground + mix(followLift(rise, 5), rise, over)
    const slope = c.heading(s)
    const close = full ? smooth(Math.abs(a.s - b.s), 1, 6) : 0
    const vista = full && !low ? model.panorama * (1 - over) : 0
    const pullback = 2.5 * close + 5.6 * vista
    const distance = (full ? 7.55 : 6.55) + over * 3.9 + Math.max(0, 0.97 - aspect) * 3.9 + pullback * over
    const behind = s - distance
    const cx = mid - distance * slope + over * (ice ? 2.2 : low ? 3.6 : 6.5)
    const eyeHeight = 3.1 + distance * 0.072
    const eye = Math.max(
      floor(behind, cx) - model.originY + 1.61,
      ref + eyeHeight + 0.83 * vista + over * (ice ? 5.4 : 4.4)
    )
    cam.position.set(cx, eye, model.origin - behind)
    const down = full ? (a.y + b.y) * 0.5 : f.y
    // Keep the horizon and both silhouettes in frame as the ground falls away.
    gaze.set(
      mix(mid + slope * 10, c.center(s + 10) + offset, 0.68),
      0.04 + mix(eye - eyeHeight, down - (ice ? 8.1 : 5.48), over) + (low ? 0 : 1.1 * model.meteorShower),
      model.origin - s - 10 + 8.2 * over
    )
    if (ice && d > 0 && d < 126) {
      // Aim between the body and its reflection until the skis meet.
      // The apparent angle, rather than a fixed distance after takeoff,
      // handles slow glides and an early release with the same camera.
      const plane = c.mirrorHeight(s) - model.originY
      const height = down - plane
      const body = Math.atan2(eye - down - 0.9, distance)
      const image = Math.atan2(eye + down + 0.9 - 2 * plane, distance)
      const pitch = mix(body, image, 0.51)
      const aim = eye - Math.tan(pitch) * (cam.position.z - gaze.z)
      gaze.y = mix(gaze.y, aim, smooth(d, 6, 27) * smooth(height, 0, 4))
    }
    const gate = model.station - s
    const aimStation = smooth(gate, 8, 40) * (1 - smooth(gate, 90, 150))
    const mountain = smooth(s, 165, 217) * (1 - smooth(s, 264, 373))
    gaze.x = mix(gaze.x, mid + 1.56, mountain * 0.75)
    gaze.x = mix(
      gaze.x,
      mid + (10 * (c.center(model.station) + c.width(model.station) - 3 - mid)) / Math.max(15, gate),
      aimStation * 0.6
    )
    gaze.y += (low ? 0.55 : 1.26) * mountain
    cam.aspect = aspect
    cam.fov = 59 + 6 * clamp(1.23 - aspect, 0, 1) + (low ? 0 : 3.6 * over)
    const opening = model.firstView
    if (opening > 0) {
      const pull = low ? 1 : smooth(model.morningTime, 0, 11)
      const back = (13.75 + 4.95 * pull) * Math.max(1, 0.57 / aspect)
      const lens = 47 + 3 * pull + 5 * clamp(1 - aspect, 0, 1)
      const ground = Math.max(floor(s - back, mid) - model.originY - down, 0)
      const rim = Math.max(ground + 1.1, back * (0.209 + 0.013 * pull))
      const eyeX = mid - 0.46 + 0.33 * pull
      cam.position.x = mix(cam.position.x, eyeX, opening)
      cam.position.y = mix(cam.position.y, down + rim, opening)
      cam.position.z = mix(cam.position.z, model.origin - s + back, opening)
      gaze.x = mix(gaze.x, mid + 0.2, opening)
      gaze.y = mix(gaze.y, down + rim + 1.04, opening)
      gaze.z = mix(gaze.z, model.origin - s - 6, opening)
      cam.fov = mix(cam.fov, lens, opening)
    }
    cam.lookAt(gaze)
    // Pull back along the lens axis, keeping the skyline and the slope
    // at the same angle as we enter or leave the idle view.
    cam.translateZ(pullback * (1 - over) * (1 - opening))
    if (!low) cam.rotateZ(-0.032 * f.pose.lean)
    if (full) fit(cam, blue, orange, frameTime, 1)
    cam.position.y = Math.max(
      cam.position.y,
      floor(model.origin - cam.position.z, cam.position.x) - model.originY + 1.61
    )
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    world.sky.position.copy(cam.position)
    const approach = smooth(s, 248, 525)
    const size = mix(0.544 + 0.173 * approach, 0.606, opening)
    // The piste curls past the shoulder after the turn-off. Carry the
    // peak out to the right before exposing the next valley.
    const angle =
      mix(0.057 + 0.084 * opening, 0.31, smooth(aspect, 0.42, 1.75)) +
      0.17 * approach +
      1.67 * smooth(s, 460, 715)
    dawn.place(cam, angle - mid / 1700, mix(0.232 + 0.078 * approach, 0.355, opening), size)
    props.focus(cam, mid, model.origin - s)
  }
  function draw(_aspect: number, low: boolean) {
    if (vista !== model.vistaName) {
      vista = model.vistaName
      renderer.domElement.setAttribute('aria-label', '一起滑雪 · ' + vista)
    }
    if (model.riding) {
      lift ??= chairlift(sky, trees, mat, model, blue, orange, painting)
      const { width, height } = renderer.domElement
      if (post.target.width !== width || post.target.height !== height) post.resize(width, height)
      const light = lift.aim(cam, width / height, low)
      const u = post.u
      u.speed.value = u.gliding.value = u.night.value = 0
      u.sunset.value = light.dusk
      u.memory.value = 0.21
      u.glow.value = 0.28
      u.fog.value = light.fog
      renderer.setRenderTarget(post.target)
      renderer.render(lift.scene, cam)
      renderer.setRenderTarget(null)
      renderer.setViewport(0, 0, width, height)
      renderer.render(post.scene, post.camera)
      return
    }
    const together = model.atFoot || model.soloAssist
    if (full !== together) {
      full = together
      fit = pairFraming()
    }
    pose(a, b, blue, true)
    pose(b, a, orange, false)
    shadows[0](a)
    shadows[1](b)
    ribbon(model, 0, -99)
    dust(model, low)
    drawPelts(model.pelts)
    station(low ? 0 : run.time)
    energy = damp(energy, run.flow.level / 3, 2.3, frameTime)
    const sun = props.update(low)
    const weight = 1 - smooth(model.progressS, 493, 606)
    const shade = weight * (1 - model.daylight)
    world.sky.visible = model.progressS > 380
    dawn.light(model.morningTime, model.daylight, 1 - smooth(model.progressS, 660, 730), low)
    world.light.value = 0.39 * sun.day + 0.065 * sun.dusk
    const u = post.u
    u.night.value = mix(0.76 * sun.lake + 0.59 * sun.veil, 1 - 0.69 * smooth(model.morningTime, 0, 13), shade)
    u.sunset.value = (0.87 * sun.dusk + 0.14 * sun.day + 0.08 * sun.veil) * (1 - weight)
    u.memory.value = (0.14 + 0.21 * sun.dusk) * (1 - weight)
    u.glow.value = 0.23 + 0.36 * energy + 0.35 * sun.dusk
    u.fog.value = 0.099 * sun.day * (1 - weight)
    u.gliding.value = energy * 3
    u.rush.value = 0
    const { width: w, height: h } = renderer.domElement
    const pane = full ? w : Math.floor(w / 2)
    if (post.target.width !== pane || post.target.height !== h) post.resize(pane, h)
    for (let j = 0; j < (full ? 1 : 2); j++) {
      const f = model.pair[j]
      const width = j ? w - pane : pane
      aim(f, width / h, low)
      u.speed.value = low ? 0 : 0.19 * f.pose.tuck + 0.095 * energy
      u.travel.value = f.s
      renderer.setScissorTest(false)
      props.reflect(renderer, cam)
      renderer.setRenderTarget(post.target)
      renderer.render(scene, cam)
      renderer.setRenderTarget(null)
      renderer.setViewport(j * pane, 0, width, h)
      renderer.setScissor(j * pane, 0, width, h)
      renderer.setScissorTest(!full)
      renderer.render(post.scene, post.camera)
    }
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, w, h)
  }
  function dispose() {
    vista = ''
    renderer.domElement.setAttribute('aria-label', label)
    props.dispose()
    painting.dispose()
    post.target.dispose()
    if (lift) disposeViews(scene, post.scene, lift.scene)
    else disposeViews(scene, post.scene)
  }
  return {
    kind: 'zen' as const,
    run,
    model,
    draw,
    tick,
    dispose,
    get nextSection() {
      return sector(model.progressS) + 1
    },
    get nearby() {
      return model.vistaName
    },
    resetControls: () => model.resetControls(),
    toggleSoloAssist: () => model.toggleSoloAssist()
  }
}

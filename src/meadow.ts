import * as T from 'three'
import { clamp, smooth } from './course'
import { enamel, vignette } from './paint'
import { skier } from './skier'
import { pairFraming } from './framing'
import { landscape } from './valley'
import { MeadowPlay, type DualInput, type MeadowAction } from './meadowPlay'
import { StarlightPostcard, savePicture } from './starlightPostcard'
import { movingProps } from './starlightSet'
import { buildStarlightWorld, snowmanMesh } from './starlightScenery'
import { buildInteractiveVisuals, skiTrail } from './starlightEffects'
import { finishLine, groundY, skyHeight, trackCenter, trackSlopeX } from './starlightCourse'

type Rider = ReturnType<typeof skier>
type Pose = MeadowPlay['chuan']

export interface PartnerBeacon {
  visible: boolean
  x: number
  y: number
  angle: number
}

function shadowDisk(scene: T.Scene) {
  const disk = new T.Mesh(
    new T.PlaneGeometry(1.8, 3.6).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { light: { value: 1 } },
      vertexShader: `varying vec2 p; void main(){ p=2.*uv-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 p; uniform float light; void main(){ gl_FragColor=vec4(.22,.32,.52,(1.-smoothstep(.04,1.,length(p)))*light); }`
    })
  )
  scene.add(disk)
  return (at: Pose) => {
    const lift = at.upper >= 0 ? 0 : at.pose.lift
    disk.position.set(at.x + 0.09 + lift * 0.35, at.ground + 0.05, at.z + 0.04 + lift * 0.15)
    disk.rotation.set(
      Math.atan((groundY(at.s + 1, at.x) - groundY(at.s - 1, at.x)) * 0.5),
      -at.heading,
      0,
      'YXZ'
    )
    disk.visible = lift < 4.5 && at.state !== 'rescue'
    disk.material.uniforms.light.value = Math.max(0.08, 0.42 - lift * 0.09)
  }
}

export function meadow(renderer: T.WebGLRenderer, sky: T.Texture, trees: T.Texture, action: MeadowAction) {
  const model = new MeadowPlay(action)
  const { run } = model
  const photos = new StarlightPostcard()
  const scene = new T.Scene()
  const viewBlue = new T.PerspectiveCamera(58, 1, 0.31, 1000)
  const viewOrange = new T.PerspectiveCamera(58, 1, 0.31, 1000)
  const postBlue = vignette(),
    postOrange = vignette()
  const world = landscape(sky)
  const mat = enamel(),
    fabric = enamel(true)
  const a = skier(true, fabric),
    b = skier(false, fabric)
  scene.add(world.stage, a.root, b.root)

  const scenery = buildStarlightWorld(scene, mat, trees)
  const visuals = buildInteractiveVisuals(scene, mat, model, scenery.overheadLamps)
  const props = movingProps(scene, mat, model, snowmanMesh(mat))
  const portrait = new T.PerspectiveCamera(50, 1.6, 0.35, 1000)
  const paperPost = vignette()
  paperPost.resize(576, 360)
  const trailA = skiTrail(scene, 0x3596e8)
  const trailB = skiTrail(scene, 0xf27d29)
  const shadowA = shadowDisk(scene)
  const shadowB = shadowDisk(scene)

  const look = new T.Vector3(),
    proj = new T.Vector3()
  let lowMotion = false
  const beacons: { blue: PartnerBeacon; orange: PartnerBeacon } = {
    blue: { visible: false, x: 0.5, y: 0.5, angle: 0 },
    orange: { visible: false, x: 0.5, y: 0.5, angle: 0 }
  }

  function poseRider(person: Rider, at: Pose, blue: boolean) {
    const r = blue ? run.blue : run.orange
    const air =
      at.state === 'rescue'
        ? Math.sin(Math.PI * clamp((run.time - at.stateAt) / 0.69, 0, 1))
        : Math.max(0, Math.sin((Math.PI * r.airTime) / (r.airDuration || 1)))
    const side = blue ? 1 : -1
    const yFront = at.upper >= 0 ? skyHeight(at.upper, at.s + 1) : groundY(at.s + 1, at.x),
      yBack = at.upper >= 0 ? skyHeight(at.upper, at.s - 1) : groundY(at.s - 1, at.x)
    const pitch = Math.atan((yFront - yBack) / 2)
    person.root.visible = !at.wrapped
    if (at.wrapped) return
    person.root.position.set(at.x, at.y + 0.02, at.z)
    person.root.rotation.set(
      pitch * (1 - air) + r.pitch * air * 0.45,
      -at.heading +
        (lowMotion ? 0 : r.spin * (1 - smooth(r.airTime / r.airDuration || 0, 0.52, 0.91))) +
        air * 0.22 * side -
        0.67 * side * smooth(at.s, finishLine + 12, finishLine + 25),
      -r.lean * 0.16 * (1 - air),
      'YXZ'
    )
    const age = run.time - at.buriedAt
    const dust = smooth(age, 0.08, 0.24) * (1 - smooth(age, 0.28, 0.6))
    person.pose(
      run,
      run.time + (blue ? 0 : 0.4),
      side * (0.3 + 0.4 * air),
      air,
      0,
      dust * 0.5,
      0,
      undefined,
      blue,
      at
    )
  }

  let fit = pairFraming(),
    frameDt = 0
  function aimPlayerCamera(
    cam: T.PerspectiveCamera,
    me: Pose,
    isBlue: boolean,
    aspect: number,
    low: boolean
  ) {
    const r = isBlue ? run.blue : run.orange
    const narrow = clamp(1.25 - aspect, 0, 1)
    const partner = isBlue ? model.xiao : model.chuan
    const along = partner.s - me.s
    const duet =
      model.soloAssist && !isBlue
        ? 0
        : (1 - smooth(Math.abs(along), 8, 20)) * (1 - smooth(Math.abs(me.offset - partner.offset), 10, 22))
    const aheadX = trackCenter(me.s + 18) + me.offset * 0.55
    const aheadY = groundY(me.s + 18, aheadX)
    const skyway = smooth(r.lift, 3.5, 10)
    const spread = Math.abs(partner.offset - me.offset)
    const room = model.soloAssist ? Math.max(0, -along) + spread * 0.27 : spread * 0.48 + narrow * 3
    const rescue = me.state === 'rescue'
    const dist = 6.3 + narrow * 1.5 + 1.9 * skyway + duet * room + (rescue ? 6 : 0)
    const leadX = trackSlopeX(me.s) * 2.2
    cam.aspect = aspect
    const middle = duet * (model.soloAssist ? 0.48 : 0.34 * smooth(aspect, 0.33, 0.85))
    const dx = (partner.x - me.x) * middle
    const base = me.y + 3.18 + skyway * 2.6 + Math.max(0, dist - 8) * 0.14
    cam.position.set(me.x - leadX * 0.63 + dx, base, me.z + dist)
    look.set(me.x * 0.55 + aheadX * 0.45, me.y * 0.5 + aheadY * 0.5 + 1.15, me.z - 15)
    cam.position.y = Math.max(cam.position.y, groundY(-cam.position.z, cam.position.x) + 1.4)
    look.x += dx
    look.y += skyway * 2.2
    if (rescue) {
      cam.position.y = me.ground + 3.45
      look.set(me.x, me.y + 1.2, me.z - 3)
    }
    const high = me.pose.lift >= partner.pose.lift ? me : partner
    if (model.soloAssist && (high.upper >= 0 || high.slung || (high.pose.launchS > 0 && high.airborne))) {
      const raised = smooth(high.pose.lift, 4.5, 9.8) * (1 - smooth(Math.abs(along), 15, 26))
      const side = high.offset > 0 ? -1 : 1
      const x = (me.x + partner.x) * 0.5,
        z = Math.max(me.z, partner.z)
      const far = Math.max(me.y, partner.y)
      cam.position.lerp(proj.set(x + side * (low ? 5.4 : 8.6), far + 6.2, z + 9.4), raised)
      look.lerp(proj.set(x, (me.y + partner.y) * 0.5 + 1.2, (me.z + partner.z) * 0.5 - 1.2), raised)
    }
    if (aspect < 0.65 && !model.soloAssist) look.x = me.x + leadX * 0.68
    cam.lookAt(look)
    if (!low) cam.rotateZ(-0.042 * r.lean)
    const burst = 1 - smooth(run.time - model.director.burstAt, 0.72, 1.8)
    cam.fov = 60 + 8 * narrow + (low ? 2 : 5.5 * r.tuck + 2.5 * r.stomp + 5 * burst)
    if (model.soloAssist) {
      const weight = 1 - smooth(Math.abs(along), 10, 21)
      if (!me.wrapped && !partner.wrapped) fit(cam, a, b, frameDt, weight)
      else cam.translateZ(Math.max(0, ((spread + 3) / Math.max(0.3, aspect)) * 0.77 - dist) * weight)
    }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  function aimRescue(cam: T.PerspectiveCamera, aspect: number) {
    const { chuan: a, xiao: b, director: d } = model
    const caught = d.caught > 0 ? a : b,
      pivot = caught === a ? b : a
    const age = run.time - d.ropeAt
    const close = smooth(age, 0.28, 0.93)
    const side = d.ropeSide
    const s = caught.s
    const width = clamp(1.3 / aspect, 0.8, 2.55)
    const far = 1 - smooth(Math.abs(caught.s - pivot.s), 13, 22)
    const x = trackCenter(s) + side * (18.2 - 11 * close)
    const y = groundY(s, caught.x) + 3.2 + close * 1.7
    cam.position.set(x, y, -s + width * (8.4 + 2.45 * close))
    const pull = 0.35 * far * close
    look.set(caught.x * (1 - pull) + pivot.x * pull, caught.y * 0.67 + pivot.y * 0.33 + 1.08, -s - 1.4)
    cam.aspect = aspect
    cam.fov = lowMotion ? 62 : 68 - 7 * close
    cam.lookAt(look)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  function aimFinishCamera(cam: T.PerspectiveCamera, aspect: number) {
    const { chuan: me, xiao: pal } = model
    const t = run.time - model.finishedAt
    const midX = (me.x + pal.x) * 0.5,
      midY = (me.y + pal.y) * 0.5,
      midZ = (me.z + pal.z) * 0.5
    const sweep = lowMotion ? 0 : -0.29 * (1 - smooth(t, 0, 2.65))
    cam.aspect = aspect
    // Panoramic widescreen finale looking slightly upward at both skiers & the aurora fireworks!
    const d = 8.8 + Math.max(0, Math.abs(me.s - pal.s) - 3) * 0.8 + Math.max(0, 1 - aspect) * 5
    cam.position.set(midX + Math.sin(sweep) * d, midY + 2.25 + d * 0.11, midZ + d * 0.84)
    look.set(midX, midY + 2.3, midZ - 4)
    cam.lookAt(look)
    cam.fov = 60
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  function updateBeacon(out: PartnerBeacon, cam: T.PerspectiveCamera, me: Pose, partner: Pose) {
    proj.set(partner.x, partner.y + 1.5, partner.z).project(cam)
    const behind = proj.z > 1
    let nx = behind ? -proj.x : proj.x
    let ny = behind ? -proj.y : proj.y
    out.visible = !model.mergedView && Math.abs(partner.s - me.s) > 24 && partner.s < me.s
    if (!out.visible) return
    const scale = Math.max(Math.abs(nx), Math.abs(ny), 0.001)
    if (scale > 0.86 || behind) {
      nx = (nx / scale) * 0.86
      ny = (ny / scale) * 0.86
    }
    out.x = clamp((nx + 1) * 0.5, 0.08, 0.92)
    out.y = clamp((1 - ny) * 0.5, 0.12, 0.88)
    out.angle = Math.atan2(-ny, nx)
  }

  function tick(dt: number, input: DualInput) {
    frameDt = dt
    model.tick(dt, input)
    trailA.push(model.chuan)
    trailB.push(model.xiao)
  }

  function restart() {
    fit = pairFraming()
    photos.reset()
    model.restart()
    trailA.reset()
    trailB.reset()
  }

  function shoot(slot: number, width: number, height: number) {
    const { chuan: left, xiao: right } = model
    const mid = model.progressS
    const x = (left.x + right.x) / 2
    if (model.rescued) aimRescue(portrait, 1.6)
    else if (slot === 3) aimFinishCamera(portrait, 1.6)
    else {
      const dy = Math.abs(left.y - right.y)
      const gap = Math.abs(left.s - right.s)
      const w = Math.abs(left.x - right.x)
      // Compose both real riders at one instant, with room above the throw.
      const d = Math.max(7.6, w * 0.9 + 4, dy * 1.45 + 6, gap * 0.87 + 8)
      const y = (left.y + right.y) / 2
      const angle = slot === 0 ? 0.18 : slot === 1 ? -0.18 : 0.12
      portrait.position.set(x + d * angle, Math.max(left.y, right.y) + 1.75 + 0.16 * d, -mid + d)
      if (gap > 21) portrait.position.x += d * 0.36
      portrait.position.y = Math.max(
        portrait.position.y,
        groundY(-portrait.position.z, portrait.position.x) + 1.7
      )
      look.set(x, y + 1.41, -mid)
      portrait.lookAt(look)
      portrait.aspect = 1.6
      portrait.fov = 52
      portrait.updateProjectionMatrix()
      portrait.updateMatrixWorld()
    }
    world.sky.position.copy(portrait.position)
    scenery.grove.focus(x, -mid)
    scenery.applyAtmosphere(portrait, mid, run.time, lowMotion, paperPost)
    renderer.setScissorTest(false)
    renderer.setRenderTarget(paperPost.target)
    renderer.render(scene, portrait)
    renderer.setRenderTarget(null)
    const w = Math.min(576, width, Math.floor(1.6 * height)),
      h = Math.round(w / 1.6)
    renderer.setViewport(0, 0, w, h)
    renderer.render(paperPost.scene, paperPost.camera)
    photos.capture(slot, renderer.domElement, w, h)
    photos.develop(model)
  }

  function draw(aspect: number, low: boolean) {
    const { chuan: me, xiao: pal } = model
    const t = run.time
    lowMotion = low
    const width = renderer.domElement.width,
      height = renderer.domElement.height

    poseRider(a, me, true)
    poseRider(b, pal, false)
    shadowA(me)
    shadowB(pal)
    world.light.value = 0.14 + 0.08 * (model.litCount / Math.max(1, model.totalLamps))
    scenery.updateShared(model, low)
    props(low)
    visuals(height)
    const slot = photos.next(model)
    if (slot >= 0) shoot(slot, width, height)

    if (model.mergedView) {
      if (postBlue.target.width !== width || postBlue.target.height !== height) postBlue.resize(width, height)
      if (model.rescued) aimRescue(viewBlue, aspect)
      else aimFinishCamera(viewBlue, aspect)
      world.sky.position.copy(viewBlue.position)
      scenery.grove.focus((me.x + pal.x) * 0.5, (me.z + pal.z) * 0.5)
      scenery.applyAtmosphere(viewBlue, model.progressS, t, low, postBlue)
      postBlue.u.speed.value = postBlue.u.glow.value = postBlue.u.powder.value = 0
      postBlue.u.travel.value = me.s
      renderer.setScissorTest(false)
      renderer.setViewport(0, 0, width, height)
      renderer.setRenderTarget(postBlue.target)
      renderer.render(scene, viewBlue)
      renderer.setRenderTarget(null)
      renderer.render(postBlue.scene, postBlue.camera)
      beacons.blue.visible = beacons.orange.visible = false
      return
    }

    const full = model.soloAssist
    const halfW = full ? width : Math.floor(width / 2),
      rightW = width - halfW
    const halfAspect = halfW / Math.max(1, height)
    if (postBlue.target.width !== halfW || postBlue.target.height !== height) postBlue.resize(halfW, height)
    if (!full && (postOrange.target.width !== rightW || postOrange.target.height !== height))
      postOrange.resize(rightW, height)

    // Left viewport: P1 Chuan (Blue 36)
    aimPlayerCamera(viewBlue, me, true, halfAspect, low)
    updateBeacon(beacons.blue, viewBlue, me, pal)
    world.sky.position.copy(viewBlue.position)
    scenery.grove.focus(me.x, me.z)
    scenery.applyAtmosphere(viewBlue, me.s, t, low, postBlue)
    postBlue.u.speed.value = low ? 0 : run.blue.tuck * 0.38 + (me.boost > 0 ? 0.32 : 0)
    postBlue.u.glow.value = smooth(run.blue.lift, 0.3, 2.5) * 0.28
    postBlue.u.travel.value = me.s
    postBlue.u.powder.value = low ? 0 : me.powder
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, halfW, height)
    renderer.setRenderTarget(postBlue.target)
    renderer.render(scene, viewBlue)

    if (full) {
      beacons.orange.visible = false
      renderer.setRenderTarget(null)
      renderer.setViewport(0, 0, width, height)
      renderer.render(postBlue.scene, postBlue.camera)
      return
    }

    // Right viewport: P2 Xiaoman (Orange 35)
    aimPlayerCamera(viewOrange, pal, false, rightW / Math.max(1, height), low)
    updateBeacon(beacons.orange, viewOrange, pal, me)
    world.sky.position.copy(viewOrange.position)
    scenery.grove.focus(pal.x, pal.z)
    scenery.applyAtmosphere(viewOrange, pal.s, t, low, postOrange)
    postOrange.u.speed.value = low ? 0 : run.orange.tuck * 0.38 + (pal.boost > 0 ? 0.32 : 0)
    postOrange.u.glow.value = smooth(run.orange.lift, 0.3, 2.5) * 0.28
    postOrange.u.travel.value = pal.s
    postOrange.u.powder.value = low ? 0 : pal.powder
    renderer.setViewport(0, 0, rightW, height)
    renderer.setRenderTarget(postOrange.target)
    renderer.render(scene, viewOrange)

    // Blit left & right halves cleanly.
    renderer.setRenderTarget(null)
    renderer.setScissorTest(true)
    renderer.setViewport(0, 0, halfW, height)
    renderer.setScissor(0, 0, halfW, height)
    renderer.render(postBlue.scene, postBlue.camera)
    renderer.setViewport(halfW, 0, rightW, height)
    renderer.setScissor(halfW, 0, rightW, height)
    renderer.render(postOrange.scene, postOrange.camera)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, width, height)
  }

  function dispose() {
    paperPost.target.dispose()
    postBlue.target.dispose()
    postOrange.target.dispose()
    const materials = new Set<T.Material>()
    for (const s of [scene, paperPost.scene, postBlue.scene, postOrange.scene]) {
      s.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Sprite || o instanceof T.Points) {
          if (o instanceof T.InstancedMesh) o.dispose()
          if (!(o instanceof T.Sprite)) o.geometry.dispose()
          materials.add(o.material)
        }
      })
    }
    for (const m of materials) {
      if ('map' in m && m.map instanceof T.CanvasTexture) m.map.dispose()
      m.dispose()
    }
  }

  return {
    run,
    tick,
    restart,
    resetControls: () => model.resetControls(),
    cancelTuck: () => model.resetControls(),
    draw,
    dispose,
    get nearby() {
      return model.nearby
    },
    get merged() {
      return model.mergedView
    },
    get finished() {
      return model.finished
    },
    get banner() {
      return model.run.time < model.bannerUntil ? model.banner : ''
    },
    get litCount() {
      return model.litCount
    },
    get totalLamps() {
      return model.totalLamps
    },
    get ribbonActive() {
      return model.ribbonActive
    },
    photos,
    model,
    save() {
      savePicture(photos.paper, '星光长坡·双人明信片')
    },
    get beacons() {
      return beacons
    },
    toggleSoloAssist: () => model.toggleSoloAssist(),
    jumpToAct: (i: number) => {
      photos.reset()
      model.jumpToAct(i)
      trailA.reset()
      trailB.reset()
    }
  }
}

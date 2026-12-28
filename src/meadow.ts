import * as T from 'three'
import { clamp, smooth } from './course'
import { enamel, vignette } from './paint'
import { skier } from './skier'
import { landscape } from './valley'
import { MeadowPlay, type DualInput, type MeadowAction } from './meadowPlay'
import { buildStarlightWorld } from './starlightScenery'
import { buildInteractiveVisuals, skiTrail } from './starlightEffects'
import { finishLine, groundY, trackCenter, trackSlopeX } from './starlightCourse'

type Rider = ReturnType<typeof skier>
type Pose = MeadowPlay['chuan']

export interface PartnerBeacon {
  visible: boolean
  x: number
  y: number
  dist: number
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
    const lift = at.pose.lift
    disk.position.set(at.x + 0.09 + lift * 0.35, at.ground + 0.05, at.z + 0.04 + lift * 0.15)
    disk.rotation.set(0, -at.heading, 0, 'YXZ')
    disk.visible = lift < 4.5
    disk.material.uniforms.light.value = Math.max(0.08, 0.42 - lift * 0.09)
  }
}

export function meadow(renderer: T.WebGLRenderer, sky: T.Texture, trees: T.Texture, action: MeadowAction) {
  const model = new MeadowPlay(action)
  const { run } = model
  const scene = new T.Scene()
  const viewBlue = new T.PerspectiveCamera(58, 1, 1.2, 1000)
  const viewOrange = new T.PerspectiveCamera(58, 1, 1.2, 1000)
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
  const trailA = skiTrail(scene, 0x3596e8)
  const trailB = skiTrail(scene, 0xf27d29)
  const shadowA = shadowDisk(scene)
  const shadowB = shadowDisk(scene)

  const look = new T.Vector3(),
    proj = new T.Vector3()
  let lowMotion = false
  const beacons: { blue: PartnerBeacon; orange: PartnerBeacon } = {
    blue: { visible: false, x: 0.5, y: 0.5, dist: 0, angle: 0 },
    orange: { visible: false, x: 0.5, y: 0.5, dist: 0, angle: 0 }
  }

  function poseRider(person: Rider, at: Pose, blue: boolean) {
    const r = blue ? run.blue : run.orange
    const air = Math.max(0, Math.sin((Math.PI * r.airTime) / (r.airDuration || 1)))
    const side = blue ? 1 : -1
    const yFront = groundY(at.s + 1, at.x),
      yBack = groundY(at.s - 1, at.x)
    const pitch = Math.atan((yFront - yBack) / 2)
    person.root.position.set(at.x, at.y + 0.02, at.z)
    person.root.rotation.set(
      pitch * (1 - air) + r.pitch * air * 0.45,
      -at.heading + (lowMotion ? 0 : r.spin) + air * 0.22 * side,
      -r.lean * 0.16 * (1 - air),
      'YXZ'
    )
    const age = run.time - at.buriedAt
    const dust = smooth(age, 0.08, 0.24) * (1 - smooth(age, 0.28, 0.6))
    person.pose(run, run.time + (blue ? 0 : 0.4), side * (0.3 + 0.4 * air), air, 0, dust * 0.5, 0, undefined, blue, at)
  }

  function aimPlayerCamera(cam: T.PerspectiveCamera, me: Pose, isBlue: boolean, aspect: number, low: boolean) {
    const r = isBlue ? run.blue : run.orange
    const narrow = clamp(1.25 - aspect, 0, 1)
    const aheadX = trackCenter(me.s + 18) + me.offset * 0.55
    const aheadY = groundY(me.s + 18, aheadX)
    const dist = 7.8 + narrow * 2.2 + smooth(r.lift, 0.5, 4) * 2.0
    const leadX = trackSlopeX(me.s) * 2.2
    cam.aspect = aspect
    cam.position.set(me.x - leadX * 0.45, me.y + 3.45 + smooth(r.lift, 0.5, 5) * 0.4, me.z + dist)
    look.set(me.x * 0.55 + aheadX * 0.45, me.y * 0.5 + aheadY * 0.5 + 1.15, me.z - 15)
    cam.position.y = Math.max(cam.position.y, groundY(-cam.position.z, cam.position.x) + 1.4)
    cam.lookAt(look)
    if (!low) cam.rotateZ(-0.042 * r.lean)
    cam.fov = 58 + 8 * narrow + (low ? 2 : 5.5 * r.tuck + 2.5 * r.stomp)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  function aimFinishCamera(cam: T.PerspectiveCamera, aspect: number) {
    const { chuan: me, xiao: pal } = model
    const t = run.time - model.finishedAt
    const midX = (me.x + pal.x) * 0.5,
      midY = (me.y + pal.y) * 0.5,
      midZ = (me.z + pal.z) * 0.5
    const sweep = Math.sin(t * 0.28) * 0.55
    cam.aspect = aspect
    // Panoramic widescreen finale looking slightly upward at both skiers & the aurora fireworks!
    cam.position.set(midX + Math.sin(sweep) * 14, midY + 5.2 + Math.min(3.5, t * 0.45), midZ + 13.5)
    look.set(trackCenter(finishLine), midY + 6.5, -(finishLine + 20))
    cam.lookAt(look)
    cam.fov = 60
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  function updateBeacon(out: PartnerBeacon, cam: T.PerspectiveCamera, me: Pose, partner: Pose) {
    const d = Math.hypot(partner.x - me.x, partner.z - me.z)
    proj.set(partner.x, partner.y + 1.5, partner.z).project(cam)
    const behind = proj.z > 1
    let nx = behind ? -proj.x : proj.x
    let ny = behind ? -proj.y : proj.y
    const onScreen = !behind && Math.abs(nx) <= 0.88 && Math.abs(ny) <= 0.88
    out.dist = Math.round(d)
    out.visible = !model.mergedView && (!onScreen || d > 22)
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
    model.tick(dt, input)
    trailA.push(model.chuan)
    trailB.push(model.xiao)
  }

  function restart() {
    model.restart()
    trailA.reset()
    trailB.reset()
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
    scenery.updateShared(model)
    visuals(height)

    if (model.mergedView) {
      if (postBlue.target.width !== width || postBlue.target.height !== height) postBlue.resize(width, height)
      aimFinishCamera(viewBlue, aspect)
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

    const halfW = Math.floor(width / 2),
      rightW = width - halfW
    const halfAspect = halfW / Math.max(1, height)
    if (postBlue.target.width !== halfW || postBlue.target.height !== height) postBlue.resize(halfW, height)
    if (postOrange.target.width !== rightW || postOrange.target.height !== height) postOrange.resize(rightW, height)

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
    postBlue.target.dispose()
    postOrange.target.dispose()
    const materials = new Set<T.Material>()
    for (const s of [scene, postBlue.scene, postOrange.scene]) {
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
    get summary() {
      return model.summary
    },
    get beacons() {
      return beacons
    },
    hintFor: (side: 1 | -1) => model.hintFor(side),
    toggleSoloAssist: () => model.toggleSoloAssist(),
    jumpToAct: (i: number) => {
      model.jumpToAct(i)
      trailA.reset()
      trailB.reset()
    }
  }
}

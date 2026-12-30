import * as T from 'three'
import { clamp, damp, mix, smooth } from './course'
import { enamel } from './paint'
import { crestCamera, summitView } from './sunrise'
import { skier } from './skier'
import { shadowDisk, disposeViews, flightPitch, tipTime } from './fieldView'
import { pairFraming } from './framing'
import { landscape } from './valley'
import type { GhostTape } from './memories'
import { MeadowPlay, type DualInput, type MeadowAction } from './meadowPlay'
import { DownhillHints } from './downhillHints'
import { StarlightPostcard, savePicture } from './starlightPostcard'
import { movingProps } from './starlightSet'
import { owlPass } from './snowyOwls'
import { buildStarlightWorld, snowmanMesh } from './starlightScenery'
import { buildInteractiveVisuals, skiTrail } from './starlightEffects'
import {
  finishLine,
  groundY,
  skyHeight,
  trackCenter,
  trackSlopeX,
  starlightCliffs,
  iceCave
} from './starlightCourse'

type Rider = ReturnType<typeof skier>
type Pose = MeadowPlay['chuan']

// Ease the downhill view and the wind streaks out together on the way to the fire.
const downhillWeight = (s: number) => 1 - smooth(s, 1700, 2070)

export interface PartnerBeacon {
  visible: boolean
  x: number
  y: number
  angle: number
}

export function meadow(
  renderer: T.WebGLRenderer,
  sky: T.Texture,
  trees: T.Texture,
  action: MeadowAction,
  painting: T.Texture,
  tape?: GhostTape
) {
  const model = new MeadowPlay(action, tape)
  const { run } = model
  const photos = new StarlightPostcard()
  const hints = new DownhillHints()
  const scene = new T.Scene()
  const viewBlue = new T.PerspectiveCamera(58, 1, 0.31, 1000)
  const viewOrange = new T.PerspectiveCamera(58, 1, 0.31, 1000)
  const postBlue = summitView(painting),
    postOrange = summitView(painting)
  const world = landscape(sky)
  const mat = enamel()
  const scenery = buildStarlightWorld(scene, mat, trees)
  const fabric = enamel(true, undefined, scenery.fireLight)
  const a = skier(true, fabric),
    b = skier(false, fabric)
  scene.add(world.stage, a.root, b.root)

  const visuals = buildInteractiveVisuals(scene, mat, model, scenery.overheadLamps)
  const props = movingProps(scene, mat, model, snowmanMesh(mat))
  const portrait = new T.PerspectiveCamera(50, 1.6, 0.35, 1000)
  const paperPost = summitView(painting)
  paperPost.resize(576, 360)
  const trailA = skiTrail(scene, 0x3596e8)
  const trailB = skiTrail(scene, 0xf27d29)
  const shadowA = shadowDisk(scene, groundY)
  const shadowB = shadowDisk(scene, groundY)

  const look = new T.Vector3(),
    proj = new T.Vector3()
  const aim = new T.Quaternion(),
    grip = new T.Vector3(),
    point = new T.Vector3()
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
    // During takeoff sample the slope we just left, not the cliff wall.
    const s = at.cliff && r.airTime < tipTime ? Math.min(at.s - r.airTime * r.speed, at.cliff.s - 1) : at.s
    const yFront = at.upper >= 0 ? skyHeight(at.upper, s + 1) : groundY(s + 1, at.x),
      yBack = at.upper >= 0 ? skyHeight(at.upper, s - 1) : groundY(s - 1, at.x)
    const pitch = Math.atan((yFront - yBack) / 2)
    const airPitch = at.cliff
      ? flightPitch(r, pitch, clamp(r.pitch * 0.48, -0.51, 0.38))
      : pitch * (1 - air) + r.pitch * air * 0.45
    person.root.visible = !at.wrapped
    if (at.wrapped) return
    person.root.position.set(at.x, at.y + 0.02, at.z)
    person.root.rotation.set(
      airPitch,
      -at.heading +
        (lowMotion
          ? 0
          : at.cliff
            ? r.spin
            : r.spin * (1 - smooth(r.airTime / r.airDuration || 0, 0.52, 0.91))) +
        air * 0.22 * side -
        0.67 * side * smooth(at.s, finishLine + 12, finishLine + 25),
      -r.lean * 0.16 * (1 - air),
      // At the hearth yaw around the slope normal. Rotating about the
      // upright axis would bury the inside ski tip in the illuminated snow.
      at.s > finishLine + 12 ? 'XYZ' : 'YXZ'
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
    const contactAge = run.time - model.director.cliffFiveAt
    const final = model.saluting
    if (contactAge < 1 && at.cliff && (final || !at.spinSide)) {
      // Work in the shoulder's local frame so a pitched ski and a
      // turning torso never swing the pole basket through the other face.
      const mate = blue ? model.xiao : model.chuan
      const side = final ? model.director.gloveSide * at.side : mate.x > at.x ? 1 : -1
      const pole = person.pole(side)
      const arm = pole.parent!
      const strength = smooth(contactAge, 0, 0.24) * (1 - smooth(contactAge, 0.57, 1))
      point.set((at.x + mate.x) / 2, (at.y + mate.y) / 2, (at.z + mate.z) / 2)
      if (final) {
        // Close the airborne pose around its moving centre. The recording,
        // landing and simulation retain both skiers' actual trajectories.
        person.root.position.lerp(proj.copy(point).setX(point.x - side * 0.95), strength)
        person.root.rotation.y = mix(person.root.rotation.y, -side * 0.14, strength)
      }
      point.y += 1.55
      point.z -= 0.12
      arm.parent!.worldToLocal(point).sub(arm.position).normalize()
      arm.quaternion.slerp(aim.setFromUnitVectors(grip.copy(pole.position).normalize(), point), strength)
      point
        .set(-0.38 * side, -0.91, 0.65)
        .normalize()
        .applyQuaternion(arm.getWorldQuaternion(aim).invert())
      pole.quaternion.slerp(aim.setFromUnitVectors(grip.set(0, -0.45, 1.14).normalize(), point), strength)
    }
  }

  let fit = pairFraming(),
    frameDt = 0
  function cliffWeight(f: Pose) {
    if (f.cliff) return smooth(f.s, f.cliff.s - 12, f.cliff.s)
    if (run.time - f.landedAt < 0.5) return 1 - smooth(run.time - f.landedAt, 0, 0.5)
    for (const c of starlightCliffs) if (c.s >= f.s) return smooth(f.s, c.s - 12, c.s)
    return 0
  }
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
      (1 - smooth(Math.abs(along), 8, 20)) * (1 - smooth(Math.abs(me.offset - partner.offset), 10, 22))
    const aheadX = trackCenter(me.s + 18) + me.offset * 0.55
    const ridge = starlightCliffs.find((c) => me.s <= c.s && me.s > c.s - 24)
    // A falling look-ahead point would tip the camera straight down
    // before take-off. Keep the gaze on the skyline until the lip.
    const aheadY = ridge
      ? mix(groundY(me.s + 18, aheadX), me.y - 2, smooth(me.s, ridge.s - 24, ridge.s - 18))
      : groundY(me.s + 18, aheadX)
    const skyway = smooth(r.lift, 3.5, 10)
    const spread = Math.abs(partner.offset - me.offset)
    const room = model.fullView ? Math.max(0, -along) + spread * 0.27 : spread * 0.48 + narrow * 3
    const rescue = me.state === 'rescue'
    // Start above the skis so the rider can read the fall line. Settle
    // back to shoulder height as the snow flattens into the fire plaza.
    const descent = downhillWeight(me.s)
    const speed = low ? 0 : smooth(r.speed, 22, 37) * descent
    const dist = 6.3 + narrow * 1.5 + 1.9 * skyway + duet * room + (rescue ? 6 : 0) + 0.45 * descent
    const leadX = trackSlopeX(me.s) * 2.2
    cam.aspect = aspect
    const middle = duet * (model.fullView ? 0.48 : 0.34 * smooth(aspect, 0.33, 0.85))
    const dx = (partner.x - me.x) * middle
    const anchor = me.cliff || me.upper >= 0 ? me.y : Math.max(me.ground, me.y - 2.45)
    const base = anchor + 3.18 + 3.05 * descent + 0.45 * speed + skyway * 2.6 + Math.max(0, dist - 8) * 0.14
    cam.position.set(me.x - leadX * 0.63 + dx, base, me.z + dist)
    const aimY = anchor + (aheadY - anchor) * (0.5 - 0.16 * descent) + 1.15 - 1.7 * descent
    look.set(me.x * 0.55 + aheadX * 0.45, aimY, me.z - 15)
    cam.position.y = Math.max(cam.position.y, groundY(-cam.position.z, cam.position.x) + 1.4)
    look.x += dx
    look.y += skyway * 2.2
    if (rescue) {
      cam.position.y = me.ground + 3.45
      look.set(me.x, me.y + 1.2, me.z - 3)
    }
    const high = me.pose.lift >= partner.pose.lift ? me : partner
    if (model.fullView && (high.upper >= 0 || high.slung || (high.pose.launchS > 0 && high.airborne))) {
      const raised = smooth(high.pose.lift, 4.5, 9.8) * (1 - smooth(Math.abs(along), 15, 26))
      const x = (me.x + partner.x) * 0.5,
        z = Math.max(me.z, partner.z)
      // Keep the flying bib against the snow. Follow its crossing of the
      // centreline continuously, including the transfer to the train bridge.
      const inward = clamp(high.offset, -10, 10) * (low ? 0.32 : 0.42)
      cam.position.lerp(proj.set(x - inward, Math.max(me.y, partner.y) + 11.5, z + 10.6), raised)
      look.lerp(proj.set(x, (me.y + partner.y) * 0.5 + 1.1, (me.z + partner.z) * 0.5 - 1.2), raised)
    }
    const shared = model.fullView ? 1 - smooth(Math.abs(along), 13, 22) : 0
    const weight = Math.max(cliffWeight(me), shared * cliffWeight(partner))
    if (weight > 0) {
      const f = me.cliff ? me : partner
      const phase = f.cliff ? smooth(f.pose.airTime, 0, f.pose.airDuration) : 0
      const arc = Math.sin(Math.PI * phase)
      const focusX = me.x + dx
      const focusY = mix(me.y, partner.y, 0.5 * shared)
      const front = mix(me.s, partner.s, 0.5 * shared)
      const back = 6.3 + 1.5 * narrow + 4.2 + Math.abs(along) * shared * 0.48
      const cross = (f.cliff?.kind === 'rail' ? 2.7 : f.cliff?.kind === 'cable' ? 1.9 : -1.2) * arc
      const eye = mix(me.y, Math.max(me.y, partner.y), shared) + 5.58 + descent * 1.25 + arc * 1.65
      cam.position.lerp(proj.set(focusX - leadX * 0.61 + cross, eye, -front + back), weight)
      look.lerp(proj.set(focusX + leadX * 0.5, focusY + 0.7 - 0.7 * descent - 4.5 * arc, -front - 7 + 5.8 * arc), weight)
    }
    if (aspect < 0.65 && !model.fullView) look.x = me.x + leadX * 0.68
    // The first shot keeps its direction along the run. The eye follows
    // large changes in elevation, then blends into the village camera.
    const vista = rescue ? 0 : 1 - smooth(me.s, 165, 224)
    if (vista) {
      const high = mix(me.y, Math.max(me.y, partner.y), shared)
      const { back, eyeX, eyeY, pitch, heading } = crestCamera(me.s, me.x + dx, high, aspect)
      cam.position.lerp(proj.set(eyeX, eyeY, me.z + back), vista)
      look.lerp(proj.set(eyeX + 20 * heading, eyeY - 20 * Math.tan(pitch), me.z + back - 20), vista)
    }
    cam.lookAt(look)
    // Let the knees take the landing. A short vertical compression still
    // conveys the impact without tilting the entire landscape.
    const landing = run.time - me.stompAt
    if (!low && landing < 0.26) {
      cam.position.y -= 0.23 * descent * smooth(landing, 0, 0.065) * (1 - smooth(landing, 0.065, 0.26))
    }
    // Ease back along the lens axis, including through the landing blend.
    if (aspect < 0.84 && model.director.owlS >= 0) {
      const pass = model.progressS - model.director.owlS
      const glide = smooth(pass, 0, 36) * (1 - smooth(pass, 65, owlPass))
      cam.translateZ(7.6 * (1 - smooth(aspect, 0.4, 0.84)) * glide)
    }
    if (!low) cam.rotateZ(-0.042 * r.lean * (1 - vista))
    const lens = 60 + 8 * narrow
    const burst = 1 - smooth(run.time - model.director.burstAt, 0.72, 1.8)
    const wide = low ? 2 : 3.4 * speed + 5 * weight + 5 * burst
    const target = lens + mix(wide, 8, vista)
    cam.fov = low || vista === 1 ? target : damp(cam.fov, target, 8, frameDt)
    if (model.fullView) {
      const weight = 1 - smooth(Math.abs(along), 14, 22)
      if (!me.wrapped && !partner.wrapped) fit(cam, a, b, frameDt, weight)
      else cam.translateZ(Math.max(0, ((spread + 3) / Math.max(0.3, aspect)) * 0.77 - dist) * weight)
    }
    const eye = cam.position
    const bank = groundY(-eye.z, eye.x)
    eye.y = Math.max(eye.y, bank + 1.35)
    if (-eye.z >= iceCave.start - 1 && -eye.z <= iceCave.end + 1)
      eye.y = Math.min(eye.y, bank + iceCave.clearance - 1.3)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  function wind(post: ReturnType<typeof summitView>, rider: Pose) {
    const air = cliffWeight(rider)
    const strength = lowMotion ? 0 : downhillWeight(rider.s)
    const pace = smooth(rider.pose.speed, 21, 37)
    post.u.speed.value =
      strength * Math.max(0.82 * pace, rider.boost > 0 ? 0.52 : 0, air * 0.48, rider.pose.stomp * 0.42)
    post.u.rush.value = strength * Math.max(0.65 * pace, air * 0.79, rider.pose.stomp * 0.44)
    post.u.gliding.value = 3
    post.u.flow.value.set(0.5, 0.52)
    post.u.travel.value = rider.s
    post.u.glow.value = smooth(rider.pose.lift, 0.3, 2.5) * 0.28
    post.u.powder.value = lowMotion ? 0 : rider.powder
  }

  // The pole origin sits at the centre of the mitten. After the shoulder
  // rotations, close the remaining gap equally without stretching an arm.
  function touchGloves() {
    const t = run.time - model.director.finaleAt
    const side = model.director.gloveSide
    const weight = smooth(t, 0, 0.24) * (1 - smooth(t, 0.57, 1))
    const delta = b.pole(-side).getWorldPosition(point).sub(a.pole(side).getWorldPosition(grip))
    delta.x -= side * 0.17
    a.root.position.addScaledVector(delta, weight * 0.5)
    b.root.position.addScaledVector(delta, -weight * 0.5)
  }

  function aimSalute(cam: T.PerspectiveCamera, aspect: number) {
    const centre = point.lerpVectors(a.root.position, b.root.position, 0.5)
    const phase = run.time - model.director.finaleAt
    const pull = lowMotion ? 0 : smooth(phase, 0.64, 1.18)
    const span = Math.abs(a.root.position.x - b.root.position.x)
    const distance = Math.max(5.4 + 4 * pull, (span + 2.7) / aspect + 0.75)
    cam.position.set(centre.x - 0.65, centre.y + 2.6 + 1.5 * pull, centre.z + distance)
    cam.lookAt(centre.x, centre.y + 1.42, centre.z)
    cam.aspect = aspect
    cam.fov = 52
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
    hints.tick(model)
    trailA.push(model.chuan)
    trailB.push(model.xiao)
  }

  function restart() {
    fit = pairFraming()
    photos.reset()
    hints.reset()
    model.restart()
    trailA.reset()
    trailB.reset()
  }

  function shoot(slot: number, width: number, height: number) {
    const { chuan: left, xiao: right } = model
    const mid = model.progressS
    const x = (left.x + right.x) / 2
    if (model.saluting) aimSalute(portrait, 1.6)
    else if (model.rescued) aimRescue(portrait, 1.6)
    else if (slot === 3) aimFinishCamera(portrait, 1.6)
    else {
      const dy = Math.abs(left.y - right.y)
      const gap = Math.abs(left.s - right.s)
      const w = Math.abs(left.x - right.x)
      // Compose both real riders at one instant, with room above the throw.
      const hand = slot === 0 && run.time - model.director.cliffFiveAt < 0.6
      const d = hand
        ? Math.max(4.8, w * 1.03 + 2, dy * 1.2 + 3.2, gap + 4.5)
        : Math.max(7.6, w * 0.9 + 4, dy * 1.45 + 6, gap * 0.87 + 8)
      const y = (left.y + right.y) / 2
      // A rear portrait hides the second bib when one follows the other's
      // exact track. Come around the pair on the side that opens up the gap.
      const side = Math.sign((right.x - left.x) * (right.s - left.s)) || (slot === 1 ? -1 : 1)
      const aligned = (1 - smooth(w, 0.85, 3.9)) * (1 - smooth(gap, 5.2, 13))
      // On the longer decks both skiers can follow the same line at two
      // heights. Shoot from inside the piste, clear of the lamps and trees.
      const upper = left.upper >= 0 ? left : right.upper >= 0 ? right : undefined
      const angle = hand
        ? -0.18
        : upper && dy > 4.5
          ? Math.atan2(-upper.offset, d)
          : side * (0.16 + 0.98 * aligned + 0.29 * smooth(gap, 15, 24))
      portrait.position.set(
        x + d * Math.sin(angle),
        Math.max(left.y, right.y) + 1.75 + 0.16 * d,
        -mid + d * Math.cos(angle)
      )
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
    if (model.saluting) touchGloves()
    shadowA(me)
    shadowB(pal)
    world.light.value = 0.14 + 0.08 * (model.litCount / Math.max(1, model.totalLamps))
    scenery.updateShared(model, low)
    props(low)
    visuals(height, low)
    const slot = photos.next(model)
    if (slot >= 0) shoot(slot, width, height)

    if (model.mergedView) {
      if (postBlue.target.width !== width || postBlue.target.height !== height) postBlue.resize(width, height)
      if (model.saluting) aimSalute(viewBlue, aspect)
      else if (model.rescued) aimRescue(viewBlue, aspect)
      else aimFinishCamera(viewBlue, aspect)
      world.sky.position.copy(viewBlue.position)
      scenery.grove.focus((me.x + pal.x) * 0.5, (me.z + pal.z) * 0.5)
      scenery.applyAtmosphere(viewBlue, model.progressS, t, low, postBlue)
      postBlue.u.rush.value = postBlue.u.speed.value = postBlue.u.glow.value = postBlue.u.powder.value = 0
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

    const full = model.fullView
    const halfW = full ? width : Math.floor(width / 2),
      rightW = width - halfW
    const halfAspect = halfW / Math.max(1, height)
    if (postBlue.target.width !== halfW || postBlue.target.height !== height) postBlue.resize(halfW, height)
    if (!full && (postOrange.target.width !== rightW || postOrange.target.height !== height))
      postOrange.resize(rightW, height)

    // The recipient takes the other bib. The trail always stays on its original line.
    const rider = model.player
    aimPlayerCamera(viewBlue, rider, rider === me, halfAspect, low)
    updateBeacon(beacons.blue, viewBlue, rider, model.companion)
    world.sky.position.copy(viewBlue.position)
    scenery.grove.focus(rider.x, rider.z)
    scenery.applyAtmosphere(viewBlue, rider.s, t, low, postBlue)
    wind(postBlue, rider)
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
    wind(postOrange, pal)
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
    painting.dispose()
    paperPost.target.dispose()
    postBlue.target.dispose()
    postOrange.target.dispose()
    disposeViews(scene, paperPost.scene, postBlue.scene, postOrange.scene)
  }

  return {
    kind: 'starlight' as const,
    run,
    tick,
    restart,
    resetControls: () => model.resetControls(),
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
      return hints.text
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
      savePicture(photos.paper, model.replay ? '一起滑雪·跨时空合拍' : '一起滑雪·双人明信片')
    },
    get beacons() {
      return beacons
    },
    toggleSoloAssist: () => model.toggleSoloAssist()
  }
}

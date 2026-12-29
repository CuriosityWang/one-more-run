import * as T from 'three'
import { timing } from './story'
import { gripFrames as g } from './grip'
import { handleCloseup } from './handle'
import { skyURL, spruceURL } from './images'
import { enamel, vignette } from './paint'
import { clearNightSnow, nightPass, pairFraming, pairWeight } from './framing'
import { relayScene } from './relayScene'
import { disposeViews } from './fieldView'
import type { GhostTape } from './memories'
import type { meadow } from './meadow'
import type { zenMode } from './zenMode'
import type { MeadowAction } from './meadowPlay'
import { snowFan } from './snowFan'
import { Run, type Skier } from './race'
import { developPrint, posePrint, type Exposure } from './postcard'
import {
  clamp,
  canopyHeight,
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
  sunsetJumps,
  surface
} from './course'
import { procession } from './procession'
import { skier, sled } from './skier'
import { courseBuilder, landscape } from './valley'

function tracks(stage: T.Object3D) {
  const rows = 119,
    stride = 5
  const g = new T.PlaneGeometry(1, 1, 1, rows - 1)
  const positions = g.getAttribute('position')
  const accent = new T.BufferAttribute(new Float32Array(positions.count * 2), 2)
  g.setAttribute('accent', accent)
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute vec2 accent;
      varying vec3 cut;
      void main(){
        cut=vec3(uv.x*2.-1.,accent);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 cut;
      void main(){
        float d=abs(cut.x), light=max(cut.y,cut.z);
        float rim=1.-smoothstep(.16,1.,d);
        vec3 tint=mix(vec3(.015,.63,1.),vec3(1.,.62,.16),cut.z);
        vec3 glint=mix(tint,vec3(1.,1.,.96),1.-smoothstep(.03,.44,d));
        vec3 groove=vec3(.033,.061,.136);
        gl_FragColor=vec4(mix(groove,glint,light),mix(.235,.94*rim,light));
      }`
    })
  )
  mesh.frustumCulled = false
  stage.add(mesh)
  let count = 0,
    last = -1000
  // Store the contact at each ski tail. A boost cannot retroactively light
  // up the whole track or leave a stripe across a jump.
  const past = new Float32Array(rows * stride)
  let owner: Skier
  return (run: Run, f: Skier, side: number, ice: number, push: number) => {
    if (owner !== f || f.airDuration) {
      owner = f
      count = 0
      last = -1000
      g.setDrawRange(0, 0)
      if (f.airDuration) return
    }
    const s = f.s - 0.84,
      x = f.x + side * 0.221 - 0.65 * clamp(f.lateral / Math.max(14, f.speed), -0.43, 0.43)
    if (s - last > 0.24) {
      past.copyWithin(stride, 0)
      past[0] = centre(s, run.index) + x
      past[1] = (f.elevated ? canopyHeight(s) : surface(s, x, run.index)) + 0.041
      past[2] = -s
      past[3] = ice
      past[4] = push
      count = Math.min(rows, count + 1)
      last = s
    }
    for (let j = 0; j < count; j++) {
      const k = j * stride
      const distance = s + past[k + 2]
      const fade = 1 - smooth(distance, 0.65, 6.8)
      const blue = past[k + 3] * fade
      const gold = past[k + 4] * fade
      const w = 0.043 * (1 - smooth(distance, 0, 32)) + 0.082 * Math.max(blue, gold)
      accent.setXY(2 * j, blue, gold)
      accent.setXY(2 * j + 1, blue, gold)
      positions.setXYZ(2 * j, past[k] - w, past[k + 1], past[k + 2])
      positions.setXYZ(2 * j + 1, past[k] + w, past[k + 1], past[k + 2])
    }
    positions.needsUpdate = accent.needsUpdate = true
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
      uniforms: { signal, mirror: { value: 0 } },
      vertexShader: `varying vec2 path;
      void main(){path=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 path;uniform float signal,mirror;
      void main(){
        float x=abs(path.x-.5)*2., life=path.y;
        float rim=1.-smoothstep(.50,.99,x);
        float line=1.-smoothstep(.025,.101,abs(x-.249));
        float gleam=pow(.5+.5*cos(life*65.+x*5.),7.);
        float streak=.79+.21*sin(241.*x+sin(life*36.)+.68*sin(life*89.));
        float alpha=(.247*rim+.51*line+.16*gleam*rim)*smoothstep(.0,.67,life)*(.78+.26*signal)*streak;
        vec3 c=mix(vec3(1.,.405,.067),vec3(1.,.78,.29),gleam*.39+.22*signal);
        gl_FragColor=vec4(mix(c,vec3(.055,.49,.99),mirror),alpha);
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
    else if (pal.s < start || (!r.last && !r.mirror)) start = 0
    ribbon.material.uniforms.mirror.value = +r.mirror
    ribbon.visible = ((r.last || r.mirror) && !pal.airDuration) || (!r.mirror && r.index === 2)
    if (!ribbon.visible) return
    signal.value = r.mirror ? 1 : r.draft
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

function effects(stage: T.Object3D, rnd: () => number) {
  const left = tracks(stage),
    right = tracks(stage)
  const n = 720
  const edge = new T.Vector3()
  const position = new T.BufferAttribute(new Float32Array(n * 3), 3)
  const size = new T.BufferAttribute(new Float32Array(n), 1)
  const fan = new T.BufferAttribute(new Float32Array(n), 1)
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', position)
  geom.setAttribute('radius', size)
  geom.setAttribute('fan', fan)
  const snow = new T.Points(
    geom,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        braking: { value: 0 },
        racing: { value: 0 },
        scale: { value: 1 },
        gliding: { value: 0 },
        splash: { value: 0 }
      },
      vertexShader: `
    attribute float radius,fan;varying float alpha,mist,icy;uniform float braking,racing,scale;
    void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      alpha=(1.-.36*braking)*smoothstep(0.,.04,radius)*mix(smoothstep(1.,3.,-p.z),smoothstep(.08,.43,-p.z),braking);
      mist=smoothstep(.12,.26,radius)*racing;
      icy=fan;
      gl_PointSize=scale*clamp(radius*(660.+470.*mist)/-p.z,.2,30.+braking*62.+mist*48.);
      gl_Position=projectionMatrix*p;
    }`,
      fragmentShader: `varying float alpha,mist,icy;uniform float braking,gliding,splash;
    void main(){
      vec2 uv=gl_PointCoord-.5;
      uv.y+=(uv.y*.57-uv.x*.24)*braking;
      float d=length(uv)*(1.+.19*sin(uv.x*17.)*cos(uv.y*15.));
      vec3 powder=mix(vec3(1.),vec3(.66,.82,.96),smoothstep(.03,.45,d));
      powder=mix(powder,vec3(.74,.85,.97)+vec3(.17)*uv.y,mist);
      vec3 crest=mix(vec3(1.,.995,.977),vec3(.46,.70,.89),smoothstep(.09,.45,d+uv.y*.25));
      vec3 spray=mix(powder,crest,max(icy,0.));
      vec3 tint=mix(vec3(1.,.87,.54),vec3(.35,.79,1.),smoothstep(.08,.43,d)*smoothstep(2.,3.,gliding));
      spray=mix(spray,tint,.68*smoothstep(1.,2.,gliding));
      spray+=vec3(.21,.16,.27)*sin(vec3(1.,3.,6.)+uv.y*9.)*max(icy,0.)*smoothstep(2.,3.,gliding);
      spray=mix(spray,splash>0.?vec3(.18,.91,1.27):vec3(1.27,.69,.19),abs(splash)*.89);
      spray+=vec3(.64,.77,.82)*(1.-smoothstep(.06,.32,d))*abs(splash);
      if(icy<0.)spray=mix(vec3(.51,.78,1.),vec3(1.),smoothstep(.12,.37,d));
      gl_FragColor=vec4(spray,alpha*(1.-(.82-.51*max(icy,0.))*mist)*(1.-smoothstep(.04,.49,d)));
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
    lastForest = -10,
    previousStomp = 0,
    oldRun: Run
  const leftTail = new T.Vector3(),
    rightTail = new T.Vector3()
  return function update(run: Run, f: Skier, dt: number, pixels: number, body: T.Group, skis: T.Mesh) {
    if (oldRun !== run) {
      oldRun = run
      lastForest = -10
      bucket = previousStomp = 0
      particles.forEach((p) => (p.age = 1))
    }
    const flight = f.elevated ? 0 : f.lift
    const player = f === run.blue
    const play = run.prank.shot
    const contact = player && !run.chase && !run.retry ? 1 - play : 0
    const tier = player ? run.flow.tier : 0
    const ice = contact * Math.max(tier === 3 ? 0.92 : 0, smooth(run.ice, 0.18, 0.88))
    // The outside edge catches the light first. Two bright scratches mark
    // the actual release or powered landing, even with motion effects off.
    const load = contact * smooth(run.carveLoad, 0.62, 1)
    const push =
      contact *
      Math.max(
        tier >= 2 ? 0.52 : 0,
        run.slingshot,
        smooth(run.carveBoost, 0.3, 0.83),
        smooth(f.stompPulse, 0.9, 1.45)
      )
    left(run, f, -1, ice, f.lean > 0 ? Math.max(load, push) : push)
    right(run, f, 1, ice, f.lean < 0 ? Math.max(load, push) : push)
    const spray = player ? run.impact + run.powder * 0.63 + run.splash * (1 - play) + run.blocked * 0.57 : 0
    const carving = contact * Math.abs(f.lean) * (0.33 + 0.75 * run.carveLoad)
    const gentle = run.index === 2 || (run.last && f.launchS === memoryJumps[0].s)
    const stomp = smooth(f.stompPulse, 1.22, 1.53) * (gentle ? 0.36 : 1)
    const touchdown = f.stomp > previousStomp
    previousStomp = f.stomp
    if (touchdown) bucket += gentle ? 32 : 64
    if (stomp > 0.01 || carving > 0.1) {
      skis.localToWorld(leftTail.set(-0.27, 0.065, 0.63))
      skis.localToWorld(rightTail.set(0.27, 0.065, 0.63))
    }
    const sideSpeed = (centre(f.s + 1, run.index) - centre(f.s - 1, run.index)) * f.speed * 0.5 + f.lateral
    const fall = grade(f.s, run.index) * f.speed
    const braking = player && (run.shot === 'skis' || run.shot === 'wedge')
    snow.material.uniforms.braking.value = Number(braking)
    snow.material.uniforms.racing.value = Number(!run.chase)
    snow.material.uniforms.gliding.value = tier
    snow.material.uniforms.splash.value = (player ? 1 : -1) * run.waterGlow
    snow.material.uniforms.scale.value = run.chase ? 1 : clamp(pixels / 720, 0.5, 1.7)
    const crash = player && run.shot === 'fork' && run.forkTime < 0.39
    const burst =
      (braking ? 1.34 + run.brace * 3.8 : 0) + f.landing + spray + (crash ? (run.torn ? 1.5 : 1.04) : 0)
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
        (1 - 0.8 * play) *
        (tier ? 1.25 : 1) *
        Math.min(1, f.speed * 0.09) *
        (138 +
          730 * run.waterGlow +
          burst * 630 +
          1050 * stomp +
          570 * carving +
          258 * Math.abs(f.lean) +
          60 * f.tuck +
          run.tension * 226 +
          (run.torn && run.releaseTime < 0.46 ? 495 : 0))
    while (bucket >= 1) {
      bucket--
      const side = rnd() > 0.5 ? 1 : -1
      const particle = current++ % n
      fan.setX(particle, 0)
      const p = particles[particle]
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
        p.dx = side * (0.38 + rnd() * (0.81 + run.brace * 3))
        p.dy = 0.12 + rnd() * (0.92 + run.brace * 2.8)
        p.dz = -f.speed * (0.43 + 0.36 * rnd())
        p.r = 0.034 + rnd() ** 3 * 0.241
      } else if (run.waterGlow > 0) {
        const spray = run.waterGlow * rnd()
        const rush = 0.35 + rnd() * 0.28
        p.dx = sideSpeed * rush + side * (1.7 + 6.2 * spray)
        p.dy = fall * rush + 1 + 5.7 * spray
        p.dz = -f.speed * rush
        p.r = 0.054 + (0.05 + 0.22 * rnd() ** 2) * spray
      } else if (stomp > 0.01 || carving > 0.1) {
        // Snow inherits some downhill velocity. The inside of the turn stays
        // readable while a sheet rolls off the outer edge of the loaded ski.
        const outer = stomp > 0.01 ? side : -Math.sign(f.lean)
        const tail = outer < 0 ? leftTail : rightTail
        const kick = Math.max(stomp, carving)
        // Give the loaded outside ski a cool crest, distinct from the lower,
        // lighter spray on both sides after touchdown.
        const curl = carving * (1 - stomp)
        fan.setX(particle, curl)
        const spread = rnd()
        const v = 0.34 + 0.32 * rnd()
        p.dx = sideSpeed * v + outer * (2.6 + (4.5 + 8 * spread) * kick)
        p.dy = fall * v + 1.3 + (1.3 + 3.3 * spread) * kick
        p.dz = -f.speed * v
        p.r = rnd() < 0.64 - 0.18 * curl ? 0.026 + rnd() * 0.047 : 0.16 + (0.19 * kick + 0.22 * curl) * rnd()
        p.x = tail.x + outer * rnd() * 0.09
        p.y = tail.y + rnd() * 0.07
        p.z = tail.z
      } else if (burst > 0.01) {
        p.dx += side * burst * (1.12 + rnd() * 2.64)
        p.dy += burst * (1.93 + rnd() * 1.83)
        p.r += 0.134 * rnd() * burst
      }
    }
    // The prank has one emitter, attached to the swinging outside edge.
    // Vary reach and height along a low crescent; never retarget the fan
    // to follow a skier who went around it.
    const { prank } = run
    if (
      !run.mirror &&
      ((run.index >= 2 && !prank.manual) || prank.result === 'far') &&
      prank.fan > 0 &&
      player === (prank.result === 'counter')
    ) {
      const side = prank.fanSide
      skis.localToWorld(edge.set(side * 0.297, 0.059, 0.37))
      const other = player ? run.orange : run.blue
      const short = prank.result === 'far'
      const reach = short ? 0.82 : prank.reach
      const trail = short ? 0.7 : prank.result === 'dodge' ? 1.24 : f.s - other.s + (player ? 1.7 : 0)
      const count = Math.round(dt * prank.fan * (short ? 650 : 1760))
      for (let i = 0; i < count; i++) {
        fan.setX(current % n, 1)
        const p = particles[current++ % n]
        const distance = Math.sqrt(rnd())
        const life = 0.13 + rnd() * 0.064
        const s = f.s + f.speed * life - trail * distance - 0.77 * rnd()
        const peak = Math.sin(distance * 2.24) * (0.35 + rnd() * 1.05) * (short ? 0.36 : 1)
        p.x = edge.x
        p.y = edge.y
        p.z = edge.z
        // Carry the skier's transverse momentum, especially on the counter.
        p.dx =
          f.lateral * (player ? 0.91 : 0.43) +
          (centre(s, run.index) + f.x - edge.x + side * distance * reach) / life
        p.dy = (height(s, run.index) + peak - edge.y) / life + 12 * life
        p.dz = (-s - edge.z) / life
        p.r = rnd() < 0.55 ? 0.26 + 0.56 * rnd() : 0.064 + 0.115 * rnd()
        p.age = 0
      }
    }
    // Use the same fixed pool for dislodged snow and needles. A pass can
    // happen on a substep between rendered frames, so consume the timestamp.
    if (player && (lastForest !== run.forestAt || f.elevated)) {
      const grove = lastForest !== run.forestAt
      lastForest = run.forestAt
      const count = grove ? 160 : Math.round(dt * 150)
      for (let j = 0; j < count; j++) {
        const idx = current++ % n
        const p = particles[idx]
        const s = (grove ? run.forestS : f.s) + 2 + rnd() * 11
        const side = grove ? run.forestSide : -1
        fan.setX(idx, -0.01)
        p.x = centre(s, run.index) + side * (grove ? 3.8 + rnd() * 1.7 : 8.1)
        p.y = (grove ? height(s, 2) : canopyHeight(s)) + 0.9 + rnd() * 3.6
        p.z = -s
        p.dx = -side * (0.7 + rnd() * 5.9)
        p.dy = -rnd() * 5
        p.dz = rnd() * 3
        p.r = 0.042 + rnd() ** 3 * 0.31
        p.age = 0
      }
    }
    for (let j = 0; j < n; j++) {
      const p = particles[j]
      if (p.age < 1) {
        p.x += p.dx * dt
        p.z += p.dz * dt
        p.y += p.dy * dt
        // Powder loses its sideways impulse before crossing a second lane.
        const plume = fan.getX(j)
        p.dy -= dt * (11.7 + 12.3 * plume)
        p.age += dt * (2.26 + 1.56 * plume)
        position.setXYZ(j, p.x, p.y, p.z)
      }
      size.setX(j, p.age >= 1 ? 0 : p.r * (1 - p.age))
    }
    position.needsUpdate = size.needsUpdate = fan.needsUpdate = true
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
  // Detach the resource listeners from this GL generation before Three
  // creates its new binding caches. Keep scene objects and CPU geometry.
  canvas.addEventListener('webglcontextlost', () => {
    post.target.dispose()
    disposeViews(scene, post.scene)
  })
  const convoy = procession(renderer)
  const handle = handleCloseup(renderer)
  function project() {
    renderer.setRenderTarget(null)
    renderer.render(post.scene, post.camera)
  }
  function memorial(time: number) {
    post.u.sunset.value = post.u.night.value = post.u.memory.value = 0
    post.u.era.value = -1
    post.u.glow.value = post.u.powder.value = post.u.gliding.value = post.u.steam.value = 0
    post.u.cold.value = post.u.fog.value = post.u.speed.value = post.u.rush.value = 0
    renderer.setRenderTarget(post.target)
    convoy(time, camera.aspect, low)
    project()
  }
  let player = skier(true, fabric),
    pal = skier(false, fabric)
  let swapped = false
  const { base: sledge, fly } = sled(paint)
  const companion = new T.Group()
  companion.add(pal.root, sledge)
  scene.add(player.root, companion)
  const otherFx = effects(scene, random(201))
  const playerFx = effects(scene, random(411))
  const cast = snowFan(scene, player, pal)
  const drawRelay = relayScene(scene, player.root, companion)
  const snow = flakes(scene),
    wake = wakeRibbon(scene)
  let track: ReturnType<typeof course>
  let printRun: Run | undefined
  let fit = pairFraming()
  const target = new T.Vector3(),
    bridgeView = new T.Vector3(),
    across = new T.Vector3(1, 0, 0)
  let wing = 0,
    canopyShot = 0,
    gliding = 0,
    pressure = 0,
    iceGlide = 0,
    glanceShot = 0,
    overhead = 0,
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
    printRun = undefined
    if (run.mirror !== swapped) {
      swapped = run.mirror
      const previous = player
      player = pal
      pal = previous
      scene.add(player.root)
      companion.add(pal.root)
      pal.root.position.set(0, 0, 0)
      pal.root.rotation.set(0, 0, 0)
    }
    if (track) {
      scene.remove(track.stage)
      track.dispose()
    }
    wing = gliding = canopyShot = pressure = iceGlide = glanceShot = overhead = peek = 0
    fit = pairFraming()
    track = course(run)
    scene.add(track.stage)
    pal.root.visible = !run.chase
    sledge.visible = run.chase
  }
  function reunion(preview: Run, age: number) {
    draw(preview, 0, false, age)
  }
  function draw(run: Run, dt: number, back: boolean, reunionAge?: number) {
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
    // When the pair are far apart, let the camera move through the frozen
    // scene in place of the illustrated two-shot. Hold the snow as well.
    const memoryHold =
      run.cutin && !run.closeup ? Math.sin((Math.PI * run.cutTime) / run.cutin.duration) ** 2 : 0
    if (run.cutin) dt = 0
    const t = reunionAge === undefined ? run.time + run.braking : reunionAge - 0.8
    const narrow = clamp((1.38 - camera.aspect) * 1.15, 0, 1)
    const steer = (f: Skier, root: T.Group) => {
      const s = f.s
      const nearLip = cliffs[i].find((lip) => lip.s >= s && lip.s < s + 0.62)
      const span = nearLip ? nearLip.s - s : 0.62
      const pitch = f.airDuration
        ? f.pitch
        : f.elevated
          ? Math.atan((canopyHeight(s + 0.4) - canopyHeight(s - 0.4)) / 0.8)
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
    if (run.mirror) {
      const separation = companion.position.x - player.root.position.x
      const room = (1 - smooth(Math.abs(run.gap), 0.48, 2.6)) * (1 - smooth(Math.abs(separation), 0.05, 1.12))
      companion.position.x += room * (blue.x > 3 ? -1.26 : 1.26)
    }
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
    const stumble = i === 2 ? run.stumble * (low ? 0.6 : 1) : 0
    const side = run.pairSide
    const divided = i === 1 ? island(blue.s) : 0
    const jumpSide = i === 1 && blue.launchS > 172 && !divided ? -1 : 1
    player.root.rotation.y += launch * (side ? -0.39 * side : -0.38 * jumpSide) + (low ? 0 : blue.spin)
    companion.rotation.y += palLaunch * (side ? 0.61 * side : 0.29)
    if (!low && run.remember && run.copiedLip && run.copiedLip === orange.launchS && orange.airDuration)
      companion.rotation.y += Math.PI * 2 * smooth(orange.airTime, 0.035, orange.airDuration - 0.14)
    if (!low && run.last && run.memories.signature === 'jump' && orange.launchS === memoryJumps[2].s)
      companion.rotation.y +=
        Math.PI * 2 * smooth(orange.airTime, 0.08, orange.airDuration - 0.25) * Number(!!orange.airDuration)
    // Choose a consistent camera side at the lip. Never move either skier
    // off their racing line to achieve a two-shot.
    const acrossGap = companion.position.x - player.root.position.x
    if (!crossing) wing = 0
    else if (!wing) wing = side || (acrossGap >= 0 ? 1 : -1)
    if (run.retry) companion.rotation.y = 0.99 * smooth(run.braking, 0, 0.5)
    if (run.chase) {
      fly(t, 0.8 + 0.2 * smooth(orange.speed, 8, 20), smooth(run.releaseTime, 0, 0.44), narrow)
      companion.position.y += 0.017 * Math.sin(t * 29) + 0.014 * Math.cos(t * 17)
      companion.rotation.z = 0.025 * Math.sin(t * 12) + 0.015 * Math.sin(t * 29)
      if (plow) player.root.rotation.y = -blue.lean * 0.48
      else player.root.rotation.y -= grip * 0.17
    }
    const { prank } = run
    const direction = Math.sign(blue.x - orange.x)
    const startLook = run.retries ? 0 : 0.69 * (1 - smooth(t, 0.11, 1.35))
    const passing = i < 2 ? run.splash * (1 - prank.shot) : 0
    const passingLook = (startLook + 0.86 * passing + 0.53 * run.blocked) * (1 - divided)
    const sharedLook = Math.max(run.rejoin, run.lanterns, run.last ? run.glance : 0)
    const glance = direction * Math.max(back ? 0.97 : passingLook, sharedLook, run.waitLook * 1.28)
    const orangeLook = mix(
      -direction * Math.max(run.wave, sharedLook, passingLook),
      run.glanceSide * 1.31,
      run.glance
    )
    const blueEffort = Math.max(passing, run.last ? 1 - smooth(t, 0.25, 0.82) : 0)
    player.pose(
      run,
      t,
      run.chase ? -grip * 0.26 : side ? -0.74 * side : glance,
      launch,
      blueEffort,
      0,
      plow,
      run.chase ? companion : undefined
    )
    if (!run.chase)
      pal.pose(
        run,
        t + 0.62,
        run.retry
          ? 0.78
          : side
            ? 0.72 * side
            : mix(orangeLook * (1 - divided), -prank.side * 1.24, prank.look),
        palLaunch,
        Math.max(run.charge, passing),
        stumble
      )
    otherFx(run, orange, dt, canvas.height, companion, pal.skis)
    playerFx(run, blue, dt, canvas.height, player.root, player.skis)
    drawRelay(run, dt, low)
    wake(run)
    snow(run)
    track.update()

    const s = blue.s,
      y = height(s, i),
      near = run.last ? run.closeness : 0
    const lamps = run.last ? smooth(s, 22, 98) * (1 - smooth(s, 147, 235)) : 0
    const cold = run.chase ? 1 : run.last ? 0.91 * (1 - smooth(s, 6, 156)) : 0
    const incoming = !low && !run.retries && run.racing ? 1 - smooth(t, 0, 2.25) : 0
    const reunionShot = run.last ? 1 - smooth(t, 0.04, 1.46) : 0
    const distant = smooth(run.gap, 12, 21)
    // At walking pace Chuan can be a whole bend away. Cut to a live gate
    // camera for the winner instead of panning through empty track.
    const showWinner =
      run.last && run.gap > 21 && orange.s >= run.stage.length - 35 && orange.s < run.stage.length + 5
    const lastBend = run.last ? (showWinner ? 1 : smooth(s, 645, 684)) : 0
    const portrait =
      run.racing && !low && !run.retries
        ? (1 - smooth(camera.aspect, 0.5, 0.85)) * (1 - smooth(t, 0.6, 2.25))
        : 0
    const rearView = back && i === 2 && run.playing && !run.retry
    if (rearView && peek < 0.01) peekSide = blue.x > 0 ? -1 : 1
    peek = damp(peek, +rearView, 8.7, dt)
    const zoom = clamp(blue.speed / 21, 0, 1) * blue.tuck
    // Leave some lens travel for the fast line, even at full tuck on a steep pitch.
    const onIce = !low && !run.retry && !blue.airDuration ? run.ice : 0
    iceGlide = damp(iceGlide, onIce, onIce > iceGlide ? 10 : 5, dt)
    const force =
      (1 - 0.64 * run.lanterns) *
      (1 - lantern * 0.61) *
      Math.min(1, 0.82 * zoom + 0.62 * run.dive + 0.62 * run.draft + 0.3 * iceGlide + 0.55 * run.carveLoad)
    pressure = damp(pressure, low || run.chase || run.retry ? 0 : force, 6.7, dt)
    const touch = 1.6 - blue.stompPulse
    const slam = low ? 0 : (1 - lantern) * smooth(touch, 0.065, 0.24) * (1 - smooth(touch, 0.24, 1.1))
    const impact = low ? 0 : (1 - lantern) * smooth(touch, 0, 0.07) * (1 - smooth(touch, 0.07, 0.31))
    const miss = low ? 0 : smooth(run.nearMiss, 0.43, 0.85)
    const spring = low ? 0 : smooth(run.carveBoost, 0.12, 0.8) * (1 - smooth(run.carveBoost, 0.8, 0.9))
    const close = smooth(Math.abs(run.gap), 4, 16)
    // Finish a passing pan before takeoff and let the camera settle on landing.
    let groundPan = 1
    for (const lip of cliffs[i]) {
      const d = s - lip.s
      groundPan -= smooth(d, -17, -1) * (1 - smooth(d, lip.span + 8, lip.span + 36))
    }
    const atCreek = cliffs[i].find((c) => c.kind === 'creek')
    const creekView = atCreek ? smooth(s - atCreek.s, -30, -2) * (1 - smooth(s - atCreek.s, 47, 79)) : 0
    // A clean exit can put Chuan several metres ahead during a single jump.
    // Keep enough room behind the trailing skis to see the landing.
    const lead = -run.gap
    const nearby = pairWeight(run.gap)
    const pass = i < 2 ? smooth(lead, 0, 2.5) * (1 - divided) : 0
    const rearRoom = mix(
      pass * nearby * Math.max(0, lead - 0.75),
      Math.max(0, Math.min(lead, 9) - 0.53),
      run.last ? 1 : creekView
    )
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
      iceGlide * 0.32 +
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
      eye + narrow * 0.48 + pass * (1 - smooth(lead, 18, 22)) * 1.35,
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
        camera.position.x -= sweep * 1.83 * (1 - prank.look)
        target.x += sweep * 2.97 * (1 - prank.look)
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
        // Rise out of the low side view before the landing boost swaps their order.
        const rise = i === 2 ? smooth(s - lanternS, 14, 32) : 0
        camera.position.lerp(
          new T.Vector3(
            mid + (3.52 + 0.7 * recover - narrow) * (1 - rise),
            groundY + height(s - d, i) - y + 1.86 + 1.4 * rise,
            -s + d
          ),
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
    }
    // Move to a rear quarter when Xiaoman rises and turns a shoulder.
    if ((run.racing || run.last) && !low) {
      const seen =
        (1 - smooth(Math.abs(blue.x - orange.x), 3.3, 7.2)) * (1 - smooth(Math.abs(run.gap), 3, 7.5))
      const acting = Math.max(run.glance, run.waitLook, run.rejoin, prank.look)
      glanceShot = damp(glanceShot, acting * seen, 4.3, dt)
      const amount = groundPan * glanceShot * (1 - launch) * (1 - divided) * (1 - peek) * (1 - lantern)
      if (amount > 0.001) {
        const xMid = (player.root.position.x + companion.position.x) / 2
        const focus = s + run.gap * 0.5
        const d = 4.7 + narrow * 3.7
        camera.position.lerp(
          new T.Vector3(xMid + 2.7, height(focus - d, i) + 1.78 + run.waitLook, -focus + d),
          amount
        )
        target.lerp(new T.Vector3(xMid, height(focus, i) + 1.28, -focus), amount)
      }
    }
    if (i === 2 && !run.retry) {
      nightPass(camera, target, run, narrow, peek, low)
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
      const jolt = run.impact + blue.landing * 0.28
      camera.position.y += 0.083 * jolt * Math.sin(42 * t)
      camera.position.x += 0.05 * jolt * Math.cos(38 * t) + run.nearSide * miss * 0.046 * Math.sin(t * 69)
      camera.position.y -= impact * 0.23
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
          ((20 * pressure + 3.6 * iceGlide + 4.4 * spring + 2.7 * miss) * (1 - launch * 0.37) +
            11 * slam +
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
    // Keep the line established at the pine: orange on the left, black on
    // the right. The same view continues through the first push of the poles.
    if (reunionShot) {
      const x = (player.root.position.x + companion.position.x) * 0.5
      const rise = low ? 0 : 1 - smooth(t, -0.77, 0.12)
      const depth = 3.62 + 3.64 * narrow + 0.67 * rise + Math.max(0, -run.gap * 0.72)
      const focus = (blue.s + orange.s) / 2
      camera.position.lerp(
        new T.Vector3(x + 1.02, height(focus - depth, i) + 1.64 + 0.43 * rise, -focus + depth),
        reunionShot
      )
      target.lerp(new T.Vector3(x - 0.17, height(focus, i) + 1.02, -focus), reunionShot)
      camera.fov = mix(camera.fov, 44 + 15 * narrow, reunionShot)
    }
    // Hold the line and both sets of ski tips through the finish. Rise on
    // the final straight to separate racers even when they share a lane.
    if (lastBend) {
      const finish = smooth(orange.s, run.stage.length - 45, run.stage.length - 15)
      const weight = showWinner ? 1 : (1 - distant) * 0.5
      const focus = s + run.gap * weight
      const x = centre(focus, i) + mix(blue.x, orange.x, weight)
      const spread = Math.abs(run.gap) * (1 - distant)
      const depth = 4.6 + 2.14 * narrow + 0.53 * spread
      const truck = (low ? 1.35 : 3.2) * (1 - 0.27 * narrow)
      const lift = (low ? 3.64 : 3.09 + 1.4 * finish) + 0.06 * spread
      camera.position.lerp(
        new T.Vector3(x - truck, height(focus - depth, i) + lift, -focus + depth),
        lastBend
      )
      target.lerp(new T.Vector3(x, height(focus, i) + 0.93, -focus), lastBend)
      camera.fov = mix(camera.fov, 48 + 16 * narrow, lastBend)
    }
    if (!low && !run.retry) {
      camera.fov = mix(camera.fov, 52 + 16 * narrow, glanceShot * (1 - divided))
      if (memoryHold) {
        const orbit = (wing || 1) * memoryHold * (1.9 - 0.91 * narrow)
        camera.position.x += orbit
        camera.position.y += (launch ? -0.69 : 0.52) * memoryHold
        target.lerp(new T.Vector3(player.root.position.x, groundY + 0.81, -s), memoryHold * 0.83)
      }
    }
    // Keep both faces, the moving blade and the receiver in a single shot.
    // An oblique view opens a gap between skiers on the same line.
    const play =
      prank.shot *
      (1 - smooth(Math.abs(run.gap), 4.4, 8)) *
      (1 - smooth(Math.abs(acrossGap), 4.5, 7.5)) *
      (1 - launch)
    if (play > 0) {
      const focus = s + run.gap * 0.5
      const middle = (player.root.position.x + companion.position.x) * 0.5
      const view = i === 0 ? 0.3 - 0.69 * smooth(prank.since, 0.02, 1.07) : 0.51
      const depth = (i === 0 ? 3.82 : 4.12) + narrow * 1.85
      const offset = prank.side * view * depth * (low ? 0.42 : 1)
      const eyeX = middle + offset
      const base = (player.root.position.y + companion.position.y) * 0.5
      const elevation = Math.max(
        base + (i === 0 ? 2.38 : 2.9) + narrow * 0.76,
        height(focus - depth, i) + 1.42 + narrow * 0.42
      )
      camera.position.lerp(new T.Vector3(eyeX, elevation, -focus + depth), play)
      target.lerp(new T.Vector3(middle, base + (i === 0 ? 0.82 : 1.02), -focus), play)
      const pushIn = smooth(prank.since, -0.26, 0.08) * (1 - smooth(prank.since, 0.9, 1.42))
      camera.fov = mix(camera.fov, (low ? 55 : 46 - 5 * pushIn) + narrow * 16, play)
    }
    // On the jump after the prank one skier may take the lip while the
    // other passes beside it. Follow both from above the raised snow walls.
    if (i === 1 && !run.retry) {
      const lip = sunsetJumps[1]
      const distance = s - lip.s
      const lift = smooth(distance, -13, -2) * (1 - smooth(distance, 11, 24)) * (1 - close)
      if (lift > 0) {
        const midS = (blue.s + orange.s) / 2
        const midX = (player.root.position.x + companion.position.x) / 2
        const back = midS - 6.95 - narrow * 2
        const eyeY = Math.max(camera.position.y, height(back, i) + lip.height + 2.47)
        camera.position.lerp(new T.Vector3(midX, eyeY, -back), lift)
        target.lerp(
          new T.Vector3(midX, (player.root.position.y + companion.position.y) * 0.5 + 1, -midS),
          lift
        )
      }
    }
    gliding = damp(gliding, run.retry ? 0 : run.flow.tier, 3, dt)
    if (!low) camera.fov += 1.5 * gliding
    if (i === 0 && s >= 282 && s < 420) {
      // Look into the open side of the bridge. Fitting the two bounding
      // boxes from directly behind would bury the eye under the deck.
      const upper =
        blue.elevated ||
        (s < 320 && blue.x < -3.4 && blue.lift > 2.8) ||
        (run.canopyAt > 0 && s < 382 && blue.lift > 3)
      canopyShot = damp(canopyShot, +!!upper, upper ? 14 : 6, dt)
      const high = canopyShot * (1 - smooth(s, 387, 414))
      const dx = (low ? 3.7 : 6.4) * smooth(blue.lift, 2, 9)
      const rear = s - 6.7 - narrow * 2.9
      const top = canopyHeight(clamp(rear, 294, 382))
      const eye = Math.max(player.root.position.y + 3.4, top + 2.6)
      camera.position.lerp(bridgeView.set(centre(rear, 0) - 4.1 + dx, eye, -rear), high)
      const drop = clamp(player.root.position.y - companion.position.y, 0, 14)
      target.lerp(
        bridgeView.set(
          player.root.position.x + 0.34 * dx,
          player.root.position.y + 0.78 - drop * 0.36,
          -s - 1.9
        ),
        high
      )
      const below = (1 - high) * smooth(s, 290, 311) * (1 - smooth(s, 386, 407))
      const floor = centre(-camera.position.z, i) - 2.25
      if (camera.position.x < floor) camera.position.x = mix(camera.position.x, floor, below)
    }
    if ((run.racing || run.last) && !run.retry && !showWinner && camera.aspect < 1) {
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
    if (run.last) {
      // A drafting skier can hide the other completely. Lift around their
      // midpoint as their tracks align; leave the airborne silhouette low.
      const depth = Math.abs(run.gap)
      const inLine =
        (1 - smooth(Math.abs(blue.x - orange.x), 0.6, 2.9)) *
        smooth(depth, 0.8, 1.9) *
        (1 - smooth(depth, 5, 9))
      overhead = damp(overhead, inLine, 5, dt)
      // Their lines cross just before the lamp crest. Anticipate that
      // crossing early, while both pairs of skis are still on the slope.
      const crest = lantern * (1 - smooth(s - lanternS, -5, 7))
      const pitch =
        Math.max((low ? 0.17 : 0.27) * overhead, (low ? 0.21 : 0.38) * crest) *
        (1 - launch) *
        (1 - reunionShot) *
        (1 - lastBend)
      if (pitch) {
        const distance = target
          .lerpVectors(player.root.position, companion.position, 0.5)
          .distanceTo(camera.position)
        camera.translateZ(-distance)
        camera.rotateX(-pitch)
        camera.translateZ(distance)
      }
    }
    if (!low) {
      if (run.chase && run.shot === 'approach') camera.rotateZ(-0.047 * blue.lean)
      if (!run.chase && !run.retry)
        camera.rotateZ(
          (1 - 0.85 * play) *
            (-blue.lean * (0.048 + pressure * 0.082) * (1 - launch) + run.nearSide * miss * 0.013) *
            (1 - lastBend)
        )
      if (run.shot === 'skis') camera.rotateZ(-0.068)
    }
    const shared = run.last
      ? 1
      : run.racing && !run.retry
        ? nearby * (1 - divided) * (1 - canopyShot * 0.36)
        : 0
    // Once the camera starts moving past Xiaoman, fitting him would pull it back down.
    const solo = (distant === 1 && !showWinner) || (run.racing && run.gap < 0 && nearby < 1)
    fit(camera, showWinner ? pal : player, solo ? player : pal, dt, shared)
    if (i === 2 && !run.retry) clearNightSnow(camera)
    // A replay can be many board lengths behind. The pair fit then pulls
    // the camera back across the lip while the lead skier is already over it.
    if (run.mirror && crossing) {
      const eye = camera.position
      const d = -eye.z - crossing.s
      const crest = surface(crossing.s, 0, i) + 1.85 - 0.22 * d - crossing.drop * smooth(d, 0, crossing.span)
      if (eye.y < crest) {
        eye.y = crest
        camera.lookAt(target)
      }
    }
    camera.updateProjectionMatrix()
    cast(run, camera, canvas.height)
    world.sky.position.copy(camera.position)
    world.light.value = cold
    post.u.sunset.value =
      i === 1 ? 1 : run.last ? 0.8 * smooth(p, 0.23, 0.43) * (1 - smooth(p, 0.59, 0.76)) : 0
    post.u.night.value = i === 2 ? 0.81 : 0.78 * lamps
    post.u.glow.value = Math.max(
      0.6 * run.lanterns,
      memoryHold,
      low ? 0 : Math.max(0.5 * creekView, (railway ? 1 : 0.45) * run.flightHold)
    )
    post.u.gliding.value = gliding
    const mistTime = run.time - run.mistAt
    post.u.steam.value = (low ? -1 : 1) * smooth(mistTime, 0, 0.09) * (1 - smooth(mistTime, 0.12, 0.45))
    if (gliding > 1) post.u.glow.value += 0.39 * (gliding - 1) * launch
    post.u.era.value = run.racing ? i : -1
    post.u.cold.value = cold
    post.u.memory.value = run.last ? (0.19 + 0.63 * near) * (0.48 + smooth(p, 0.47, 0.82) * 0.63) : 0
    post.u.powder.value = !low && prank.result === 'hit' ? prank.side * prank.flinch : 0
    post.u.fog.value = run.chase
      ? 0.116 + 0.24 * run.impact
      : run.last
        ? (0.04 + 0.34 * (1 - near)) * (1 - 0.63 * smooth(p, 0.66, 0.89)) + 0.21 * (1 - smooth(t, -0.8, 0.6))
        : 0
    post.u.speed.value =
      low || run.retry
        ? 0
        : (zoom * (run.last ? 0.69 : 0.5) + 0.54 * run.draft + 0.54 * iceGlide) * (1 - 0.83 * grip) +
          run.tension * 0.19 +
          0.28 * run.kick
    post.u.rush.value =
      low || run.retry || run.chase
        ? 0
        : Math.min(1, pressure * 0.37 + gliding * 0.12 + slam * 0.84 + miss * 0.57 + spring * 0.56) *
          (1 - 0.93 * launch)
    post.u.travel.value = s
    post.u.flow.value.set(0.5 - blue.lean * 0.08, 0.535 - run.dive * 0.05)
    if (!run.chase) post.u.speed.value *= 1 - 0.86 * launch
    post.u.speed.value *= 1 - play * 0.96
    post.u.rush.value *= 1 - play * 0.9
    if (run.chase && run.shot !== 'approach') {
      post.u.speed.value = 0
      post.u.fog.value = 0
      post.u.cold.value = 0.6
    }
    renderer.setRenderTarget(post.target)
    renderer.render(scene, camera)
    project()
  }
  function clearing(create: typeof meadow | typeof zenMode, action: MeadowAction, tape?: GhostTape) {
    return create(renderer, sky, evergreen, action, tape)
  }
  function photograph(shot: Exposure) {
    const tape = (shot.blue ?? shot.orange)!
    if (printRun?.index !== tape.stage) {
      const staged = new Run(tape.stage, 0, undefined, { ...tape, move: undefined })
      begin(staged)
      printRun = staged
    }
    const visible = scene.children.filter((o) => o.visible)
    const lens = posePrint(shot, printRun, pal, player, companion)
    // Race effects are transient. Suppress old trails, even if a different
    // year was open when the album was displayed.
    for (const o of visible)
      if (o !== world.stage && o !== track.stage && o !== companion && o !== player.root) o.visible = false
    world.sky.position.copy(lens.position)
    world.light.value = 0
    track.update()
    cast(printRun, lens, 720)
    const jpeg = developPrint(renderer, scene, lens, post, tape.stage)
    for (const o of scene.children) o.visible = visible.includes(o)
    return jpeg
  }
  return { resize, begin, draw, memorial, reunion, clearing, photograph }
}

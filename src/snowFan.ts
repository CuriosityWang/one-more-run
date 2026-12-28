import * as T from 'three'
import { centre, clamp, mix, random, smooth, surface } from './course.ts'
import type { SnowDuel } from './snowDuel'
import type { Run } from './race.ts'
import type { skier } from './skier.ts'

type Rider = ReturnType<typeof skier>

// A curling sheet of powder with a fringe of individual ice grains. Each
// sample has its own departure time and a short, gravity-curved flight.
function makeCloud(stage: T.Scene, count = 1250) {
  const rand = random(33635)
  const seeds = Array.from({ length: count }, (_, i) => ({
    release: rand(),
    depth: rand() - 0.5,
    angle: rand(),
    drift: rand() - 0.5,
    speed: rand(),
    radius: i % 3 === 0 ? 0.235 + 0.29 * rand() : 0.018 + 0.062 * rand() ** 2
  }))
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(seeds.length * 3), 3)
  const sizes = new T.BufferAttribute(new Float32Array(seeds.length * 2), 2)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('shape', sizes)
  const cloud = new T.Points(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { pixels: { value: 0 }, water: { value: 0 }, crystal: { value: 0 } },
      vertexShader: `
      attribute vec2 shape;
      uniform float pixels;
      varying float alpha, ice;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        alpha=shape.y*smoothstep(.5,1.4,-eye.z);
        ice=1.-step(.14,shape.x);
        gl_PointSize=clamp(shape.x*pixels/max(.2,-eye.z),1.,125.);
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      varying float alpha, ice;
      uniform float water, crystal;
      void main(){
        vec2 p=gl_PointCoord-.5;
        p.y *= 1. - .32*water;
        p.x *= 1. + .22*water;
        float r=length(p)*(1.+.13*sin(p.y*15.)*sin(p.x*17.));
        float a=1.-smoothstep(mix(.04,.23,ice),.50,r);
        vec3 snow=mix(vec3(.18,.47,.79),vec3(.995,.998,1.),clamp(.72+ice-.94*r-1.24*p.y,0.,1.));
        vec3 splash=mix(vec3(.12,.61,.92),vec3(.84,1.,1.),smoothstep(-.24,.24,p.y)+.25*ice);
        snow = mix(snow, splash, water);
        snow += crystal*ice*vec3(.33,.47,.54)*(1.-smoothstep(.04,.22,abs(p.x*p.y)*5.));
        gl_FragColor=vec4(snow,a*alpha*mix(.41-.19*water,.963,ice));
      }`
    })
  )
  cloud.name = 'snow-fan'
  cloud.frustumCulled = false
  stage.add(cloud)
  return { cloud, geometry, seeds, sizes, positions }
}

export function snowFan(stage: T.Scene, blue: Rider, orange: Rider) {
  const { cloud, geometry, seeds, sizes, positions } = makeCloud(stage)
  const origin = new T.Vector3(),
    shoulder = new T.Vector3(),
    feet = new T.Vector3()
  let missRun: Run | undefined,
    missAt: number,
    lane = 0,
    departure = 0,
    velocity = 0,
    emptyWidth = 0
  return (run: Run, camera: T.PerspectiveCamera, frameHeight: number) => {
    const { prank: p } = run
    const elapsed = p.since
    if (run.echoFan) {
      cloud.visible = elapsed >= 0 && elapsed < 0.66
      if (!cloud.visible) return
      const spray = run.echoFan
      let count = 0
      for (const seed of seeds) {
        const age = elapsed - 0.12 * seed.release
        if (age < 0 || age > 0.53) continue
        const u = clamp(age / (0.28 + seed.speed * 0.118), 0, 1)
        const s = spray.s + spray.speed * elapsed - 0.48 + u * seed.depth * 4.65
        const lane = spray.x + spray.side * (0.22 + (0.52 + 3.4 * seed.angle) * u)
        const h = 0.09 + u * (0.13 + seed.speed * 1.68) - 6 * Math.max(0, age - 0.35)
        positions.setXYZ(count, centre(s, run.index) + lane, surface(s, lane, run.index) + h, -s)
        sizes.setXY(count++, seed.radius * (0.48 + u), smooth(age, 0, 0.048) * (1 - smooth(age, 0.28, 0.53)))
      }
      geometry.setDrawRange(0, count)
      cloud.material.uniforms.pixels.value = frameHeight / (2 * Math.tan((camera.fov * Math.PI) / 360))
      cloud.material.uniforms.water.value = +(run.index === 2 && spray.s > 510 && spray.s < 558)
      cloud.material.uniforms.crystal.value = 0
      positions.needsUpdate = sizes.needsUpdate = true
      return
    }
    const missed = p.result === 'dodge'
    cloud.visible =
      (run.index < 2 || p.manual) &&
      !!p.result &&
      p.result !== 'far' &&
      elapsed >= 0 &&
      elapsed < (missed ? 0.6 : 1.04)
    if (!cloud.visible) return
    const water = p.surface === 'water'
    const powder = p.surface === 'powder'
    const crystal = p.surface === 'ice'
    cloud.material.uniforms.water.value = +water
    cloud.material.uniforms.crystal.value = +crystal
    const fromBlue = run.mirror ? p.result !== 'counter' : p.result === 'counter'
    const from = fromBlue ? blue : orange
    const to = fromBlue ? orange : blue
    const side = p.fanSide
    from.skis.localToWorld(origin.set(side * 0.275, 0.067, run.index === 0 ? 0.7 : 0.34))
    if (!missed) {
      to.head.getWorldPosition(shoulder)
      shoulder.y = Math.max(
        shoulder.y - 0.12,
        to.root.getWorldPosition(feet).y + (run.index === 0 ? 0.82 : 1.18)
      )
      shoulder.x -= side * 0.14
      shoulder.z += 0.18
    } else if (missRun !== run || missAt !== p.sprayedAt) {
      // Remember the empty lane at the instant of the cut, even if the
      // player steers back before the last ice grains have settled.
      missRun = run
      missAt = p.sprayedAt
      velocity = run.orange.speed
      departure = -origin.z - velocity * elapsed
      lane = origin.x - centre(-origin.z, run.index)
      emptyWidth = clamp(side * (run.blue.x - run.orange.x) - 1.36, 1.44, 2.15)
    }
    const wide = (run.winter === 11 ? 0.93 : 1) * (powder ? 1.37 : water ? 1.24 : 1)
    const drag = 3.25 * smooth(elapsed, 0.14, 0.4)
    let count = 0
    for (const seed of seeds) {
      const age = elapsed - seed.release * (missed ? 0.12 : 0.48)
      const flight = missed ? 0.265 + seed.speed * 0.095 : 0.31 + seed.speed * 0.116
      if (age < 0 || age > flight + (missed ? 0 : 0.12)) continue
      const u = Math.min(1, age / flight)
      const f = 4 * u * (1 - u)
      const dust = seed.radius < 0.14
      let x: number, y: number, z: number
      if (missed) {
        const s = departure + velocity * (elapsed - 0.075 * age) - 1.65 * u * u - drag
        const xLane = lane + side * emptyWidth * (0.78 + 0.22 * seed.angle) * (1 - (1 - u) ** 2.6)
        x = centre(s, run.index) + xLane
        z = -s + seed.depth * 0.63 * u
        y = surface(s, xLane, run.index) + 0.045 + f * (0.18 + seed.speed * 0.49)
      } else {
        // The blade feeds a continuous fan. Its upper rim reaches the
        // shielding arm, while the lower part strikes the coat and falls.
        const high = seed.angle ** 0.64
        const t = (1 - (1 - u) ** 1.29) * (0.77 + 0.23 * high)
        x = mix(origin.x, shoulder.x, t) + u * seed.drift * (dust ? 1.32 : 0.69)
        z = mix(origin.z, shoulder.z, t) + u * seed.depth * (dust ? 1.34 : 0.75) + u * u * 0.12
        y =
          mix(origin.y, shoulder.y, t) +
          wide * (f * (high - 0.4) * 0.94 + u * (high - 0.71) * (dust ? 1.65 : 1.36))
        if (age > flight) {
          const drift = age - flight
          z += drift * 8
          y -= drift * 1.7
        }
      }
      const fade = 1 - smooth(age, flight * 0.79, flight + (missed ? 0 : 0.12))
      const alpha =
        fade *
        smooth(seed.release, 0, 0.08) *
        (1 - smooth(seed.release, 0.82, 1)) *
        (1 - 0.5 * smooth(elapsed, 0.44, 0.69))
      positions.setXYZ(count, x, y, z)
      const grain = powder ? 1.42 : dust && (water || crystal) ? 1.58 : crystal ? 0.8 : 1
      sizes.setXY(count, seed.radius * grain * (0.63 + 0.6 * u), alpha)
      count++
    }
    geometry.setDrawRange(0, count)
    cloud.material.uniforms.pixels.value = frameHeight / (2 * Math.tan((camera.fov * Math.PI) / 360))
    positions.needsUpdate = sizes.needsUpdate = true
  }
}

// A snowfield volley travels in world space. It keeps going when the
// other skier jumps or moves. The two clouds can actually cross.
export function fieldFans(scene: T.Scene, duel: SnowDuel) {
  const { cloud, geometry, seeds, sizes, positions } = makeCloud(scene, 1440)
  return (time: number, pixels: number) => {
    let count = 0
    for (const q of duel.throws) {
      const elapsed = time - q.at
      if (!q.started || elapsed > 0.87) continue
      const clash = q.outcome === 'clash'
      for (let i = 0; i < 720; i++) {
        const g = seeds[i]
        const age = elapsed - 0.22 * g.release
        if (age < 0 || age > 0.6) continue
        const u = Math.min(1, age / (0.3 + 0.11 * g.speed))
        const high = g.angle ** 0.66
        const reach = q.obstructed ? 0.33 : clash ? 0.5 : 0.75 + 0.32 * high
        const k = u * reach
        const drift = (1 - k) * elapsed
        const spread = u * (g.radius < 0.14 ? 1.2 : 0.77)
        const x = mix(q.origin.x, q.goal.x, k) + q.vx * drift + g.drift * spread
        const z = mix(q.origin.z, q.goal.z, k) + q.vz * drift + g.depth * spread
        const y =
          mix(q.y, q.endY, k) +
          4 * u * (1 - u) * (0.15 + high * 0.57) +
          u * (high - 0.67) * 1.36 -
          6 * Math.max(0, age - 0.38)
        const alpha = smooth(age, 0, 0.04) * (1 - smooth(age, 0.26, 0.54))
        positions.setXYZ(count, x, y, z)
        sizes.setXY(count++, g.radius * (0.64 + 0.78 * u), alpha)
      }
    }
    cloud.visible = count > 0
    if (!count) return
    geometry.setDrawRange(0, count)
    cloud.material.uniforms.pixels.value = pixels
    sizes.needsUpdate = positions.needsUpdate = true
  }
}

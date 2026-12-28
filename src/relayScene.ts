import * as T from 'three'
import { cliffs, damp, smooth } from './course'
import type { Run } from './race'

const lip = cliffs[1][1].s

// Lay down a slipstream in the leader's colour, with strokes running towards
// their skis. At the gorge the two distinct tracks lift off the snow together.
function stream(scene: T.Scene, root: T.Object3D, blue: boolean) {
  const rows = 64
  const geometry = new T.PlaneGeometry(1, 1, 1, rows - 1)
  const points = geometry.getAttribute('position')
  const distance = new T.BufferAttribute(new Float32Array(rows * 2), 1)
  geometry.setAttribute('along', distance)
  const u = {
    tint: { value: blue ? new T.Vector3(0.015, 0.52, 1) : new T.Vector3(1, 0.27, 0.035) },
    wind: { value: 0 },
    charge: { value: 0 },
    flight: { value: 0 },
    clock: { value: 0 }
  }
  const material = new T.ShaderMaterial({
    uniforms: u,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `
      attribute float along;
      varying vec3 v;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        v=vec3(uv.x*2.-1.,along,-p.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 v;
      uniform vec3 tint;
      uniform float wind,charge,flight,clock;
      void main(){
        float x=abs(v.x), d=v.y;
        float fade=smoothstep(.45,1.4,d)*(1.-smoothstep(3.6,13.+7.*flight,d))*smoothstep(1.5,5.,v.z);
        float stroke=.17*sin(d*.92+clock*7.)+.07*sin(d*1.53+clock*5.);
        float edge=abs(x-(.36+.13*stroke+.25*flight));
        float thread=(1.-smoothstep(.01,.095,edge));
        float broad=1.-smoothstep(.04,.35,edge);
        float crest=1.-smoothstep(.055,.12,abs(fract(d*.43+clock*1.8-.26*x)-.5));
        float marks=crest*(1.-smoothstep(.35,.74,x))*(1.-flight);
        float weight=wind*(.36*(1.-x)+.31*broad+.43*thread+.62*marks)
                    +charge*(.79*broad+.32*thread);
        vec3 light=mix(tint,vec3(1.,1.,.90),clamp(.84*thread+.67*marks+.08*charge,0.,1.));
        gl_FragColor=vec4(light,fade*min(.94,weight));
      }`
  })
  material.forceSinglePass = true
  const band = new T.Mesh(geometry, material)
  band.name = blue ? 'relay-blue' : 'relay-orange'
  band.frustumCulled = false
  band.visible = false
  scene.add(band)

  // Sample the displayed path, so perspective corrections and rolls at the
  // edge of the jump never detach the brushstroke from its source.
  const path = new Float32Array(rows * 3)
  let count = 0,
    previous: Run | undefined
  return (run: Run, dt: number, low: boolean) => {
    const { relay, gap } = run
    const rider = blue ? run.blue : run.orange
    const s = rider.s
    if (run.index !== 1 || run.mirror || run.retries || s < 470 || s > lip + 124) {
      band.visible = false
      return
    }
    if (previous !== run) {
      count = 0
      previous = run
      u.wind.value = 0
    }
    const at = root.position
    if (!count || path[2] - at.z > 0.34) {
      path.copyWithin(3, 0, (rows - 1) * 3)
      at.toArray(path, 0)
      count = Math.min(count + 1, rows)
    }
    const train = relay.flight ? smooth(s, lip - 18, lip + 4) * (1 - smooth(s, lip + 34, lip + 58)) : 0
    const pulse = relay.pulse(run.time, blue)
    const guide = blue ? !relay.orange && gap < 0 : !relay.blue && gap > 0
    const wind = guide
      ? smooth(Math.abs(gap), 0.4, 2) *
        (1 - smooth(Math.abs(gap), 9, 15)) *
        smooth(s, 487, 510) *
        (1 - smooth(s, lip - 37, lip - 17))
      : 0
    const charge = Math.max(pulse, 0.65 * relay.pulse(run.time, !blue), train)
    u.wind.value = damp(u.wind.value, wind, 15, dt)
    u.charge.value = charge
    u.flight.value = train
    u.clock.value = low ? 0 : run.time
    band.visible = count > 1 && u.wind.value + charge > 0.01
    if (!band.visible) return

    const flare = train * (run.blue.pop ? 1.46 : 1)
    for (let j = 0; j < count; j++) {
      const k = j * 3
      const d = path[k + 2] - at.z
      const w = 0.51 + smooth(d, 0, 4.4) * (0.87 * u.wind.value + 0.42 * charge + 0.42 * flare)
      const rise = smooth(d, 1, 14) * flare
      const y = path[k + 1] + 0.072 + rise * 0.24
      const a = rise * (low ? 0 : 0.36 * Math.sin(d * 0.41 + run.time * 2.6)) * (blue ? 1 : -1)
      for (let k2 = 0; k2 < 2; k2++) {
        const side = k2 * 2 - 1
        points.setXYZ(2 * j + k2, path[k] + side * w, y + side * a, path[k + 2])
        distance.setX(2 * j + k2, d)
      }
    }
    geometry.setDrawRange(0, 6 * (count - 1))
    points.needsUpdate = distance.needsUpdate = true
  }
}

export function relayScene(scene: T.Scene, blue: T.Object3D, orange: T.Object3D) {
  const chuan = stream(scene, blue, true),
    xiaoman = stream(scene, orange, false)
  return (run: Run, dt: number, low: boolean) => {
    chuan(run, dt, low)
    xiaoman(run, dt, low)
  }
}

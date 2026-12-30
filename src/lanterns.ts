import * as T from 'three'
import { random, smooth } from './course.ts'
import { noise, Paint, tau } from './paint.ts'
import { baseHeight, finishLine, groundY, trackCenter } from './starlightCourse.ts'
import type { MeadowPlay } from './meadowPlay.ts'

// Profiles use the bottom hoop as y=0. The handle of a pendant sits on
// the wire. The open mouth of a sky lantern keeps the burner in view.
const hook = 1.6
function shell(hanging: boolean) {
  const p = new Paint()
  const rings = hanging
    ? [
        [0.24, 0],
        [0.34, 0.05],
        [0.45, 0.17],
        [0.52, 0.36],
        [0.53, 0.56],
        [0.49, 0.76],
        [0.4, 0.91],
        [0.28, 1],
        [0.22, 1.03]
      ]
    : [
        [0.285, 0],
        [0.296, 0.06],
        [0.383, 0.43],
        [0.438, 0.81],
        [0.42, 0.97],
        [0.347, 1.06],
        [0.22, 1.12],
        [0.001, 1.145]
      ]
  const g = new T.LatheGeometry(
    rings.map(([r, y]) => new T.Vector2(r, y)),
    16
  )
  const pos = g.getAttribute('position')
  if (!hanging) {
    for (let i = 0; i < pos.count; i++) {
      // Thin paper bulges between the folded seams.
      const a = Math.atan2(pos.getZ(i), pos.getX(i))
      const k = 1 - 0.03 * Math.cos(8 * a) + 0.022 * Math.cos(4 * a)
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i), pos.getZ(i) * k)
    }
    g.computeVertexNormals()
  }
  p.add(g, 0xffffff)
  const bronze = 0x61261b
  if (hanging) {
    p.pole([0, 1, 0], [0, 1.12, 0], 0.289, bronze, 0.155, 12)
    p.pole([0, 1.11, 0], [0, hook, 0], 0.028, bronze, 0.02, 6)
    p.pole([0, -0.077, 0], [0, 0.02, 0], 0.171, bronze, 0.279, 12)
    p.pole([0, -0.29, 0], [0, -0.082, 0], 0.072, 0xc43918, 0.035)
  } else {
    p.add(new T.TorusGeometry(0.287, 0.018, 5, 16).rotateX(Math.PI / 2), bronze)
    p.pole([-0.289, 0.014, 0], [0.289, 0.014, 0], 0.013, bronze, 0.013, 5)
    p.pole([0, 0.014, -0.289], [0, 0.014, 0.289], 0.013, bronze, 0.013, 5)
    p.oval([0, 0.04, 0], [0.108, 0.063, 0.108], 0xffcd28, undefined, 8)
    p.pole([0, 0.06, 0], [0.03, 0.329, 0], 0.078, 0xffdc44, 0.006)
  }
  return p.geometry()
}

// The shell and halo share one instance transform and one clock. No light
// sources or meshes are added as the festival fills up.
export function paperLights(scene: T.Scene, hanging: boolean, capacity: number) {
  const time = { value: 0 }
  const pivot = hanging ? hook : 0
  const lampVertex = `
    uniform float time;
    attribute vec2 wick;
    varying float phase,heat,fade;
    vec4 place(vec3 point){
      phase=wick.x;
      float pulse=sin(phase+time*3.82)*.047+sin(phase*2.4+time*5.6)*.027;
      heat=.94+.05*sin(phase*4.7)+pulse;
      float tilt=${hanging ? '.057' : '.128'}*sin(time*1.18+phase)+.036*sin(.45*time+phase*.43);
      float s=sin(tilt), c=cos(tilt);
      point.y-=${pivot.toFixed(2)};
      point.xy=mat2(c,s,-s,c)*point.xy;
      vec4 p=modelViewMatrix*instanceMatrix*vec4(point,1.);
      fade=wick.y*(1.-smoothstep(118.,239.,-p.z));
      return p;
    }`
  const shade = new T.ShaderMaterial({
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    vertexColors: true,
    uniforms: { time },
    vertexShader: `
      ${lampVertex}
      varying vec3 v, n, local, pigment;
      void main(){
        vec4 eye=place(position);
        local=position;
        pigment=color;
        n=normalMatrix*normal;
        v=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      ${noise}
      varying vec3 v,n,local,pigment;
      varying float phase,heat,fade;
      void main(){
        if(fade<=0.)discard;
        vec3 c=pigment;
        if(pigment.b>.9){
          float face=abs(dot(normalize(v),normalize(n)));
          float a=atan(local.z,local.x)+phase;
          float y=local.y;
          float paper=brush(local.xy*22.+local.z*8.);
          float ribs=${hanging ? 'y*10.' : 'a*1.2732'}+.016*paper;
          float seam=1.-smoothstep(.008,.061+fwidth(ribs)*.48,abs(fract(ribs+.5)-.5));
          seam*=1.-smoothstep(.12,.49,fwidth(ribs));
          float edge=smoothstep(.015,1.,face);
          float h=y-${hanging ? '.45' : '.27'};
          float flame=exp(-h*h*${hanging ? '5.1' : '3.1'})*(.22+.78*edge);
          vec3 rim=mix(vec3(.91,.22,.044),vec3(1.,.57,.096),.5+.5*sin(phase));
          c=mix(rim,vec3(1.06,.68,.12),flame);
          c=mix(c,vec3(1.18,.93,.326),smoothstep(.40,1.,flame*heat));
          c*=.9+.14*edge+.081*(paper-.5)-.14*seam+.037*cos(a*6.);
          c*=.69+.31*smoothstep(.005,.08,y);
          c*=vec3(1.,heat,heat);
        }else if(pigment.g>.6)c=vec3(1.,.98,.38)*heat;
        else c+=vec3(.25,.098,.024)*heat;
        gl_FragColor=vec4(c,fade);
      }`
  })
  const glow = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time },
    vertexShader: `
      ${lampVertex}
      varying vec2 p;
      void main(){
        vec4 eye=place(vec3(0.,.4,0.));
        p=position.xy*2.;
        eye.xy+=position.xy*instanceMatrix[0].x*5.5;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying float phase,heat,fade;
      void main(){
        float d=length(p);
        float bloom=exp(-4.6*d)+.15*exp(-3.7*d*d);
        gl_FragColor=vec4(1.,.47+.09*sin(phase),.09,min(.78,bloom)*fade*heat*(1.-smoothstep(.68,1.,d)));
      }`
  })
  const lights = new T.InstancedMesh(shell(hanging), shade, capacity)
  const halos = new T.InstancedMesh(new T.PlaneGeometry(1, 1), glow, capacity)
  halos.instanceMatrix = lights.instanceMatrix
  const wick = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2)
  lights.geometry.setAttribute('wick', wick)
  halos.geometry.setAttribute('wick', wick)
  lights.frustumCulled = halos.frustumCulled = false
  lights.renderOrder = -4
  halos.renderOrder = -3
  scene.add(lights, halos)
  const matrix = new T.Matrix4()
  return {
    time,
    set(i: number, x: number, y: number, z: number, scale: number, phase: number, opacity = 1) {
      matrix.makeScale(scale, scale, scale).setPosition(x, y, z)
      lights.setMatrixAt(i, matrix)
      wick.setXY(i, phase, opacity)
    },
    show(count: number) {
      lights.count = halos.count = count
      lights.visible = halos.visible = count > 0
      if (count) {
        lights.instanceMatrix.needsUpdate = wick.needsUpdate = true
      }
    }
  }
}

export function festivalLanterns(scene: T.Scene) {
  const rng = random(1922)
  const sky = paperLights(scene, false, 56 + 60)
  const valley = Array.from({ length: 56 }, (_, j) => {
    const s = 1944 + rng() * 146
    const offset = (j % 2 ? 1 : -1) * ((s < 1995 ? 18 : 12) + rng() * 27)
    return {
      x: trackCenter(s) + offset,
      y: baseHeight(s) + (Math.abs(offset) > 21 ? 21 : 7) + rng() * 19,
      z: -s,
      scale: 0.96 + rng() * 1.15,
      phase: rng() * tau
    }
  })
  // Stagger the releases behind the fire. A stride of 19 distributes
  // even a quiet run across all five rows without reusing a launch site.
  const release = Array.from({ length: 60 }, (_, j) => {
    const slot = (j * 19 + 2) % 60
    const s = finishLine + 35 + Math.floor(slot / 12) * 4 + 2 * rng()
    const off = ((slot % 12) - 5.5) * 3.35 + 0.95 * (rng() - 0.5)
    const x = trackCenter(s) + off - 1
    const inner = 1 - smooth(Math.abs(off), 5, 13)
    const main = j < 14
    return {
      x,
      y: groundY(s, x) + 0.52,
      z: -s,
      scale: j < 2 ? 1.46 : (main ? 0.82 : 0.52) + rng() * 0.43,
      phase: rng() * tau,
      delay: j < 2 ? -1.01 + j * 0.27 : -2.61 + (main ? 2.35 : 3.35) * rng() - inner * 1.34,
      speed: 2.53 + 1.05 * rng() + 0.42 * inner
    }
  })
  return (m: MeadowPlay, low: boolean) => {
    const s = m.progressS
    const t = low ? 0 : m.run.time
    sky.time.value = t
    let n = 0
    if (s > 1748 && s < 2118) {
      for (const l of valley) {
        const a = t * 0.29 + l.phase
        sky.set(
          n++,
          l.x + 1.24 * Math.sin(a),
          l.y + 1.7 * Math.sin(0.8 * a),
          l.z,
          l.scale,
          l.phase,
          smooth(s, 1748, 1830)
        )
      }
    }
    if (s > finishLine - 120) {
      const since = m.finished ? m.run.time - m.finishedAt : Math.min(0, (s - finishLine) / 25)
      for (let j = 0; j < m.director.lanterns; j++) {
        const l = release[j]
        const age = since - l.delay
        if (age < 0) continue
        const lift = l.speed * (age - 0.79 * (1 - Math.exp(-age / 0.79)))
        const x = l.x + 0.24 * age + 0.38 * Math.sin(l.phase + 0.74 * t)
        sky.set(n++, x, l.y + lift, l.z - age * 0.59, l.scale, l.phase, smooth(age, 0, 0.71))
      }
    }
    sky.show(n)
  }
}

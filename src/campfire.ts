import * as T from 'three'
import { random, smooth } from './course'
import { enamel, noise, Paint, tau, type XYZ } from './paint'
import { finishLine, groundY, trackCenter } from './starlightCourse'

const s = finishLine + 31
const x = trackCenter(s)
export const hearth = { x, y: groundY(s, x), z: -s }

// Lay each stone and log end on the actual slope. The cut ends and the
// ember bed remain visible between the flames at postcard resolution.
function firePit() {
  const rng = random(351106)
  const p = new Paint()
  const ground = (u: number, v: number) => groundY(s - v, x + u) - hearth.y
  for (let j = 0; j < 17; j++) {
    const angle = (tau * j) / 17
    const r = 1.97 + 0.14 * rng()
    const u = Math.sin(angle) * r,
      v = Math.cos(angle) * r
    const h = 0.22 + rng() * 0.17
    const rock = new T.DodecahedronGeometry(1, 0)
      .scale(0.44 + rng() * 0.13, h, 0.36 + rng() * 0.17)
      .rotateY(angle + rng() * 0.35)
      .translate(u, ground(u, v) + h * 0.35, v)
    p.add(rock, [0x5f5356, 0x454452, 0x655853, 0x484152][j % 4])
  }
  for (let j = 0; j < 92; j++) {
    const a = rng() * tau,
      r = Math.sqrt(rng()) * 1.52
    const u = Math.cos(a) * r,
      v = Math.sin(a) * r,
      h = ground(u, v)
    const size = 0.1 + 0.19 * rng()
    p.oval([u, h + 0.075, v], [size, 0.09, size * 0.82], j % 3 === 0 ? 0xff650f : 0x321819, undefined, 6)
  }
  // Crossed, partly burnt logs. Keep the bark dark and expose thin
  // incandescent seams where the wood cracks along its grain.
  for (let j = 0; j < 7; j++) {
    const a = j * 2.38 + 0.35
    const u = Math.cos(a),
      v = Math.sin(a)
    const h = 0.19 + j * 0.043,
      r = 0.18 + rng() * 0.079
    const end: XYZ = [u * 1.71, ground(u * 1.71, v * 1.71) + h, v * 1.71]
    const tip: XYZ = [-u * 0.72, 0.47 + j * 0.092, -v * 0.72]
    p.pole(end, tip, r, 0x291915, r * 0.81, 10)
    p.pole(end, [end[0] + u * 0.032, end[1], end[2] + v * 0.032], r * 0.78, 0x8c4930, r * 0.75, 10)
    for (const side of [-1, 1]) {
      const dx = side * v * r * 0.79,
        dz = -side * u * r * 0.79
      p.pole(
        [end[0] + dx, end[1] + r * 0.6, end[2] + dz],
        [u * 0.36 + dx, tip[1] + r * 0.41, v * 0.36 + dz],
        0.042,
        0x231917,
        0.021,
        6
      )
    }
    const coal: XYZ = [u * 0.92, end[1] + r + 0.1, v * 0.92]
    p.pole([u * 1.35, end[1] + r * 0.92, v * 1.35], coal, 0.019, 0xff3e0a, 0.043, 5)
    p.pole(coal, [-u * 0.14, tip[1] + r * 0.67, -v * 0.14], 0.043, 0xff8b21, 0.018, 5)
  }
  return p
}

// The off-screen target is opaque. Store the uncovered fraction in
// alpha so the night grade cannot turn the hottest gas blue.
const emission = {
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
  blendSrcAlpha: T.ZeroFactor,
  blendDstAlpha: T.OneMinusSrcAlphaFactor
} as const

function cinders(time: { value: number }) {
  const count = 31
  const seeds = new Float32Array(count * 3)
  const rng = random(2025)
  for (let i = 0; i < seeds.length; i++) seeds[i] = rng()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(seeds, 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...emission,
    uniforms: { time },
    vertexShader: `
      uniform float time;
      varying float heat;
      void main(){
        float age=fract(position.x+time*(.39+.33*position.z));
        float lift=1.-pow(1.-age,1.39);
        vec3 p=vec3((position.y-.5)*(1.65+age)+.86*age*age,
                    .56+lift*(1.74+3.64*position.z),position.x-.37);
        p.x+=.24*lift*sin(7.1*age+time*1.38+position.y*18.);
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        heat=smoothstep(0.,.16,age)*(1.-smoothstep(.47,1.,age));
        gl_PointSize=clamp((54.+40.*position.z)/-eye.z,1.,14.)*(.67+.33*heat);
      }`,
    fragmentShader: `
      varying float heat;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=length(vec2((q.x+.21*q.y)*1.5,q.y));
        float core=1.-smoothstep(.06,.22,r);
        float bloom=1.-smoothstep(.03,.48,r);
        vec3 c=mix(vec3(1.,.24,.018),vec3(1.,.84,.29),core*heat);
        gl_FragColor=vec4(c*(.94*core+.42*bloom)*heat,.9*core*heat);
      }`
  })
  const sparks = new T.Points(geometry, material)
  sparks.frustumCulled = false
  sparks.renderOrder = 2
  return sparks
}

// Integrate hot gas through a small volume. Noise is advected upwards;
// the wood anchors the base while the wind pulls the tips downwind.
function flames() {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    ...emission,
    uniforms: { time: { value: 0 }, intensity: { value: 1 } },
    vertexShader: `
      varying vec3 at, ray;
      void main(){
        at=position;
        vec4 world=modelMatrix*vec4(position,1.);
        ray=world.xyz-cameraPosition;
        gl_Position=projectionMatrix*viewMatrix*world;
      }`,
    fragmentShader: `
      uniform float time,intensity;
      varying vec3 at,ray;
      ${noise}
      void main(){
        vec3 dir=normalize(ray);
        vec3 side=step(vec3(0.),dir)*2.-1.;
        vec3 walls=(vec3(2.9,3.45,1.12)-side*(at-vec3(0.,3.25,0.)))/max(abs(dir),vec3(.0001));
        float stepSize=min(min(walls.x,walls.y),walls.z)/14.;
        float fuel=0.,smoke=0.;
        vec3 p=at+dir*stepSize*.5;
        for(int k=0;k<14;k++,p+=dir*stepSize){
          float y=p.y-.16;
          float h=max(0.,y/3.02);
          vec2 drift=vec2(p.x+.46*p.z,y-1.94*time);
          float gust=brush(drift*vec2(1.52,.91));
          vec2 q=p.xz;
          q.x-=h*(.21+.83*(gust-.5)+.19*sin(2.9*time-2.63*y));
          q.y+=.24*h*sin(2.7*y-3.4*time+p.x);
          vec2 uv=vec2(q.x-.58*p.z,y-time*2.25);
          float curl=brush(uv*vec2(3.9,1.75)+1.48*gust);
          if (y<4.2) {
            float ripple=brush(vec2(q.x+.34*p.z,drift.y)*vec2(8.1,3.8)+1.9*curl);
            q.x+=(curl-.5)*(.24+.41*h);
            float waves=brush(vec2(q.x*2.32+curl*.44,drift.y*1.16));
            float body=1.01-length(q*vec2(1.59,1.24))-h;
            float left=.74-length((q+vec2(.68-.12*h,.09))*vec2(1.89,1.47))-.94*h;
            float right=.71-length((q-vec2(.62+.13*h,.22))*vec2(1.82,1.53))-1.02*h;
            float plume=max(body,max(left,right));
            float turbulence=.32*(gust-.5)+.48*(curl-.5)+.21*(ripple-.5)+.38*(waves-.5);
            float hot=max(0.,plume+turbulence+.5*(intensity-1.));
            fuel+=hot*stepSize*smoothstep(.01,.58,y);
          }
          float haze=1.-smoothstep(.15,1.42,length(q)*.8);
          smoke+=haze*stepSize*smoothstep(.53,.91,.58*curl+.42*gust)
            *smoothstep(1.45,3.2,y)*(1.-smoothstep(3.7,6.32,y));
        }
        // Optical thickness controls both the gradient and the feathered
        // edge. Keep the cream core small so the gold still reads at 576px.
        float heat=1.-exp(-fuel*3.04);
        vec3 c=mix(vec3(1.,.19,.012),vec3(1.,.49,.039),smoothstep(.006,.31,heat));
        c=mix(c,vec3(1.,.81,.24),smoothstep(.24,.67,heat));
        c=mix(c,vec3(1.,.988,.82),smoothstep(.61,.92,heat));
        float fire=1.-exp(-fuel*21.);
        float veil=min(.28,smoke*.34)*(1.-fire);
        vec2 falloff=at.xy-vec2(.05,1.36);
        float halo=exp(-.63*dot(falloff,falloff));
        gl_FragColor=vec4(c*fire+vec3(.57,.49,.45)*veil+
          vec3(1.,.35,.06)*.36*halo*intensity*(1.-fire),fire+veil);
      }`
  })
  const box = new T.BoxGeometry(5.8, 6.9, 2.24).translate(0, 3.25, 0)
  return new T.Mesh(box, material)
}

export function campfire(scene: T.Scene) {
  const light = new T.Vector4(hearth.x, hearth.y + 1.2, hearth.z, 0)
  const group = new T.Group()
  const fire = flames()
  group.position.set(hearth.x, hearth.y, hearth.z)
  const sparks = cinders(fire.material.uniforms.time)
  const count = sparks.geometry.getAttribute('position').count
  fire.renderOrder = 1
  group.add(firePit().draw(enamel(false, undefined, light)), fire, sparks)
  scene.add(group)
  return {
    light,
    update(at: number, t: number, low: boolean) {
      group.visible = at > finishLine - 165
      if (!group.visible) {
        light.w = 0
        return
      }
      const time = low ? 2 : t
      const power =
        1 + 0.067 * Math.sin(time * 5.3) + 0.042 * Math.sin(time * 9.7 + 1.6) + 0.033 * Math.sin(time * 15.1)
      sparks.geometry.setDrawRange(0, low ? 11 : count)
      light.w = power * smooth(at, finishLine - 80, finishLine - 30)
      fire.material.uniforms.time.value = time
      fire.material.uniforms.intensity.value = power
    }
  }
}

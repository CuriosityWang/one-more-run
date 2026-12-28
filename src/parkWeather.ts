import * as T from 'three'
import { mix, smooth } from './course'
import { Paint, noise, type XYZ } from './paint'
import { floorY, station } from './snowPark'
import type { MeadowPlay } from './meadowPlay'

// A thin curtain in sky coordinates, never attached to the screen. The
// existing alpine panorama below stays visible through the polar light.
function polarSky(scene: T.Scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(874, 40, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        time: { value: 0 },
        night: { value: 0 },
        dawn: { value: 0 },
        meteor: { value: -1 },
        veil: { value: 0 }
      },
      vertexShader: `varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec3 dir; uniform float time,night,dawn,meteor,veil;
      ${noise}
      void main(){
        vec3 d=normalize(dir); float h=d.y;
        float a=atan(d.x,-d.z);
        float horizon=smoothstep(-.074,.117,h);
        vec2 uv=vec2(a,h);
        float w=brush(uv*vec2(3.,11.)+time*.019);
        vec3 dark=mix(vec3(.34,.49,.76),vec3(.032,.066,.24),smoothstep(-.12,.28,h));
        vec2 field=uv*67.;
        float dim=hash(floor(field));
        vec2 star=fract(field)-.18-.62*vec2(dim,hash(floor(field)+7.));
        dark+=smoothstep(.92,1.,dim)*(1.-smoothstep(.012,.115,length(star)))*vec3(.85,1.,1.);
        float line=h-.137-.058*sin(5.*a+time*.26)-.102*sin(2.*a-time*.18)-.104*w;
        float arc=exp(-abs(line)*10.)*smoothstep(-.055,.03,line);
        float beams=(.35+.65*brush(vec2(118.*a+time*.79+h*7.,h*.78)))*(.12+.88*veil);
        dark+=mix(vec3(.094,1.37,.86),vec3(.56,.32,.99),smoothstep(.026,.23,line))*arc*beams;
        float twin=line-.18+.072*sin(a*4.+time*.19);
        dark+=vec3(.05,.47,.64)*exp(-abs(twin)*18.)*beams*smoothstep(-.014,.034,twin);
        if(meteor>0. && meteor<1.){
          float u=a-.92+meteor*1.19;
          float path=h-.41+meteor*.26-u*.208;
          float tail=exp(-abs(path)*490.)*smoothstep(-.01,.001,u)*(1.-smoothstep(.0,.34,u));
          dark+=vec3(.83,.99,1.)*tail;
        }
        vec3 light=mix(vec3(1.,.76,.59),vec3(.34,.75,.98),smoothstep(-.08,.3,h+.04*w));
        float haze=brush(vec2(a*6.,h*38.)+time*.013);
        light=mix(light,vec3(1.,.96,.88),haze*.33);
        gl_FragColor=vec4(mix(light,dark,night),horizon*(.74*dawn+.94*night));}
    `
    })
  )
  sky.renderOrder = -9
  scene.add(sky)
  return sky
}

function lamps(scene: T.Scene, mat: T.Material) {
  const p = new Paint()
  const lamps: number[] = []
  const light = (x: number, y: number, z: number) => {
    lamps.push(x, y, z)
    p.oval([x, y, z], [0.196, 0.261, 0.196], 0xffca59, [0, 0, 0], 8)
    p.pole([x, y + 0.21, z], [x, y + 0.32, z], 0.17, 0x603829, 0.089)
    p.oval([x, y + 0.32, z], [0.12, 0.059, 0.12], 0xf9f2df, [0, 0, 0], 7)
  }
  const poles: XYZ[] = [
    [-24, 5.6, 40],
    [-67, 7.5, 89],
    [-67, 8.7, 163],
    [-67, 8.6, 202],
    [-67, 10.5, 239],
    [-43, 6, 244]
  ]
  for (const [x, h, s] of poles.slice(1, -1)) {
    const y = floorY(x, -s)
    p.pole([x, y - 0.33, -s], [x, y + h + 0.22, -s], 0.136, 0x805443, 0.09)
    p.oval([x, y + h + 0.23, -s], [0.21, 0.156, 0.21], 0xfffdf6)
  }
  for (let j = 1; j < poles.length; j++) {
    const [x0, h0, s0] = poles[j - 1],
      [x1, h1, s1] = poles[j]
    const n = Math.ceil(Math.hypot(x0 - x1, s0 - s1) / 3.75)
    const point = (u: number): XYZ => [
      mix(x0, x1, u),
      mix(floorY(x0, -s0) + h0, floorY(x1, -s1) + h1, u) - 3.8 * u * (1 - u),
      -mix(s0, s1, u)
    ]
    for (let i = 0; i < n; i++) {
      const a = point(i / n)
      p.pole(a, point((i + 1) / n), 0.028, 0x584035, 0.028, 5)
      light(a[0], a[1] - 0.3, a[2])
    }
  }
  for (const x of [-1, 1]) {
    const y = floorY(station.x, station.z) + 4.68
    light(station.x + x * 5.85, y, station.z + 2.91)
  }
  const flags = p.draw(mat)
  scene.add(flags)
  const glow = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lamps, 3)),
    new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      uniforms: { size: { value: 1 }, amount: { value: 0 } },
      vertexShader: `uniform float size;varying float fade;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(size/max(-p.z,.2),2.,140.);fade=smoothstep(2.,5.,-p.z)*(1.-smoothstep(60.,130.,-p.z));}`,
      fragmentShader: `uniform float amount;varying float fade;void main(){
        float k=length(gl_PointCoord-.5);
        gl_FragColor=vec4(1.,.57,.24,amount*fade*(exp(-k*8.)*.57+exp(-k*24.)));}`
    })
  )
  scene.add(glow)
  return (power: number, pixels: number) => {
    glow.visible = power > 0.01
    glow.material.uniforms.amount.value = power
    glow.material.uniforms.size.value = pixels * 2.75
  }
}

// A doe and two young deer can be seen through the gap from the bench.
function herd(scene: T.Scene, mat: T.Material) {
  const fur = 0x9b5936,
    white = 0xffefd6,
    dark = 0x382d31
  const body = new Paint()
  body.oval([0, 1, 0], [0.86, 0.384, 0.369], fur)
  body.oval([0, 0.835, 0], [0.714, 0.257, 0.34], white)
  body.oval([-0.73, 1.21, 0], [0.2, 0.105, 0.095], white, [0, 0, -0.71])
  const head = new Paint()
  head.pole([0, 0, 0], [0.33, 0.61, 0], 0.252, fur, 0.144)
  head.oval([0.48, 0.67, 0], [0.27, 0.185, 0.192], fur, [0, 0, -0.18])
  head.oval([0.69, 0.588, 0], [0.18, 0.106, 0.125], white)
  head.oval([0.84, 0.61, 0], [0.074, 0.066, 0.097], dark)
  for (const side of [-1, 1]) {
    head.oval([0.325, 0.896, 0.186 * side], [0.108, 0.232, 0.067], fur, [side * 0.8, 0, 0.59])
    head.oval([0.543, 0.73, 0.169 * side], [0.046, 0.049, 0.041], dark)
  }
  const limb = new Paint()
  limb.pole([0, 0, 0], [0.065, -0.48, 0], 0.104, fur, 0.061)
  limb.pole([0.065, -0.48, 0], [-0.04, -0.94, 0], 0.063, fur, 0.04)
  limb.oval([0, -0.934, 0], [0.096, 0.071, 0.063], dark)
  const rack = [body.draw(mat), head.draw(mat), limb.draw(mat)]
  const visitors = Array.from({ length: 3 }, (_, i) => {
    const figure = rack[0].clone(),
      gaze = rack[1].clone()
    gaze.position.set(0.525, 1.09, 0)
    figure.add(gaze)
    const legs = [-1, 1, -1, 1].map((side, j) => {
      const leg = rack[2].clone()
      leg.position.set(j < 2 ? -0.49 : 0.5, 0.96, side * 0.2)
      figure.add(leg)
      return leg
    })
    figure.scale.setScalar(i === 0 ? 1.5 : 1.04)
    scene.add(figure)
    return { figure, gaze, legs }
  })
  return (age: number, still: boolean) => {
    for (const [i, { figure, gaze, legs }] of visitors.entries()) {
      const u = age - i * 0.65
      figure.visible = u >= 0 && u < 20
      if (!figure.visible) continue
      const walk = 1 - smooth(u, 2.1, 3.14) + smooth(u, 6.6, 7.8)
      const x = -73 + 10.4 * smooth(u, 0, 3.3) - 31 * smooth(u, 6.4, 16) + i * 3.1
      const z = -158 + i * 2.06 - 17 * smooth(u, 6.4, 16) - 4.4 * smooth(u, 0, 3)
      const phase = still ? u * 7 : u * 11
      figure.position.set(x, floorY(x, z) + 0.031 + 0.046 * walk * Math.sin(phase * 2), z)
      figure.rotation.y = 0.27 + 2.43 * smooth(u, 5.6, 7.1)
      gaze.rotation.y = -0.88 * (1 - walk)
      gaze.rotation.z = (1 - walk) * (0.13 + 0.084 * Math.sin(u * 2))
      legs.forEach((leg, index) => {
        leg.rotation.z = (index < 2 ? 1 : -1) * (index % 2 ? 1 : -1) * 0.48 * walk * Math.sin(phase)
      })
    }
  }
}

export function almanac(
  scene: T.Scene,
  model: MeadowPlay,
  mat: T.Material,
  post: ReturnType<typeof import('./paint').vignette>,
  frost: { value: number }
) {
  const dome = polarSky(scene),
    lights = lamps(scene, mat),
    deer = herd(scene, mat)
  const uniforms = dome.material.uniforms
  return (view: T.Camera, height: number, low: boolean) => {
    const { run, park, lift } = model
    const u = lift.riding ? smooth(lift.phase, 0.54, 3.72) : 1
    const night = mix(+(park.previousLight === 'night'), +(park.light === 'night'), u)
    const dawn = mix(+(park.previousLight === 'dawn'), +(park.light === 'dawn'), u)
    dome.visible = night + dawn > 0.001
    dome.position.copy(view.position)
    uniforms.night.value = night
    uniforms.dawn.value = dawn
    uniforms.time.value = low ? 0 : run.time
    uniforms.veil.value = lift.riding
      ? smooth(lift.phase, 0.95, 3.03) * (1 - smooth(lift.phase, 5.77, 7.68))
      : 0
    uniforms.meteor.value = lift.riding && !low ? (lift.phase - 3.8) / 1.42 : -1
    frost.value = dawn
    lights(1 - dawn, height)
    deer(run.time - model.gladeAt, low)
    post.u.era.value = dawn > 0.5 ? 2 : 1
    post.u.sunset.value = 0.56 * (1 - night - dawn) + 0.09 * dawn
    post.u.memory.value = 0.49 * (1 - night - dawn) + 0.24 * dawn
    post.u.night.value = 0.68 * night
  }
}

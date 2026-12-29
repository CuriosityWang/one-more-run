import * as T from 'three'
import { centre, cliffs, height, gorge, smooth } from './course'
import { noise } from './paint'
import { railBank } from './railway'

// Reuse the same rock beds and bridge elevations on the return trip.
export const creekBend = (x: number) => 1.46 * Math.sin(0.23 * x) + 0.46 * Math.cos(x * 0.68)
export const crossings = cliffs.map((lips, i) => {
  const water = lips.find((lip) => lip.kind === 'creek')
  const pass = lips.find((lip) => lip.kind === 'bridge' || lip.kind === 'cloud')
  function place(s: number, raise: number) {
    return { s, x: centre(s, i), y: height(s, i) + gorge(s, 0, i) + raise }
  }
  return {
    creek: water && place(water.s + 16, 0.44),
    bridge: pass && place(pass.s + 21, 4.68),
    cloud: pass?.kind === 'cloud' ? pass.s : undefined
  }
})

// The stream cuts the snowbanks. Both bridge ends need a level bench.
export function banks(s: number, x: number, i: number, ground: number) {
  const { creek, bridge } = crossings[i]
  if (creek && Math.abs(s - creek.s) < 12 && Math.abs(x) > 8) {
    const offset = centre(s, i) + x - creek.x
    const cut = smooth(Math.abs(x), 8, 11) * (1 - smooth(Math.abs(s - creek.s + creekBend(offset)), 3, 8))
    return ground - cut * Math.max(0, ground - creek.y + 0.6)
  }
  if (bridge && Math.abs(s - bridge.s) < 29) {
    const offset = Math.abs(centre(s, i) + x - bridge.x)
    const bench =
      smooth(offset, 11.4, 15) * (1 - smooth(Math.abs(s - bridge.s), 4.4, 22)) * (1 - smooth(offset, 29, 54))
    return ground + bench * Math.max(0, bridge.y - ground + 0.065 * (offset - 16))
  }
  return i === 1 ? railBank(s, x, ground) : ground
}

// The stream is cut into the bed of the first gully. Its surface is level,
// so the uneven banks occlude the water and frame the skiers' shadows.
export function stream(creek: { s: number; x: number; y: number }) {
  const geometry = new T.PlaneGeometry(80, 1, 144, 1)
  const pos = geometry.getAttribute('position')
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j)
    pos.setXYZ(
      j,
      x + creek.x,
      creek.y,
      -creek.s + creekBend(x) + pos.getY(j) * (6.2 + 1.66 * Math.cos(x * 0.52) + 0.66 * Math.sin(2 * x))
    )
  }
  return new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { time: { value: 0 }, duet: { value: 0 } },
      vertexShader: `
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 v;
      uniform float time,duet;
      ${noise}
      void main(){
        vec2 p=vec2(v.x*80., v.y*7.);
        float wave=brush(p*vec2(.44,5.)-vec2(time*1.4,0.));
        float ripple=brush(p*vec2(1.8,15.)+vec2(-time*3.,wave));
        float bank=abs(v.y-.5)+.04*wave;
        vec3 pool=mix(vec3(.07,.28,.42),vec3(.25,.78,.84),wave*.65+ripple*.15+bank*.4);
        vec2 gleam=vec2(exp(-abs(p.x-38.)*.66),exp(-abs(p.x-42.)*.66));
        pool+=duet*(.68+ripple)*(vec3(.07,.41,1.)*gleam.x+vec3(1.,.48,.10)*gleam.y);
        pool=mix(pool,vec3(.95,.99,1.),smoothstep(.38,.51,bank)+.9*smoothstep(.73,.94,ripple));
        gl_FragColor=vec4(pool,1.);
      }`
    })
  )
}

// An undulating sheet of cloud sits below the take-off, between distant
// mountains and the ski corridor. Its crests and shadows move in world space.
export function cloudSea(lip: number) {
  const g = new T.PlaneGeometry(210, 138, 112, 84)
  g.rotateX(-Math.PI / 2)
  g.translate(centre(lip + 24, 4), height(lip, 4) - 6.8, -lip - 29)
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    forceSinglePass: true,
    transparent: true,
    depthWrite: false,
    uniforms: {
      time: { value: 0 },
      sunset: { value: 0 },
      lip: { value: lip },
      center: { value: centre(lip + 21, 4) }
    },
    vertexShader: `
      uniform float time;
      uniform float lip;
      uniform float center;
      varying vec3 world;
      varying vec2 path;
      varying float sunlight;
      ${noise}
      float cloud(vec2 p){
        return brush(p*.38)*.54+brush(p)*.34+brush(p*2.1)*.12;
      }
      void main(){
        path=vec2(position.x-center,-position.z-lip);
        vec2 p=position.xz*.087 + vec2(-time*.22,time*.047);
        float mass=cloud(p);
        sunlight=.32+.43*mass+3.35*(mass-cloud(p-vec2(.134,.125)));
        vec3 at=position;
        at.y+=13.*(mass-.51)+smoothstep(7.,45.,abs(at.x))*3.5 - max(0.,path.y-33.)*.22;
        world=at;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
      }`,
    fragmentShader: `
      uniform float time,sunset;
      varying vec3 world;
      varying vec2 path;
      varying float sunlight;
      ${noise}
      void main(){
        vec2 p=world.xz+vec2(-time*2.3,.47*time);
        float billow=brush(p*.36+.74*brush(p*.17));
        float fibre=brush(p*vec2(.97,2.25)+billow);
        float glaze=smoothstep(.04,.94,sunlight+.47*(billow-.5)+.16*(fibre-.5));
        vec3 tone=mix(vec3(.57,.62,.79),vec3(1.,.84,.54),glaze);
        tone=mix(tone,vec3(1.,.991,.882),smoothstep(.64,1.,glaze+.11*billow));
        tone=mix(tone,vec3(1.,.57+.31*glaze,.21+.34*glaze),sunset*.78);
        float across=abs(path.x);
        float runout=smoothstep(21.,58.,path.y);
        float feather=smoothstep(-12.,9.,path.y)*(1.-smoothstep(57.,93.,path.y))*(1.-smoothstep(75.,102.,across));
        float edge=smoothstep(3.+12.*runout,17.+16.*runout,across+6.*billow);
        // Thin the cloud at the bridge so the original timber rail and lamps read through it.
        float corridor=1.-smoothstep(9.,19.,across);
        float vapor=(.43+.57*edge)*(1.-runout*(1.-edge))*(1.-.83*corridor);
        gl_FragColor=vec4(tone,feather*vapor*(.61+.37*billow));
      }`
  })
  return new T.Mesh(g, material)
}

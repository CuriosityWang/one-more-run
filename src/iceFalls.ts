import * as T from 'three'
import { random } from './course'
import { noise, Paint } from './paint'

export function cloudSea(summit: boolean) {
  return new T.Mesh(
    new T.PlaneGeometry(304, 194, 54, 42).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      forceSinglePass: true,
      uniforms: { time: { value: 0 }, gold: { value: 0 }, summit: { value: summit ? 1 : 0 } },
      vertexShader: `varying vec2 v;varying float h; uniform float time,gold,summit;${noise}
      void main(){
        v=position.xz;
        vec2 uv=.042*v+time*vec2(.046,.012);
        h=brush(uv)+.26*brush(uv*2.3);
        vec3 p=position;p.y+=(5.+gold*3.2)*(h-.5);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `varying vec2 v;varying float h;uniform float time,gold,summit;${noise}
      void main(){
        float f=.22*brush(v*.32+time*.05)+h*.72;
        vec3 sky=mix(vec3(.72,.54,.51),vec3(1.,.96,.77),smoothstep(.16,.92,f));
        float wisp=.28*brush(v*.137+time*.022)+.12*brush(v*.48)+.046*brush(v*.87);
        float sun=h*.62+wisp;
        vec3 honey=mix(vec3(.82,.53,.41),vec3(1.,.86,.51),smoothstep(.24,.73,sun));
        sky=mix(sky,mix(honey,vec3(1.,.977,.82),smoothstep(.6,.9,sun)),gold);
        float edge=smoothstep(3.,22.+wisp*18.,abs(v.x))*(1.-smoothstep(61.,96.,abs(v.y)));
        if (summit > .5) {
          sky=mix(vec3(.42,.62,.84),vec3(1.,.94,.83),smoothstep(.22,.72,sun));
          edge=max(edge,.62*(1.-smoothstep(0.,23.,abs(v.y))));
        }
        gl_FragColor=vec4(sky,edge*(.65+.34*smoothstep(.24,.61,f)));
      }`
    })
  )
}

// Local origin at the take-off edge, looking down -Z. One reusable
// mesh for the frozen flutes and one soft, transparent mist envelope.
export function iceFalls(scene: T.Scene, depth: number, face: number) {
  const group = new T.Group()
  const ice = new Paint(),
    rand = random(2311)
  const colors = [0x4c93bd, 0x62bfdc, 0x9be7fc, 0x86c4e8, 0x569cce]
  const flute = (x: number, z: number, height: number, r: number) => {
    const y = -depth + height
    const color = colors[Math.floor(rand() * colors.length)]
    const drift = (rand() - 0.5) * r
    ice.pole([x + drift, y - height - 0.9, z], [x, y, z], r * 0.66, color, r, 7)
    ice.pole(
      [x - r * 0.33, y - height * 0.31, z + r * 0.29],
      [x + drift - r * 0.81, y - height * 0.97, z + r * 1.21],
      r * 0.45,
      0x65add2,
      0.17,
      5
    )
    ice.oval([x, y + 0.06, z], [r * 1.24, 0.45 + rand() * 0.67, r * 1.2], 0xe9fbff, [0.2, 0, rand() * 0.3], 9)
    for (let i = 0; i < 3; i++) {
      const w = r * (0.24 + rand() * 0.28)
      const a = x + (i - 1) * r * 0.52,
        b = z + r * 0.76
      ice.pole(
        [a, y, b],
        [a, y - height * (0.23 + 0.7 * rand()), b],
        w,
        i % 2 ? 0xd0f8ff : 0x85daff,
        0.047,
        6
      )
    }
  }
  for (let j = 0; j < 34; j++) {
    const x = (j - 16.5) * 1.64
    flute(x, -face - 1.5 - rand() * 1.33, depth - 2.3 - rand() * 4, 1.15 + rand() * 0.75)
  }
  for (const side of [-1, 1]) {
    for (let n = 0; n < 18; n++) {
      const u = n / 17
      const x = side * (22.2 + u * 11 + 2.6 * Math.sin(4 * u) + rand() * 2.8)
      const z = -face - 1 - 2.38 * n
      const h = depth * (1 - u * 0.71) + rand() * 4.2
      flute(x, z, h, 1.8 + 1.45 * rand())
      ice.oval([x + side * 4, -depth + h * 0.44, z], [5.7, h * 0.54, 4.4], 0x37648d, undefined, 8)
    }
    for (let i = 0; i < 28; i++) {
      const x = side * (12 + rand() * 22),
        z = -face - 2 - rand() * 24
      ice.oval(
        [x, -depth - 0.9, z],
        [1 + rand() * 3, 1.3 + rand() * 2.2, 1 + rand() * 3],
        0xe1f5ff,
        undefined,
        7
      )
    }
  }
  const glass = new T.ShaderMaterial({
    vertexColors: true,
    vertexShader: `varying vec3 base,n,v,w;
      void main(){
        v=position; n=normal; base=color; w=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader: `varying vec3 base,n,v,w;
      ${noise}
      void main(){
        float lines=brush(v.xz*vec2(5.,1.7)+vec2(.03,.12)*v.y);
        vec3 N=normalize(n);
        float rim=pow(1.-abs(dot(normalize(cameraPosition-w),N)),2.);
        float wash=brush(vec2(v.x*.38,v.y*.087));
        vec3 c=base*(.66+.22*N.y+.15*N.z+.13*wash+.17*lines);
        c+=vec3(.14,.23,.25)*rim+vec3(.45,.6,.72)*smoothstep(.7,.97,lines);
        gl_FragColor=vec4(haze(mix(c,vec3(.94,.98,1.),smoothstep(.45,.94,N.y)),w),1.);
      }`
  })
  group.add(ice.draw(glass))
  const fog = new T.Mesh(
    new T.PlaneGeometry(86, 39).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      uniforms: { clock: { value: 0 } },
      vertexShader: `varying vec2 p;uniform float clock;
        ${noise}
        void main(){
          p=position.xz;
          vec3 v=position;
          v.y+=2.1*brush(p*.18+clock*.2);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
        }`,
      fragmentShader: `varying vec2 p;uniform float clock;
        ${noise}
        void main(){
          float n=brush(p*.14+vec2(.15*clock,.07*clock))+.32*brush(p*.44-clock*.19);
          float bank=1.-smoothstep(.27,1.,length(p/vec2(42.,19.)));
          gl_FragColor=vec4(.85,.955,1.,bank*smoothstep(.16,1.,n)*.76);
        }`
    })
  )
  fog.position.set(0, -depth + 1.9, -face - 12)
  group.add(fog)
  scene.add(group)
  return (time: number, distance: number, x: number, y: number, z: number) => {
    group.visible = distance < 250 && distance > -95
    if (!group.visible) return
    group.position.set(x, y, z)
    fog.material.uniforms.clock.value = time
  }
}

import * as T from 'three'
import { snowBanks } from './banks'
import { banks, crossings, cloudSea, creekBend, stream } from './crossings'
import { railway, railDeck, railStation } from './railway'
import type { Run } from './race'
import { meets } from './timeline'
import {
  downhill,
  canopyHeight,
  surface,
  gorge,
  cliffs,
  nightPosts,
  nightJump,
  memoryJumps,
  forkPines,
  centre,
  drift,
  deepSnow,
  divider,
  island,
  shoulder,
  sunsetLine,
  height,
  random,
  section,
  halfWidth,
  bankHeight,
  kicker,
  bendSurface,
  nightWater,
  smooth,
  timber,
  ravine,
  sunsetJumps
} from './course'
import { Paint, enamel, tau, noise, type XYZ } from './paint'

const snow = 0xfffaff,
  amber = 0xffc14b,
  wood = 0x845035,
  bark = 0x4d3328,
  slate = 0x344460
const vermilion = 0xe7462a,
  navy = 0x216e9f
export function landscape(canvas: T.Texture) {
  const stage = new T.Group(),
    light = { value: 0 }
  const sky = new T.Mesh(
    new T.SphereGeometry(880, 48, 24),
    new T.ShaderMaterial({
      uniforms: { map: { value: canvas }, mist: light },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
     varying vec3 v;
     void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
     uniform sampler2D map;uniform float mist;varying vec3 v;
     void main(){
       vec3 d=normalize(v);
       float a=atan(d.x,-d.z)/3.141593;
       vec2 uv=vec2(abs(1.-abs(.5-a)),.536+asin(d.y)*1.32);
       vec3 c=texture2D(map,clamp(uv,0.,1.)).rgb;
       c=mix(c,vec3(.34,.622,.90),smoothstep(.86,1.1,uv.y));
       c=mix(c,vec3(1.,.955,.881),1.-smoothstep(.088,.308,uv.y));
       c=mix(c,vec3(.82,.854,.882),mist*.84);
       gl_FragColor=vec4(c,1.);
     }`
    })
  )
  sky.renderOrder = -10
  stage.add(sky)
  return { stage, light, sky }
}

export function snowShader() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `
      attribute vec4 lane;attribute float margin;varying vec4 look;varying float border;varying vec3 world;varying vec2 path;
      void main(){look=lane;border=margin;world=(modelMatrix*vec4(position,1.)).xyz;path=vec2(uv.x,-world.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      varying vec3 world;varying vec2 path; varying vec4 look; varying float border;
      ${noise}
      void main(){
        float x=path.x;float s=path.y;
        float d=length(world-cameraPosition);
        float noise1=brush(path*vec2(.13,.07));
        float rough=brush(path*vec2(2.7,1.8)+noise1*.6);
        float tex=brush(path*vec2(22.,4.));
        float track=smoothstep(border-.12,border+2.03,abs(x)+.32*noise1);
        float variation=.6*rough+.4*tex;
        vec3 color=mix(vec3(.985,.948,.872),vec3(.849,.89,.964),noise1*.5+track*.22);
        color+=vec3(.086,.084,.065)*(variation-.24);
        float seams=fract((x+noise1*.07)*18.);
        color-=vec3(.068,.051,.027)*(1.-smoothstep(0.,.21,abs(seams-.5)))*(1.-smoothstep(3.,15.,d));
        for(int i=0;i<5;i++){
          float fi=float(i);
          float a=abs(x-(fi-2.)*3.8-1.5*sin(s*(.079+.016*fi)+7.*fi)-.73*cos(s*.193+fi));
          float r=abs(a-.176);
          color-=vec3(.113,.078,.039)*(1.-smoothstep(.02,.079,r))*(1.-smoothstep(12.,50.,d));
          color+=.057*(1.-smoothstep(.006,.04,abs(r-.08)));
        }
        float stripe=1.-smoothstep(.0,.126,abs(abs(x)-border-.15+.052*sin(s*1.27)));
        color=mix(color,vec3(.226,.55,.718),stripe*(.48+.49*rough));
        float shadeCast=brush(world.xz*vec2(.049,.034)+vec2(-s*.033,.23));
        color=mix(color,vec3(.56,.704,.88),.65*smoothstep(.58,.84,shadeCast+track*.12));
        color=mix(color,vec3(.64,.746,.91),track*(.3+.53*smoothstep(.29,.81,noise1)));
        // Visible ski lines follow the same sample weights used by the simulation.
        if(look.x>.012){
          float ice=smoothstep(.08,.65,look.x+.25*(rough-.46));
          float scrapes=brush(path*vec2(8.,.44));
          vec3 blue=mix(vec3(.23,.65,.88),vec3(.68,.942,1.),.33*rough+.37*noise1+.22*scrapes);
          blue+=vec3(.21,.14,.12)*smoothstep(.76,.92,scrapes);
          blue+=vec3(.2,.12,.09)*smoothstep(.49,.73,noise1+.11*tex);
          blue+=.23*(1.-smoothstep(.008,.04,abs(look.x-.57+.12*rough)));
          color=mix(color,blue,.93*ice);
        }
        // The groomed lines end at the cornice, before the crossing below.
        if(look.y<0.) {
          vec3 gully=mix(vec3(.62,.716,.829),vec3(.994,.956,.895),noise1+.16*rough);
          float strata=brush(world.xy*vec2(.37,1.3)+noise1);
          vec3 rock=mix(vec3(.22,.31,.45),vec3(.7,.81,.91),strata*.8+rough*.24);
          gully=mix(gully,rock,smoothstep(1.,2.,-look.y));
          color=mix(color,gully,min(1.,-look.y));
        }
        if(look.y>.02) {
          float powder=look.y*(.48+.5*rough);
          color=mix(color,mix(vec3(.68,.79,.94),vec3(1.,1.,.996),smoothstep(.12,.73,noise1*.69+.47*rough)),powder);
          color+=.091*smoothstep(.56,.82,tex)*powder;
        }
        if(look.z>.012){
          vec3 lip=mix(vec3(.26,.61,.78),vec3(.85,1.,1.),smoothstep(.26,.83,look.z));
          color=mix(color,lip,smoothstep(.0,.37,look.z)*.81);
          color+=.19*smoothstep(.75,.94,look.z);
        }
        if(look.w<0.) color=mix(color,vec3(.37,.46,.63),-.56*look.w);
        if(look.w>0.){
          // Shallow meltwater with a broken edge and glints across the slope.
          float bank=look.w+.77*(brush(path*vec2(.47,.58))-.5)+.27*(rough-.5);
          float wave=brush(path*vec2(.8,3.4)+.65*rough);
          float ripple=brush(path*vec2(2.1,12.)+vec2(.0,wave+cameraPosition.z*.034));
          vec3 water=mix(vec3(.16,.54,.65),vec3(.59,.96,.97),.44*wave+.22*ripple+.34*noise1);
          water=mix(water,vec3(.97,1.,1.),.82*smoothstep(.71,.91,ripple));
          water+=.12*(1.-smoothstep(.24,.48,bank));
          color=mix(color,water,smoothstep(.14,.59,bank)*smoothstep(.0,.26,look.w));
        }
        float flecks=smoothstep(.98,1.,hash(floor(path*62.)));
        color+=flecks*.18*(1.-smoothstep(0.,24.,d));
        gl_FragColor=vec4(haze(color,world),1.);
      }`
  })
}

function ground(index: number, total: number) {
  const columns = [
    -105,
    -54,
    -34,
    -25,
    -21,
    -18,
    -15,
    -13,
    -11,
    ...Array.from({ length: 41 }, (_, k) => k / 2 - 10),
    11,
    13,
    15,
    18,
    21,
    25,
    34,
    54,
    105
  ]
  const g = new T.PlaneGeometry(1, 1, columns.length - 1, total)
  const uv = g.getAttribute('uv'),
    pos = g.getAttribute('position')
  const lane = new T.BufferAttribute(new Float32Array(pos.count * 4), 4)
  const margin = new T.BufferAttribute(new Float32Array(pos.count), 1)
  g.setAttribute('lane', lane)
  g.setAttribute('margin', margin)
  for (let k = 0; k <= total; k++) {
    const s = k - 64
    const face = cliffs[index].some((lip) => s > lip.s && s < lip.s + 4)
    const bridge = crossings[index].bridge
    for (let j = 0; j < columns.length; j++) {
      const x = columns[j]
      const apron = bankHeight(s, x, index),
        launch = kicker(s, x, index)
      const hill =
        shoulder(s, x, index) *
        (0.76 +
          smooth(Math.abs(x), 9, 14) *
            (0.23 * Math.sin(s * 0.035 + x * 0.25) + 0.102 * Math.cos(s * 0.094 + x)))
      const shelf = index === 3 ? ravine(s, x) : gorge(s, x, index)
      const bank = Math.min(hill, 10.2 + 3.9 * Math.cos(s * 0.064 + x * 0.045) + 2.1 * Math.sin(s * 0.18))
      const y = banks(s, x, index, height(s, index) + apron + launch + bank + shelf)
      const i = k * columns.length + j
      const hard = index === 0 ? bendSurface(s, x) : null
      const fork =
        index === 1 && s > 244 && s < 342
          ? smooth(s, 244, 275) *
            (1 - smooth(s, 305, 342)) *
            (1 - smooth(Math.abs(Math.abs(x) - (2.14 + 5.96 * smooth(s, 252, 337))), 0.67, 1.83))
          : 0
      lane.setXYZW(
        i,
        hard?.ice ?? (index === 1 ? sunsetLine(s, x) : 0),
        face
          ? -2
          : shelf < 0 && index !== 3
            ? -smooth(-shelf, 0, 1)
            : (hard?.powder ?? (index === 1 ? deepSnow(s, x) : index === 3 ? 0.73 : 0)),
        index < 2 ? Math.min(1, launch / 2 + fork * 0.2) : 0,
        index === 2
          ? nightWater(s, x)
          : bridge && Math.abs(s - bridge.s + 2) < 6
            ? -(1 - smooth(Math.abs(s - bridge.s + 2), 1.4, 3.4)) * (1 - smooth(Math.abs(x + 0.75), 13, 17))
            : 0
      )
      margin.setX(i, halfWidth(s, index))
      pos.setXYZ(i, centre(s, index) + x, y, -s)
      uv.setXY(i, x, s)
    }
  }
  return g
}

function spruce(column: number) {
  const [lo, hi, axis] = [
    [0, 588, 287],
    [596, 952, 774],
    [955, 1536, 1096]
  ][column]
  const g = new T.PlaneGeometry(1, 1, 12, 16)
  const p = g.getAttribute('position'),
    uv = g.getAttribute('uv')
  for (let j = 0; j < p.count; j++) {
    const x = uv.getX(j),
      y = uv.getY(j)
    p.setXYZ(
      j,
      (lo + (hi - lo) * x - axis) / 930,
      y - 0.052,
      0.041 * Math.sin(x * Math.PI) * Math.sin(y * Math.PI)
    )
    uv.setXY(j, (lo + (hi - lo) * x) / 1536, y)
  }
  return g
}
function woodlands(map: T.Texture, visibility?: { value: number }) {
  return new T.ShaderMaterial({
    transparent: !!visibility,
    uniforms: { evergreen: { value: map }, visibility: visibility ?? { value: 1 } },
    side: T.DoubleSide,
    vertexShader: `
   varying vec2 tex; varying vec3 world;varying float tint;
   void main(){
    vec3 base=(modelMatrix*instanceMatrix[3]).xyz;
    vec3 right=vec3(viewMatrix[0][0],0.,viewMatrix[2][0]);
    float size=length(instanceMatrix[1].xyz);
    world=base+(position.x*right+vec3(0.,position.y,0.)+cross(right,vec3(0.,1.,0.))*position.z)*size;
    tint=.872+.1*sin(base.x+base.z);
    tex=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
   }`,
    fragmentShader: `
   varying vec2 tex;varying vec3 world;varying float tint;
   uniform sampler2D evergreen;uniform float visibility;
   ${noise}
   void main(){
    vec4 col=texture2D(evergreen,tex);
    if(col.a<.35)discard;
    vec3 rgb=col.rgb*vec3(.92,1.,1.08)*(tint+.21*tex.y);
    gl_FragColor=vec4(haze(rgb,world),visibility);
   }`
  })
}

function chalet(lit: boolean) {
  const b = new Paint()
  b.box([0, -2.52, 0], [6.57, 4.1, 4.8], 0x615858)
  b.box([0, 0.83, 0], [6.3, 4.4, 4.5], wood)
  for (let s of [-1, 1]) {
    for (let k = 0; k <= 8; k++) b.box([0, k * 0.36, 2.26 * s], [6.36, 0.056, 0.09], 0x683c2e)
    for (let k = -1; k <= 1; k++) {
      const x = k * 2.13,
        z = s * 2.365
      b.box([x, 1.52, z], [1.23, 1.35, 0.088], bark)
      b.box([x, 1.5, z + 0.06 * s], [1.02, 1.1, 0.066], lit ? amber : 0x80b2c1)
      b.box([x, 1.5, z + 0.126 * s], [0.065, 1.12, 0.062], bark)
      b.box([x, 1.5, z + 0.126 * s], [1.02, 0.074, 0.068], bark)
      b.box([x, 0.836, z], [1.5, 0.145, 0.32], snow)
    }
    b.box([0, 3.6, 1.46 * s], [7.72, 0.28, 3.64], 0x81362d, [0.51 * s, 0, 0])
    b.box([0, 3.856, 1.46 * s], [7.82, 0.32, 3.78], snow, [0.51 * s, 0, 0])
    b.box([3.16 * s, 1.53, 0], [0.12, 1.15, 1.46], amber)
    for (let k = 0; k < 8; k++) b.box([3.157 * s, 0.41 * k - 0.23, 0], [0.079, 0.034, 4.57], bark)
    for (let k = -1; k <= 1; k++) b.box([3.237 * s, 1.52 + 0.514 * k, 0], [0.118, 0.075, 1.603], bark)
    b.box([3.335 * s, 0.91, 0], [0.386, 0.11, 1.83], snow)
    for (let k = -2; k <= 2; k++) b.box([3.24 * s, 1.53, 0.58 * k], [0.096, 1.24, 0.078], bark)
    for (let k = 0; k < 8; k++)
      b.box([s * 3.15, 3 + 0.193 * k, 0], [0.113, 0.206, 5.773 - 0.682 * k], k % 2 ? wood : 0x72432f)
    b.box([3.28 * s, 3.48, 0], [0.18, 0.57, 0.64], bark)
    b.box([3.38 * s, 3.49, 0], [0.1, 0.45, 0.506], lit ? amber : 0x496879)
  }
  b.box([-1.8, 4.35, -0.94], [0.766, 2.28, 0.78], 0x904e41)
  b.box([-1.8, 5.52, -0.94], [0.962, 0.24, 0.984], snow)
  return b.geometry()
}
function gondola() {
  const b = new Paint()
  b.curved(
    [
      [0, 1.2, 0],
      [0.3, 2, 0],
      [0.2, 2.8, 0],
      [0, 2.8, 0]
    ],
    0.071,
    slate
  )
  b.box([0, 0, 0], [2.94, 1.83, 1.96], vermilion)
  b.box([0, -0.97, 0], [2.61, 0.24, 1.68], 0x7c3126)
  for (const side of [-1, 1]) {
    b.box([0, 1.91, side * 0.13], [0.85, 0.109, 0.082], slate)
    b.box([0, -0.69, side * 0.992], [2.96, 0.077, 0.045], 0xc13222)
    b.box([side * 1.034, -0.4, 1], [0.286, 0.088, 0.054], 0xffecb7)
    b.box([0.6 * side, 0.57, 1.022], [0.96, 0.164, 0.024], 0x4f6d79)
    b.box([0.607 * side, 1.95, 0], [0.102, 1.46, 0.091], slate, [0, 0, 0.74 * side])
  }
  b.box([0, 0.49, 0], [3.016, 1.09, 2.014], 0x294459)
  for (let s of [-1, 1]) {
    b.box([s * 1.46, 0.536, 0], [0.114, 1.26, 2.06], vermilion)
    b.box([0, 0.536, s], [0.12, 1.26, 0.09], vermilion)
  }
  b.box([0, -0.114, 0], [3.05, 0.213, 2.061], 0xffedbc)
  b.box([0, 1.12, 0], [3.13, 0.231, 2.16], vermilion)
  b.box([0, 1.27, 0], [3.11, 0.127, 2.09], snow)
  return b.geometry()
}

function raceBanner(index: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 240
  const ctx = canvas.getContext('2d')!
  const [cloth, ink, trim] = [
    ['#ffedbf', '#8b2c1c', '#b14a28'],
    ['#b62014', '#fff9d8', '#ffc75e'],
    ['#112b51', '#ffe999', '#92dcff']
  ][index]
  ctx.fillStyle = cloth
  ctx.fillRect(0, 0, 1536, 240)
  ctx.fillStyle = trim
  for (const y of [9, 224]) ctx.fillRect(0, y, 1536, 7)
  // Wing stripes frame the type, leaving the checkerboard visible at both ends.
  for (const side of [-1, 1]) {
    for (let j = -1; j <= 1; j++)
      ctx.fillRect(768 + side * 523, 114 + 28 * j, side * (184 - 38 * Math.abs(j)), 12)
  }
  ctx.font = '780 158px Pines'
  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  Array.from(meets[index].banner).forEach((letter, j) => ctx.fillText(letter, 768 + (j - 2) * 193, 129))
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  const banner = new T.Mesh(new T.PlaneGeometry(12.8, 2), new T.MeshBasicMaterial({ map }))
  banner.position.set(0, 5.26, 0.09)
  return banner
}

function goalArch(color: number) {
  const b = new Paint(),
    half = 10,
    h = 5.81
  for (const side of [-1, 1]) {
    const x = half * side
    b.pole([x, -0.16, 0], [x, h, 0], 0.176, color)
    for (let k = 0; k < 4; k++) {
      const y = (k + 0.25) * 0.304
      b.pole([x, y, 0], [x, y + 0.145, 0], 0.179, 0xfff9df)
    }
    b.oval([x, h, 0], [0.082, 0.096, 0.082], 0xffbd47, undefined, 6)
  }
  b.box([0, 5.26, 0], [20, 1.216, 0.093], color)
  for (let k = 0; k < 48; k++) {
    for (let j = 0; j < 2; j++)
      if ((k + j) % 2) b.box([(k - 23.5) * 0.416, 5.06 + j * 0.409, 0.05], [0.417, 0.411, 0.04], 0xfff7dc)
    for (let j = 0; j < 2; j++)
      if ((k + j) % 2) b.box([(k - 23.5) * 0.416, 5.06 + j * 0.409, -0.05], [0.417, 0.411, 0.04], 0xfff7dc)
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) b.box([s * 10, 0.6 + i * 1.14, 0], [1.1, 1.125, 1.09], i === 1 ? snow : navy)
  return b.geometry()
}
function fence(b: Paint, x: number, s: number, i: number) {
  const f = (d: number, y: number): XYZ => [centre(d, i) + x, height(d, i) + y + 0.555, -d]
  b.pole(f(s, -0.64), f(s, 0.839), 0.093, wood, 0.073, 6)
  b.oval(f(s, 0.836), [0.144, 0.106, 0.143], snow, undefined, 6)
  for (const y of [0, 0.543, 0.656])
    b.pole(f(s, y), f(s + 3.25, y), y === 0.656 ? 0.073 : 0.078, y === 0.656 ? snow : wood, 0.077, 5)
}

// Warm cable lights are drawn as one batch. The round bulbs remain geometry
// so snowy branches and the crossing occlude them from either direction.
function lanternLight(places: XYZ[]) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(places.flat(), 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { shared: { value: 0 }, wave: { value: -1000 }, rider: { value: 0 } },
    vertexShader: `varying float amount;uniform float shared,wave,rider;
    void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      amount=smoothstep(.5,3.,-v.z)*(1.-smoothstep(42.,151.,-v.z));
      float crest=(1.-smoothstep(2.,17.,abs(-position.z-wave)))*(1.-smoothstep(34.,45.,abs(-position.z-rider)));
      gl_PointSize=clamp((1296.+shared*1640.)*(1.+.8*crest)/-v.z,3.,340.);
      amount*=1.+.8*crest;
      v.z+=.16;gl_Position=projectionMatrix*v;
    }`,
    fragmentShader: `varying float amount;
    void main(){
      float d=length(gl_PointCoord-.5);
      float beam=pow(1.-smoothstep(0.,.5,d),3.);
      gl_FragColor=vec4(1.,.61,.19,amount*(.54*beam+.63*exp(-d*d*379.)));
    }`
  })
  return new T.Points(g, material)
}

function festoon(b: Paint, s: number, i: number, glow: XYZ[]) {
  const x = centre(s, i),
    y = height(s, i)
  const sag = (a: number): XYZ => [x + a, y + (i === 2 ? 4.21 : 5.48) + 0.017 * a * a, -s]
  for (const side of [-1, 1]) {
    const dx = side * 10.43
    b.pole([x + dx, y, -s], sag(dx), 0.148, wood, 0.086)
    b.oval(sag(dx), [0.16, 0.135, 0.16], snow, undefined, 6)
  }
  b.curved([-10.43, -6.9, 0, 6.9, 10.43].map(sag), 0.024, bark)
  for (let k = -9; k <= 9; k++) {
    const [a, h, z] = sag(k * 1.1)
    b.box([a, h - 0.065, z], [0.067, 0.139, 0.074], bark)
    b.oval([a, h - 0.202, z], [0.091, 0.115, 0.091], 0xffcb57, undefined, 7)
    glow.push([a, h - 0.202, z])
  }
}

// Lanterns dip towards both porches. The raised centre span leaves
// clearance for the old friends and for the camera following their jump.
function villageLights(b: Paint, lip: number, i: number, glow: XYZ[]) {
  for (const s of [lip - 20, lip + 37]) festoon(b, s, i, glow)
  for (const side of [-1, 1]) {
    const poleX = side * 9.6
    for (const k of [-8, 8]) {
      const s = lip + k - 3,
        x = centre(s, i) + poleX,
        y = height(s, i)
      b.pole([x, y - 0.37, -s], [x, y + 5.31, -s], 0.1, wood, 0.078)
      b.oval([x, y + 5.32, -s], [0.17, 0.105, 0.17], snow)
    }
    const path = (k: number): XYZ => {
      const s = lip + k - 3
      return [centre(s, i) + poleX, height(s, i) + 3.24 + 0.029 * k * k, -s]
    }
    b.curved([-8, -4, 0, 4, 8].map(path), 0.025, bark)
    for (let k = -7; k <= 7; k += 2) {
      const [x, y, z] = path(k)
      b.pole([x, y, z], [x, y - 0.24, z], 0.035, bark)
      b.oval([x, y - 0.34, z], [0.132, 0.2, 0.132], amber)
      glow.push([x, y - 0.34, z])
    }
  }
}

function trailLights(b: Paint, s: number, glow: XYZ[]) {
  for (const side of [-1, 1]) {
    const x = centre(s, 2) + side * 4.04,
      y = height(s, 2)
    const at = (h: number): XYZ => [x, y + h, -s]
    b.pole(at(-0.24), at(2.65), 0.13, bark, 0.094)
    b.pole(at(0), at(0.61), 0.22, slate, 0.18)
    for (const h of [1.0, 1.28, 2.53]) b.pole(at(h), at(h + 0.14), 0.14, vermilion)
    b.box(at(2.97), [0.42, 0.65, 0.42], 0xffc455)
    for (const h of [2.67, 3.28]) b.box(at(h), [0.61, 0.1, 0.61], bark)
    for (const a of [-0.21, 0.21])
      for (const z of [-0.21, 0.21]) b.box([x + a, y + 2.97, -s + z], [0.053, 0.64, 0.053], slate)
    b.oval(at(3.33), [0.41, 0.16, 0.41], snow)
    glow.push([x, y + 2.97, -s + 0.25])
  }
}

function cedarBough(b: Paint, s: number, side: number, tip: number) {
  const x = centre(s, 2),
    y = height(s, 2)
  const point = (a: number, h: number, z = 0): XYZ => [x + tip + side * a, y + h, z - s]
  const first = point(0, 0.575),
    last = point(6.36, 1.67)
  b.pole(first, last, 0.174, bark, 0.35, 11)
  b.pole(point(0, 0.72), point(6.32, 1.94), 0.134, snow, 0.26, 8)
  b.pole(point(-0.035, 0.571), first, 0.133, 0xc7854d, 0.132, 12)
  b.pole(point(0.23, 0.41), point(0.23, 0.76), 0.182, 0xb53627, 0.159, 9)
  for (let k = 0; k < 9; k++) {
    const u = 0.17 + k * 0.69,
      h = 0.544 + u * 0.176
    b.oval(
      point(u, h - 0.451, 0.079 * Math.sin(k)),
      [0.79, 0.368 + 0.09 * Math.sin(2.38 * k), 0.62],
      0xc9dcef,
      [0.21, 0.12 * k, side * 0.116],
      10
    )
    if (k < 1) continue
    b.pole(point(u, h), point(u - 0.48, h + 0.53, -0.05), 0.079, 0x49382b, 0.027, 6)
    for (let j = 0; j < 2; j++) {
      const z = (j - 0.5) * 0.574
      for (let twig = 1; twig < 4; twig++) {
        const a = u - 0.14 * twig,
          v = h + 0.148 * twig
        b.pole(point(a, v), point(a - 0.24, v - 0.142, z * 2.7), 0.088, 0x1b393c, 0.018, 6)
      }
      b.oval(point(u - 0.32, h + 0.37, z), [0.79, 0.243, 0.39], 0x143944, [0.125, -z, side * 0.19], 8)
      b.oval(point(u - 0.31, h + 0.548, z), [0.73, 0.186, 0.413], snow, [0.125, -z, side * 0.19], 9)
    }
  }
}
// A wooden trail marker at the nose of the ridge. Both routes stay open.
function signpost(b: Paint, s: number) {
  const x = centre(s, 1),
    y = height(s, 1) + bankHeight(s, 0, 1)
  b.pole([x, y - 0.26, -s], [x, y + 2.25, -s], 0.09, wood, 0.07)
  for (const side of [-1, 1]) {
    const top = y + 1.67 - side * 0.24
    const board: XYZ = [side * 0.51 + x, top, -s + 0.07]
    b.box(board, [1.61, 0.43, 0.14], side === -1 ? navy : vermilion)
    b.box([board[0], top + 0.22, -s + 0.07], [1.66, 0.075, 0.17], snow)
    for (const k of [0.42, 0.87]) {
      for (const dy of [-1, 1])
        b.pole(
          [x + side * k, top + dy * 0.132, -s + 0.15],
          [x + side * (k + 0.21), top, -s + 0.15],
          0.044,
          snow
        )
    }
  }
}

function footbridge(b: Paint, s: number, i: number, deck?: number) {
  const x = centre(s, i),
    crossing = deck !== undefined,
    y = crossing ? deck - 6.12 : height(s, i)
  b.box([x, y + 5.63, -s], [32, 0.79, 3.4], 0x683e2c)
  b.box([x, y + 6.04, -s], [32, 0.19, 3.5], snow)
  for (const side of [-1, 1]) {
    const z = -s + 1.72 * side
    b.box([x, y + 7.34, z], [32, 0.181, 0.18], wood)
    b.box([x, y + 7.51, z], [32, 0.161, 0.21], snow)
    b.box([x, y + 6.2, z], [32, 0.109, 0.14], wood)
    for (let k = -9; k <= 9; k++) {
      const a = x + k * 1.77
      b.box([a, y + 6.73, z], [0.133, 1.43, 0.105], wood)
      if (k < 9) b.box([a + 0.886, y + 6.75, z], [0.121, 2.036, 0.108], wood, [0, 0, k % 2 ? 0.98 : -0.98])
    }
    for (const j of [-1, 1]) {
      const a = x + (crossing ? 11.5 : 8.25) * j
      if (crossing) {
        const end = x + 14.92 * j
        b.box([end, y + 1.12, -s + side * 1.19], [2.92, 8.35, 2.41], 0x58657b)
        for (let k = 0; k < 6; k++)
          b.box([end, y + 4.92 - k * 0.71, -s + side * 2.41], [2.98, 0.017, 0.05], slate)
        b.box([end, y + 5.12, -s + side * 1.19], [3.12, 0.37, 2.76], 0x72798e)
        b.box([end, y + 5.33, -s + side * 1.91], [3.16, 0.12, 1.41], snow)
      }
      b.box([a, y + 2.53, z], [0.56, 5.7, 0.65], wood)
      b.pole([a, y + 2.48, z], [a - 3.9 * j, y + 5.41, z], 0.22, wood, 0.19, 6)
      b.box([a, y + 0.43, z], [0.82, 1.66, 0.97], slate)
      b.box([a, y + 1.28, z], [0.91, 0.13, 1.07], snow)
    }
  }
}

// Its snow-laden bough frames the finish. The same tree appears in the portraits.
function pine(b: Paint, s: number, i: number) {
  const x = centre(s, i) - 9.26,
    y = height(s, i) - 0.5
  const p = (a: number, h: number, z: number): XYZ => [x + a, y + h, -s + z]
  const trunk = [p(-0.41, 0, 0), p(0.12, 2.94, 0), p(-0.33, 6.31, 0), p(0.44, 10, 1), p(0.14, 14, 0.6)]
  b.curved(trunk, 0.635, bark, 9)
  for (const z of [-2, 1.4, 3.4]) {
    const h = z === 3.4 ? 0 : 1.52
    const branch = [
      p(-0.1, 4.8 + h, 0),
      p(2, 5.7 + h, z * 0.4),
      p(4.5, 5.31 + h, z * 0.8),
      p(7, 5.71 + h, z),
      p(9.1, 5.36 + h, z)
    ]
    b.curved(branch, 0.256, bark, 8)
    for (let k = 1; k < 5; k++) {
      const [u, v, w] = branch[k]
      for (const side of [-1, 1]) {
        b.pole([u, v, w], [u + 0.85, v + 0.46, w + 1.64 * side], 0.142, bark, 0.063)
        for (let a = 0; a < 3; a++) {
          const d = u + 0.5 * a,
            dh = v + 0.17 * a + 0.14,
            depth = w + side * a * 0.63
          b.oval(
            [d, dh, depth],
            [1.5, 0.413, 1.14],
            a % 2 ? 0x244341 : 0x25494e,
            [0.06 * side, 0.52 * side, 0.13 - side * 0.074],
            7
          )
          b.oval(
            [d, dh + 0.268, depth],
            [1.68, 0.387, 1.22],
            snow,
            [0.08 * side, 0.52 * side, 0.13 - side * 0.074],
            8
          )
        }
      }
    }
  }
}

// The tree is built around its own origin. The exact location is decided on first contact.
function oldPine() {
  const b = new Paint(),
    rnd = random(8793)
  const bark = 0x392b2a
  b.pole([0, -2, 0], [0, 13, 0], 1.52, bark, 0.67, 20)
  for (let j = 0; j < 39; j++) {
    const a = (j * tau) / 39,
      x = Math.sin(a),
      z = Math.cos(a),
      r = 1.32 + 0.14 * rnd()
    const dark = [0x493734, 0x392925, 0x5a3e32, 0x453632][j % 4]
    const theta = a + (rnd() - 0.5) * 0.54
    const tip = 5 + rnd() * 6.7
    b.curved(
      [
        [x * r, -0.23, z * r],
        [x * r * 0.92 + 0.083 * Math.sin(a * 7), 1.3, z * r * 0.92],
        [Math.sin(theta) * 1.2, 4.4, Math.cos(theta) * 1.2],
        [x * 0.87, tip, z * 0.87]
      ],
      0.068 + rnd() * 0.134,
      dark,
      6
    )
    for (let n = 0; n < 4; n++) {
      const y = rnd() * 6.7,
        dx = 1.46 - y * 0.055
      b.oval(
        [x * dx, y, z * dx],
        [0.088, 0.05 + rnd() * 0.412, 0.12],
        rnd() > 0.65 ? 0x8d8173 : 0x342623,
        [0.14, a, (rnd() - 0.5) * 0.26],
        6
      )
    }
    b.pole(
      [x * 2.11, -0.35, z * 2.11],
      [Math.sin(theta), 2.13 + 1.73 * rnd(), Math.cos(theta)],
      0.28,
      dark,
      0.095,
      8
    )
    if (j % 3 === 1) {
      b.oval(
        [x * 1.68, 0.11 + z * 0.4, z * 1.68],
        [0.83, 0.21 + 0.23 * rnd(), 0.723],
        0xd2dfee,
        [-0.17, a, 0.22],
        16
      )
      b.curved(
        [
          [x * 1.839, 0.39, z * 1.839],
          [x * 1.62, 0.82, z * 1.62],
          [x * 1.42, 1.46, z * 1.42]
        ],
        0.086,
        0xc8d8ed,
        7
      )
    }
    if (j % 6 !== 0) continue
    const h = 5.35 + j * 0.15,
      l = 3.4 + rnd() * 2
    b.curved(
      [
        [0, h + 0.7, 0],
        [x * 1.8, h, z * 1.8],
        [x * l, h + 0.67, z * l]
      ],
      0.216,
      dark
    )
    b.curved(
      [
        [0, h + 0.83, 0],
        [x * 1.8, h + 0.12, z * 1.8],
        [x * l, h + 0.81, z * l]
      ],
      0.192,
      snow
    )
    const end: XYZ = [x * l, h + 0.64, z * l]
    for (const side of [-1, 1]) {
      const dx = side * z,
        dz = -side * x
      const a: XYZ = [x * l * 0.73, h + 0.18, z * l * 0.73]
      const c: XYZ = [end[0] + dx * 0.86, end[1] + 0.43, end[2] + dz * 0.86]
      b.pole(a, c, 0.113, dark, 0.037, 7)
      b.oval(
        [x * l * 0.82 + 0.36 * dx, h + 0.61, z * l * 0.82 + 0.36 * dz],
        [1.04, 0.148, 0.298],
        0xe5ecf5,
        [0, -Math.atan2(z, x), 0.32],
        12
      )
    }
  }
  return b.geometry()
}

// The snow deck and its curved log fascia sample the same height as the skis.
// The uprights are outside both skiable lanes, clear of the downhill camera.
function birchCrown(echo: boolean) {
  const b = new Paint()
  const i = echo ? 4 : 0
  const at = (s: number, x: number, dy: number): XYZ => [
    centre(s, i) + x,
    (echo ? height(s, i) + 5.8 : canopyHeight(s)) + dy,
    -s
  ]
  if (!echo) {
    const cap = new T.PlaneGeometry(1, 1, 6, 88)
    const vertices = cap.getAttribute('position')
    for (let row = 0; row <= 88; row++)
      for (let j = 0; j <= 6; j++)
        vertices.setXYZ(row * 7 + j, ...at(382 - row, -6.2 + (j - 3) * 0.9, j && j !== 6 ? 0 : -0.07))
    cap.computeVertexNormals()
    b.add(cap, 0xf5fbff)
    for (const offset of [-8.6, -7.8, -7, -6.2, -5.4, -4.6, -3.8]) {
      const path = Array.from({ length: 45 }, (_, j) => at(294 + j * 2, offset, -0.64))
      b.curved(path, 0.426, 0xb38d6c, 9, 88)
      b.pole(at(294, offset, -0.64), at(293.94, offset, -0.64), 0.41, 0x956045, 0.41, 10)
      b.pole(at(294, offset, -0.64), at(293.93, offset, -0.64), 0.29, 0xdda970, 0.29, 10)
    }
    for (let j = 0; j < 6; j++) {
      const s = 265 + j * 3.9
      const x = centre(s, 0) - 7.52
      const h = surface(s, -7.52, 0)
      b.pole([x, h, -s], [x, h + 1.35, -s], 0.04, bark)
      b.box([x + 0.26, h + 1.19, -s], [0.54, 0.31, 0.045], j % 2 ? navy : vermilion, [0, -0.35, 0])
    }
    for (const edge of [-8.82, -3.58]) {
      const path = Array.from({ length: 45 }, (_, j) => at(294 + j * 2, edge, -0.14))
      b.curved(path, 0.22, 0xe3f3ff, 6, 88)
    }
    for (let s = 298; s <= 379; s += 11) {
      const base: XYZ = [centre(s, 0) - 10.1, surface(s, -10.1, 0) - 1.4, -s]
      const crook = at(s, -9.65, -1.9)
      b.pole(base, crook, 0.49, 0xe5d8bb, 0.35)
      b.pole(crook, at(s, -5.1, -0.65), 0.34, bark, 0.22)
      b.pole(crook, at(s, -10.9, 2.1), 0.35, 0xfff4d5, 0.17)
      b.pole(at(s, -10.52, 0.74), at(s + 1.9, -12.3, 2.16), 0.13, wood, 0.04)
      for (let j = 1; j < crook[1] - base[1]; j += 1.29) {
        const u = j / (crook[1] - base[1])
        b.box([base[0] + 0.45 * u, base[1] + j, -s + 0.39 - 0.12 * u], [0.48, 0.12, 0.11], bark)
      }
    }
  }
  for (const side of [-1, 1]) {
    if (!echo && side === 1) continue
    const x = side < 0 ? -9.02 : -3.38
    for (let j = 0; j <= 7; j++) {
      const s = 294 + 11 * j,
        a = at(s, x, -0.45),
        top = at(s, x, 2.18)
      b.pole(a, top, 0.06, echo ? amber : wood, 0.039)
      b.oval(top, [0.114, 0.095, 0.114], amber, undefined, 6)
      b.box(
        at(s + 0.49, x + side * 0.19, 1.72),
        [0.046, 0.64, 1.14],
        echo ? 0xeb6231 : j % 2 === Number(side > 0) ? vermilion : navy,
        [-0.15, -0.39 * side, 0]
      )
      if (j === 7 || echo) continue
      b.curved([at(s, x, 1.22), at(s + 5.5, x, 0.71), at(s + 11, x, 1.22)], 0.027, wood)
    }
  }
  return b.geometry()
}

// One batch of light pools, with each ring timed from the same crest as its bulb.
function snowReflections(glow: XYZ[]) {
  const points = new T.BufferGeometry()
  const places: number[] = []
  for (const [x, , z] of glow) {
    const offset = x - centre(-z, 2)
    if (Math.abs(offset) < 3 || Math.abs(offset) > 8) continue
    const px = Math.sign(offset) * 3.25
    places.push(centre(-z, 2) + px, surface(-z, px, 2) + 0.12, z)
  }
  points.setAttribute('position', new T.Float32BufferAttribute(places, 3))
  return new T.Points(
    points,
    new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      uniforms: { wave: { value: -1000 } },
      vertexShader: `uniform float wave; varying float age;
      void main(){
        age=(wave+position.z+7.)/29.;
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(3200./-v.z,1.,460.);
      }`,
      fragmentShader: `varying float age; void main(){
      float r=length((gl_PointCoord-.5)*vec2(1.,3.4));
      float a=smoothstep(0.,.18,age)*(1.-smoothstep(.32,1.,age));
      float ring=1.-smoothstep(.012,.06,abs(r-age*.46));
      gl_FragColor=vec4(1.,.61,.18,a*(.29*ring+.32*(1.-smoothstep(.03,.46,r))));
    }`
    })
  )
}

export function courseBuilder(paint: T.Material, map: T.Texture) {
  const trees = [spruce(0), spruce(1), spruce(2)],
    needles = woodlands(map)
  const cabin = [chalet(false), chalet(true)],
    car = gondola()
  const arch = goalArch(0xc33b24),
    trunk = oldPine()
  const opacity = { value: 0 }
  const treeBark = enamel(false, opacity),
    treeNeedles = woodlands(map, opacity)
  const trail = snowShader()
  const shade = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 p;varying float d;void main(){
     p=uv;d=length(cameraPosition-(modelMatrix*vec4(position,1.)).xyz);
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
    fragmentShader: `varying vec2 p;varying float d;void main(){
     float edge=abs(p.x-.5)*2.;
     float fall=1.-smoothstep(.55,1.,edge);
     gl_FragColor=vec4(.294,.422,.659,.29*fall*(1.-smoothstep(90.,182.,d)));
   }`
  })
  return function build(run: Run) {
    const stage = new T.Group(),
      i = run.index,
      finish = run.stage.length
    const own: T.BufferGeometry[] = [],
      instances: T.InstancedMesh[] = []
    const drifts = run.chase ? snowBanks(run, paint) : null
    if (drifts) stage.add(drifts.group)
    const track = ground(i, finish + 291)
    own.push(track)
    const piste = new T.Mesh(track, trail)
    stage.add(piste)
    const rnd = random(483 + section(i) * 79)
    const archway = new T.Mesh(arch, paint)
    const banner = run.racing ? raceBanner(i) : null
    if (banner) {
      archway.add(banner)
      own.push(banner.geometry)
    }
    archway.position.set(centre(finish, i), height(finish, i), -finish)
    if (!run.chase) {
      stage.add(archway)
      const ribbon = new Paint().box([0, 0, 0], [19.2, 0.018, 0.285], 0xd02b1a).draw(paint)
      ribbon.position.copy(archway.position)
      ribbon.position.y += 0.047
      stage.add(ribbon)
      own.push(ribbon.geometry)
    }
    if (run.last) {
      // Two little flags and an open arch on the left, well clear of the racing line.
      const gate = new Paint()
      for (const s of [472, 514]) {
        const x = centre(s, i) - 6.63, y = height(s, i)
        for (const side of [-1, 1]) {
          gate.pole([x + side * 1.72, y - 0.3, -s], [x + side * 1.72, y + 3.2, -s], 0.068, wood)
          gate.box([x + side * 1.72, y + 1.45, -s], [0.21, 2.6, 0.183], side < 0 ? navy : vermilion)
          gate.oval([x + side * 1.72, y + 3.16, -s], [0.15, 0.15, 0.15], amber)
        }
        for (let k = -3; k <= 3; k++) {
          const u = k * 0.46
          gate.add(new T.ConeGeometry(0.2, 0.67, 3).rotateZ(Math.PI).translate(x+u,y+2.48+u*u*.16,-s),
            [navy, snow, vermilion, 0xffbf28][k + 3 & 3])
        }
        gate.curved([ -1.72,-0.8,0,0.8,1.72 ].map(u=>[x+u,y+2.74+u*u*.14,-s]), 0.026, wood)
      }
      const mesh = gate.draw(paint)
      own.push(mesh.geometry)
      stage.add(mesh)
    }
    const glow: XYZ[] = []
    const { creek, bridge, cloud } = crossings[i]
    const surfaces: { mesh: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>; s: number }[] = []
    if (creek) surfaces.push({ mesh: stream(creek), s: creek.s })
    if (cloud !== undefined) surfaces.push({ mesh: cloudSea(cloud), s: cloud + 24 })
    for (const { mesh } of surfaces) {
      stage.add(mesh)
      own.push(mesh.geometry)
    }
    const train = i === 1 ? railway(paint) : null
    if (train) stage.add(train.group)
    const crownLight = { value: 1 }
    const canopy =
      i === 0 || (run.last && run.memories.canopy11)
        ? new T.Mesh(birchCrown(run.last), enamel(false, crownLight))
        : null
    if (canopy) {
      stage.add(canopy)
      own.push(canopy.geometry)
    }
    const inFlight = (s: number) => cliffs[i].some((lip) => s >= lip.s - 5 && s <= lip.s + lip.span + 6)
    const lamps = i === 2 ? nightJump.s : run.last ? memoryJumps[0].s : undefined
    const throughLights = (s: number) => lamps !== undefined && s > lamps - 32 && s < lamps + 46
    const betweenCabins = (s: number) => i === 1 && s > 601 && s < 731
    const branches: { s: number; side: number; limb: T.Mesh }[] = []
    const obstacle = run.chase ? new T.Mesh(trunk, treeBark) : null
    const crown = obstacle ? new T.InstancedMesh(trees[0], treeNeedles, 1) : null
    if (obstacle && crown) {
      crown.frustumCulled = false
      stage.add(obstacle, crown)
      instances.push(crown)
    }
    const chunks: { z: number; group: T.Group }[] = []
    for (let start = -65; start < finish + 171; start += 65) {
      const group = new T.Group(),
        b = new Paint(),
        shadeMarks = new Paint()
      const treesAt: T.Matrix4[][] = [[], [], []]
      const here = (s: number) => s >= start && s < start + 65
      function placeCabin(s: number, x: number, scale: number, turn: number, y: number, lit = true) {
        const house = new T.Mesh(cabin[lit ? 1 : 0], paint)
        house.position.set(centre(s, i) + x, y, -s)
        house.rotation.y = turn
        house.scale.setScalar(scale)
        group.add(house)
        if (lit) {
          house.updateMatrix()
          for (const dx of [-2.13, 0, 2.13]) {
            const spot = new T.Vector3(dx, 1.56, 2.65).applyMatrix4(house.matrix)
            glow.push([spot.x, spot.y, spot.z])
          }
        }
      }
      let hasShadow = false
      function plant(x: number, s: number, h: number, base?: number) {
        const y =
          height(s, i) +
          gorge(s, x, i) +
          Math.min(shoulder(s, x, i) * 0.58, 6) -
          0.066 +
          (run.chase ? ravine(s, x) : i === 1 ? bankHeight(s, x, i) : 0)
        const tr = new T.Matrix4().makeRotationY(rnd() * tau).scale(new T.Vector3(h, h, h))
        tr.setPosition(centre(s, i) + x, base ?? banks(s, x, i, y), -s)
        treesAt[Math.floor(rnd() * 3)].push(tr)
        if (x < -15.5 || x > -8.95 || inFlight(s)) return
        const shape = new T.PlaneGeometry(1, 1, 1, 20)
        const p = shape.getAttribute('position')
        for (let j = 0; j <= 20; j++) {
          const t = j / 20,
            d = s - t * (3 + h * 0.46)
          const a = x + h * (i === 2 ? 1.91 : 1.37) * t
          for (let k = 0; k < 2; k++) {
            const dx = a + (k - 0.5) * (1 - t * 0.89) * h * 0.41 * (j % 3 === 0 ? 0.66 : 1.09)
            p.setXYZ(2 * j + k, centre(d, i) + dx, height(d, i) + drift(dx) * 0.81 + 0.027, -d)
          }
        }
        shadeMarks.add(shape, 0xffffff)
        hasShadow = true
      }
      for (const side of [-1, 1]) {
        for (let k = 0; k < 21; k++) {
          const x = side * ((i === 2 ? 7.83 : 10.3) + rnd() ** 1.47 * (k > 7 ? 31 : 10))
          const s = start + rnd() * 64.9
          if (bridge && Math.abs(s - bridge.s) < 16 && Math.abs(x) < 28) continue
          if (i === 1 && Math.abs(s - railStation) < 6) continue
          if ((throughLights(s) || betweenCabins(s)) && Math.abs(x) < 18) continue
          if (
            inFlight(s) &&
            ((cloud !== undefined && Math.abs(s - cloud) < 55) ||
              Math.abs(x) < (i === 1 && s < 700 ? 21 : 15))
          )
            continue
          if (!run.chase && s > finish - 27 && s < finish + 48 && Math.abs(x) < 18) continue
          if (run.chase && side === 1 && s > 8 && s < 112 && Math.abs(x) < 21) continue
          if (i === 1 && Math.abs(x) < 18 && (Math.abs(s - 84) < 14 || Math.abs(s - 227) < 14)) continue
          if (i === 1 && Math.abs(x) < 16 && s > 282 && s < 479) continue
          if (i === 1 && Math.abs(s - 147) < 6 && Math.abs(x) < 17) continue
          const h = 4.7 + rnd() * 9.4
          // Keep the widest spruce (440 pixels from its axis) outside the
          // steering limit as the night run widens into the finish straight.
          const clearance = i === 2 ? halfWidth(s, i) + 0.52 + h * (440 / 930) : 0
          plant(side * Math.max(Math.abs(x), clearance), s, h)
        }
        if (run.chase || (run.last && start < 130)) continue
        for (let k = 0; k < 20; k++) {
          if (inFlight(start + 3.25 * k)) continue
          if (Math.sin((start + 3.25 * k) * 0.04 + side * 2.31) > 0.18 || i === 2)
            fence(
              b,
              (i === 2 ? 7.61 : i === 1 ? halfWidth(start + 3.25 * k, i) + 2.36 : 9.64) * side,
              start + 3.25 * k,
              i
            )
        }
        const s = start + (i === 2 && start === 195 ? 54 : 41)
        if (inFlight(s) || throughLights(s) || betweenCabins(s) || (i === 1 && s >= 282 && s <= 484)) continue
        if ((side < 0 && Math.abs(start) % 2 === 0) || i === 2 || s > finish - 65 || s === 41) {
          const x = side * (i === 2 ? 11.85 + rnd() * 0.82 : 13.9 + rnd() * 4.9)
          placeCabin(s, x, 0.85 + rnd() * 0.48, 0.49 * side, height(s, i) + (i === 2 ? 1.13 : 2.45), i !== 0)
        }
      }
      if (i === 1) {
        // A single snowy spur divides the fast bank from the high jump.
        if (start <= 314 && start + 65 > 314) signpost(b, 314)
        for (let s = 319; s < 443; s += 5) {
          if (s < start || s >= start + 65) continue
          const span = divider(s)
          const pineX = (rnd() - 0.5) * span * 0.74
          const tree = forkPines.find((tree) => tree.s === s)
          const hTree = (4.7 + 6.6 * rnd()) * Math.sqrt(island(s))
          plant(tree?.x ?? pineX, s, tree ? 5.3 : hTree)
          if (rnd() < 0.41) continue
          const x = span * (rnd() < 0.5 ? -0.52 : 0.52)
          const h = height(s, i) + bankHeight(s, x, i)
          b.oval([centre(s, i) + x, h - 0.55, -s], [1.23, 0.79, 1.83], 0x53617a, [0.15, rnd(), 0.1], 9)
          b.oval([centre(s, i) + x, h + 0.04, -s], [1.26, 0.45, 1.79], snow, [0.23, 0, -x * 0.09], 13)
        }
        for (const lip of sunsetJumps) {
          if (!here(lip.s) || lip.radius > 12) continue
          for (const side of [-1, 1]) {
            for (let k = 0; k < 12; k++) {
              const s = lip.s - k,
                x = lip.x + side * (lip.radius - 0.31)
              // The exit from the prank crosses this edge. Seat the snow on
              // the actual falloff so it can't hide a skier taking the side line.
              const rise = lip === sunsetJumps[1] ? kicker(s, x, i) : lip.height * (1 - k / lip.runup) ** 2
              const y = height(s, i) + rise
              const r = 1 - k / 14
              b.oval(
                [centre(s, i) + x, y - 0.62 * r, -s],
                [0.67, 1.011 * r, 1.2],
                0xcfe5f3,
                [0.18, side * 0.062, 0.15],
                9
              )
              b.oval(
                [centre(s, i) + x, y + 0.212 * r, -s],
                [0.57, 0.224 * r, 1.13],
                snow,
                [0.13, side * 0.01, 0.14],
                8
              )
            }
          }
        }
      }
      if (i === 2) {
        for (const s of nightPosts) if (s >= start && s < start + 65) trailLights(b, s, glow)
        for (const log of timber)
          if (log.s >= start && log.s < start + 65) {
            const branch = new Paint()
            cedarBough(branch, log.s, log.side, log.tip)
            const x = centre(log.s, 2) + log.tip + log.side * 0.24,
              y = height(log.s, 2) + 0.93
            branch.oval([x, y, -log.s], [0.128, 0.16, 0.143], amber, undefined, 9)
            const anchor = new T.Vector3(
              centre(log.s, 2) + log.tip + 6.36 * log.side,
              height(log.s, 2) + 1.67,
              -log.s
            )
            const limb = branch.draw(paint)
            limb.geometry.translate(-anchor.x, -anchor.y, -anchor.z)
            limb.position.copy(anchor)
            group.add(limb)
            own.push(limb.geometry)
            branches.push({ s: log.s, side: log.side, limb })
          }
      }
      if (run.chase && start < 117 && start >= 0) {
        for (let k = 0; k < 15; k++) {
          const s = start + 4.25 * k
          if (s > 113) break
          plant(12.4 + rnd() * 13, s, 4 + rnd() * 6)
        }
        for (let k = 0; k < 14; k++) {
          const s = start + k * 4.65,
            x = -12.1 - rnd() * 2.89
          if (s > 113) continue
          const y = height(s, i) + ravine(s, x)
          const stone = 1.65 + rnd() * 1.1
          b.oval(
            [centre(s, i) + x, y - 0.43, -s],
            [stone, stone * 1.33, stone * 1.52],
            k % 2 ? 0x5c687e : 0x69778b,
            [0.51 + rnd() * 0.43, 0.33, 0.61],
            8
          )
          b.oval(
            [centre(s, i) + x - 0.26, y + stone * 0.9, -s],
            [stone * 1.12, 0.77, stone * 1.41],
            0xe3ebfb,
            [0.11, 0.19, -0.36],
            8
          )
          if (k % 2 === 0) plant(x - 0.45, s + 0.16, 6 + rnd() * 4)
        }
      }
      if (!run.chase && start < finish + 11 && finish + 11 <= start + 65) {
        plant(-9.33, finish + 11, 17.9)
        pine(b, finish + 11, i)
      }
      if (i === 2 && start >= 0 && start < finish - 32) {
        for (const offset of start === 0 ? [19] : start === 195 ? [19, 38, 54] : [19, 38]) {
          const s = start + offset
          if (s < finish - 10 && !throughLights(s)) festoon(b, s, i, glow)
        }
      }
      // The same chain of lights and pair of warm windows open the last run.
      if (lamps !== undefined && here(lamps)) {
        villageLights(b, lamps, i, glow)
        for (const side of [-1, 1]) {
          const s = lamps + 14 + side * 3
          placeCabin(
            s,
            side * (run.last ? 15.1 : 12.7),
            1.03,
            side * 0.35,
            height(s, i) + (run.last ? 2.27 : 1.54)
          )
          plant(side * 11.6, lamps - 4, 8.6)
          plant(side * 13.6, lamps + 27, 10.1)
        }
      }
      // Keep the chimney, eaves and warm windows outside the full playable width.
      if (i === 1)
        for (const lip of sunsetJumps) {
          if (!betweenCabins(lip.s) || !here(lip.s)) continue
          for (const side of [-1, 1]) {
            const s = lip.s + 18 + side * 4
            placeCabin(s, side * 16, 1.15, side * 0.31, height(s, i) + 3.05)
            plant(side * 13.7, lip.s + 6, 8.2)
            plant(side * 15.5, lip.s + 31, 10.4)
          }
        }
      if (creek && here(creek.s)) {
        const creekLevel = creek.y
        const stones = random(17)
        for (const side of [-1, 1]) {
          for (let j = 0; j < 29; j++) {
            const x = (j - 14) * 1.47 + stones() - 0.5
            const z = -creek.s + creekBend(x) + side * (2.62 + stones() * 1.55)
            const size = 0.33 + stones() * 1.02
            b.oval(
              [x + creek.x, creekLevel - 0.19, z],
              [size * 1.35, size * 0.61, size],
              0x405671,
              [0, stones(), 0.19],
              9
            )
            b.oval(
              [x + creek.x, creekLevel + size * 0.33, z + side * 0.43],
              [size * 1.24, size * 0.32, size],
              snow,
              [0, stones(), 0.1],
              11
            )
            if (Math.abs(x) > 9 && stones() > 0.41) plant(x, -z - side * 1.85, 2.3 + 2.8 * stones())
          }
          for (let j = 0; j < 4; j++) {
            const x = side * (1.4 + 1.6 * j + stones() * 0.7)
            const z = -creek.s + creekBend(x) - side * (0.7 + stones())
            const size = 0.5 + stones()
            b.oval([x + creek.x, creekLevel - 0.04, z], [0.37 * size, 0.21, 0.28 * size], slate)
            b.oval([x + creek.x, creekLevel + 0.13, z], [0.32 * size, 0.118, 0.24 * size], snow)
          }
        }
      }
      if (i === 1 && here(147)) footbridge(b, 147, i)
      if (i === 1 && here(railStation)) {
        for (const side of [-1, 1]) {
          for (const [offset, x, h] of [
            [-12, 23, 7],
            [-10, 19, 5],
            [-7, 27, 6],
            [8, 18, 8],
            [10, 27, 9],
            [14, 22, 11]
          ])
            plant(side * x, railStation + offset, h)
          // The four trees grow from the stone cap and drift over each portal.
          for (const [offset, x, h, rise] of [
            [-1.8, 25.4, 6.5, 6.25],
            [2.5, 27.4, 9.1, 6.4],
            [-2.1, 29.1, 8.2, 6.9],
            [0.7, 33, 10.8, 9]
          ]) {
            const s = railStation + offset
            plant(centre(railStation, i) + side * x - centre(s, i), s, h, railDeck + rise)
          }
        }
      }
      if (bridge && here(bridge.s)) {
        const bridgeDeck = bridge.y
        footbridge(b, bridge.s, i, bridgeDeck)
        for (const side of [-1, 1]) {
          for (const [x, offset, h] of [
            [14, -11, 7.8],
            [21, -12, 5.6],
            [15.5, 9, 6.2],
            [13, 15, 7.8],
            [11, 24, 5.2],
            [14, 24, 7.1],
            [17, 21, 9.1],
            [20, 14, 9],
            [24, 11, 10.2]
          ]) {
            plant(side * x, bridge.s + offset + (side > 0 ? 0 : 0.86), h)
          }
          for (const x of [side * 6.8, side * 14.3]) {
            const glint: XYZ = [bridge.x + x, bridgeDeck + 1.74, -bridge.s + 1.72]
            b.box(glint, [0.35, 0.53, 0.35], amber)
            b.box([glint[0], glint[1] + 0.28, glint[2]], [0.47, 0.1, 0.47], slate)
            glow.push([glint[0], glint[1], glint[2] + 0.12])
          }
          for (let k = 0; k < 4; k++) {
            const x = bridge.x + side * (16 + k * 2.8)
            b.pole(
              [x, bridgeDeck - 0.67, -bridge.s - 2.04],
              [x, bridgeDeck + 1.42, -bridge.s - 2.04],
              0.097,
              wood
            )
            if (k < 3)
              b.pole(
                [x, bridgeDeck + 1, -bridge.s - 2.04],
                [x + side * 2.8, bridgeDeck + 1, -bridge.s - 2.04],
                0.078,
                wood
              )
          }
        }
        if (i === 1)
          for (const [x, offset, scale] of [
            [-8.6, -8, 1.2],
            [8.6, 6.4, 1.08],
            [-9.65, 8, 0.98],
            [-20, 4, 1.05],
            [22, -4, 1.34]
          ]) {
            const s = bridge.s + offset
            placeCabin(
              s,
              x,
              scale,
              Math.sign(x) * -0.38,
              banks(s, x, i, height(s, i) + gorge(s, x, i)) + 0.38
            )
          }
      }
      treesAt.forEach((points, n) => {
        const batch = new T.InstancedMesh(trees[n], needles, points.length)
        points.forEach((m, k) => batch.setMatrixAt(k, m))
        group.add(batch)
        instances.push(batch)
      })
      const rails = b.geometry()
      if (rails.getAttribute('position').count) group.add(new T.Mesh(rails, paint))
      own.push(rails)
      if (hasShadow) {
        const g = shadeMarks.geometry()
        // One UV across each projected branch, shared by all the shadow strips.
        const uv = new Float32Array(g.getAttribute('position').count * 2)
        for (let k = 0; k < uv.length / 2; k++) uv[k * 2] = k % 2
        g.setAttribute('uv', new T.BufferAttribute(uv, 2))
        group.add(new T.Mesh(g, shade))
        own.push(g)
      }
      chunks.push({ z: start + 32, group })
      stage.add(group)
    }
    const bulbs = glow.length ? lanternLight(glow) : null
    const reflections = i === 2 ? snowReflections(glow) : null
    if (reflections) {
      stage.add(reflections)
      own.push(reflections.geometry)
    }
    if (bulbs) {
      stage.add(bulbs)
      own.push(bulbs.geometry)
    }
    const lifts: { x: number; s: number; pos: number; car: T.Mesh }[] = []
    if (!run.chase) {
      const hardware = new Paint()
      for (
        let k = i === 1 ? 84 : run.last ? 289 : 69;
        k < finish - 40;
        k += i === 1 ? 143 : run.last ? 151 : 220
      ) {
        if (inFlight(k) || betweenCabins(k) || throughLights(k)) continue
        if ((creek && Math.abs(k - creek.s) < 61) || (cloud !== undefined && Math.abs(k - cloud) < 86))
          continue
        const x = centre(k, i),
          y = height(k, i) + 11.65
        for (const l of [-1, 1]) {
          const rope = (u: number): XYZ => [x + u, y + 0.00194 * u * u - u * 0.058 + l * 1.21, -k + u * 0.269]
          hardware.curved([rope(-86), rope(-42), rope(0), rope(42), rope(86)], 0.053, slate)
          for (const sign of [-1, 1]) {
            const a = rope(sign * 18)
            hardware.pole([a[0], a[1] - 17, a[2]], a, 0.23, slate)
          }
          for (let m = 0; m < 4; m++) {
            const gond = new T.Mesh(car, paint)
            lifts.push({ x, s: k, pos: m * 21 + (l === 1 ? 6 : -4), car: gond })
            gond.userData.side = l
            gond.rotation.y = 0.263
            stage.add(gond)
          }
        }
      }
      const g = hardware.geometry()
      own.push(g)
      stage.add(new T.Mesh(g, paint))
    }
    const pennants = new Paint()
    if (!run.chase) {
      // Keep the pennants beyond the gate when the camera rises for the last pass.
      for (const s of run.last ? [finish + 21] : [22, finish - 17]) {
        const x = centre(s, i),
          y = height(s, i) + 5.26
        for (let k = -1; k < 2; k += 2)
          pennants.pole([x + k * 10, y - 5.2, -s], [x + k * 10, y + 1.22, -s], 0.078, wood)
        pennants.curved(
          [
            [-10, 0.98],
            [-5, 0.32],
            [0, 0.13],
            [5, 0.32],
            [10, 0.98]
          ].map(([v, h]) => [x + v, y + h, -s]),
          0.024,
          wood
        )
        for (let j = -12; j <= 12; j++) {
          const u = j * 0.789
          pennants.add(
            new T.ConeGeometry(0.281, 0.56, 3)
              .rotateZ(Math.PI)
              .translate(x + u, y - 0.17 + u * u * 0.00863, -s),
            [vermilion, navy, 0xffb829, snow][(j + 12) % 4]
          )
        }
      }
      const g = pennants.geometry()
      own.push(g)
      stage.add(new T.Mesh(g, paint))
    }
    return {
      stage,
      update() {
        const t = run.time
        drifts?.update()
        if (bulbs) bulbs.material.uniforms.shared.value = run.lanterns
        if (bulbs && reflections) {
          const wave = run.forestS + (t - run.forestAt) * 69
          bulbs.material.uniforms.rider.value = run.blue.s
          bulbs.material.uniforms.wave.value = reflections.material.uniforms.wave.value = wave
          reflections.visible = t - run.forestAt < 1.28
        }
        if (canopy) {
          const s = run.blue.s
          crownLight.value = run.last
            ? run.remember
              ? 0.67 * smooth(s, 271, 295) * (1 - smooth(s, 357, 380))
              : 0
            : smooth(s, 136, 181) * (1 - smooth(s, 400, 433))
          canopy.visible = crownLight.value > 0
        }
        train?.update(t, run.blue.s, run.relay.flight, run.mistReady)
        for (const { mesh, s } of surfaces) {
          mesh.material.uniforms.time.value = t
          if (run.last) {
            const u = mesh.material.uniforms
            if (u.sunset) u.sunset.value = Number(run.remember && !!run.memories.trainMist24)
            if (u.duet) u.duet.value = Number(run.remember && !!run.memories.waterSync61)
          }
          mesh.visible = Math.abs(run.blue.s - s) < 145
        }
        for (const { s, side, limb } of branches) {
          const pressure =
            run.branchHit === s
              ? smooth(run.blue.s - s, -1.32, 0.24) * (1 - smooth(run.blue.s - s, 3, 11))
              : 0
          limb.rotation.set(0, -side * 0.24 * pressure, side * 0.17 * pressure)
        }
        // Keep the slope moving at 11 m/s even if the player waits to grab.
        if (run.chase) {
          const lap = downhill.period
          const shift = Math.floor(run.blue.s / lap) * lap
          piste.position.set(0, downhill.grade * shift, -shift)
          for (const c of chunks) {
            const offset = Math.round((run.blue.s - c.z) / (2 * lap)) * 2 * lap
            c.group.position.set(0, downhill.grade * offset, -offset)
          }
        }
        for (const c of chunks) c.group.visible = Math.abs(c.z - c.group.position.z - run.blue.s) < 237
        if (obstacle && crown) {
          const s = run.obstacleTreeS
          if (obstacle.position.z !== -s) {
            obstacle.position.set(centre(s, i), height(s, i), -s)
            crown.setMatrixAt(
              0,
              new T.Matrix4().makeScale(34, 34, 34).setPosition(centre(s, i), height(s, i) + 4.95, -s)
            )
            crown.instanceMatrix.needsUpdate = true
          }
          opacity.value = run.treeVisibility
          obstacle.visible = crown.visible = opacity.value > 0
        }
        for (const l of lifts) {
          const d = l.car.userData.side
          const u = ((((l.pos + t * 2.79 * d) % 84) + 84) % 84) - 42
          l.car.position.set(
            l.x + u,
            height(l.s, i) + 8.85 + 0.00194 * u * u - u * 0.058 + d * 1.21,
            -l.s + u * 0.269
          )
          l.car.visible = Math.abs(l.s - run.blue.s) < 190
        }
      },
      dispose() {
        drifts?.dispose()
        train?.dispose()
        reflections?.material.dispose()
        canopy?.material.dispose()
        for (const { mesh } of surfaces) mesh.material.dispose()
        bulbs?.material.dispose()
        banner?.material.map!.dispose()
        banner?.material.dispose()
        for (const g of own) g.dispose()
        for (const b of instances) b.dispose()
      }
    }
  }
}

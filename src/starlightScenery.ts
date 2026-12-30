import * as T from 'three'
import { clamp, mix, smooth } from './course'
import { noise, Paint, tau, treeFade, type XYZ } from './paint'
import { starlightSet } from './starlightSet'
import { campfire } from './campfire'
import { paperLights } from './lanterns'
import { cliffViews } from './cliffViews'
import type { summitView } from './sunrise'
import { alpineRange } from './alpineRange'
import { canyonRail } from './canyonRail'
import type { MeadowPlay } from './meadowPlay'
import {
  baseHeight,
  breakaway,
  aurora,
  lake,
  slopeOffsets,
  slopeStep,
  forestGate,
  skyways,
  starlightCliffs,
  iceCave,
  buildSceneryLayout,
  railHeight,
  courseLength,
  finishLine,
  groundY,
  lakeIceAt,
  trackCenter,
  trackHalf,
  trainCrossing
} from './starlightCourse'

const white = 0xfffafa,
  cream = 0xffedbc,
  amber = 0xffcb52,
  trim = 0x633c32,
  wood = 0x6b3e2e

function windowPane(p: Paint, x: number, y: number, z: number, w: number, h: number) {
  p.box([x, y, z], [w + 0.26, h + 0.26, 0.12], trim)
  p.box([x, y, z + 0.08], [w, h, 0.09], amber)
  p.box([x, y, z + 0.15], [0.075, h, 0.08], trim)
  p.box([x, y + 0.1, z + 0.15], [w, 0.08, 0.08], trim)
}

function lodgeMesh(w: number, d: number, h: number, color: number, mat: T.Material) {
  const p = new Paint()
  p.box([0, h / 2 - 0.4, 0], [w, h + 1, d], color)
  p.box([0, 0.3, 0], [w + 0.24, 1.5, d + 0.2], 0x766660)
  for (const sign of [-1, 1]) {
    const rise = Math.atan(0.65) * -sign
    p.box([w * 0.25 * sign, h + w * 0.155, 0], [w * 0.62 + 0.78, 0.35, d + 1.25], 0x4b3640, [0, 0, rise])
    p.box([w * 0.25 * sign, h + w * 0.155 + 0.34, 0], [w * 0.62 + 0.94, 0.45, d + 1.45], white, [0, 0, rise])
    windowPane(p, sign * w * 0.28, h * 0.58, d / 2 + 0.08, w * 0.19, h * 0.28)
    for (const z of [-0.25, 0.25]) {
      p.box([sign * w * 0.51, h * 0.56, z * d], [0.13, h * 0.3, d * 0.19], amber)
    }
  }
  p.box([w * 0.24, h + w * 0.26, 0], [0.8, 2.4, 1], 0x774f47)
  p.box([w * 0.24, h + w * 0.26 + 1.22, 0], [1.02, 0.26, 1.22], white)
  return p.draw(mat)
}

export function snowmanMesh(mat: T.Material) {
  const p = new Paint()
  p.oval([0, 0.52, 0], [0.68, 0.68, 0.68], 0xf7faff)
  p.oval([0, 1.35, 0], [0.5, 0.52, 0.5], 0xfaf9f1)
  p.oval([0, 1.98, 0], [0.39, 0.39, 0.39], 0xfff9ee)
  for (const side of [-1, 1]) {
    p.oval([0.16 * side, 2.05, 0.35], [0.05, 0.06, 0.04], 0x342b25)
    p.pole([0.38 * side, 1.42, 0], [0.96 * side, 1.7, 0], 0.046, 0x745345, 0.025)
  }
  p.pole([0, 1.96, 0.35], [0.06, 1.93, 0.74], 0.07, 0xff821e, 0.012)
  p.oval([0, 1.7, 0], [0.43, 0.11, 0.43], 0xd4341f)
  p.pole([0, 2.24, 0], [0, 2.75, 0], 0.31, 0x223244, 0.36, 14)
  p.pole([0, 2.28, 0], [0, 2.41, 0], 0.34, 0xffcd62, 0.35, 14)
  return p.draw(mat)
}

function clockMesh(mat: T.Material) {
  const p = new Paint()
  p.box([0, 5.2, 0], [5.8, 12, 5.8], 0x8b4540)
  p.box([0, 1.3, 0], [6.2, 3.4, 6.2], 0xa59884)
  for (const lv of [3.2, 10.6, 13.8]) {
    p.box([0, lv, 0], [6.6, 0.48, 6.6], trim)
    p.box([0, lv + 0.32, 0], [6.9, 0.24, 6.9], white)
  }
  for (const s of [-1, 1]) {
    p.pole([0, 7.3, 2.9 * s], [0, 7.3, 3.12 * s], 2.1, trim, 2.1, 24)
    p.pole([0, 7.3, 3.12 * s], [0, 7.3, 3.2 * s], 1.85, cream, 1.85, 24)
    p.pole([0, 7.3, 3.24 * s], [1.1 * s, 8.0, 3.24 * s], 0.09, 0x393740)
    p.pole([0, 7.3, 3.24 * s], [-0.7 * s, 8.05, 3.24 * s], 0.1, 0x393740)
  }
  for (const sign of [-1, 1]) {
    for (const side of [-1, 1]) {
      const x = side * 2.59
      p.box([x, 6.7, sign * 2.96], [0.24, 12.85, 0.18], 0xe4b98b)
      p.box([x, 12.2, sign * 3.01], [0.78, 1.36, 0.13], amber)
    }
    for (let k = 0; k < 12; k++) {
      const a = (k * tau) / 12
      p.box([1.51 * Math.cos(a), 7.3 + 1.51 * Math.sin(a), sign * 3.23], [0.23, 0.1, 0.07], trim, [0, 0, a])
    }
  }
  p.pole([0, 20, 0], [0, 23.6, 0], 0.115, trim)
  p.oval([0, 21.9, 0], [0.46, 0.46, 0.46], amber)
  p.box([1.2, 23, 0], [2.3, 1.12, 0.1], 0xce3a24)
  p.add(new T.ConeGeometry(5.2, 7.4, 4).rotateY(Math.PI / 4).translate(0, 17.8, 0), 0x483735)
  p.add(new T.ConeGeometry(5.1, 7.2, 4).rotateY(Math.PI / 4).translate(0, 18.1, 0), white)
  return p.draw(mat)
}

function balloonMesh(color: number, mat: T.Material) {
  const p = new Paint()
  for (let i = 0; i < 12; i++) {
    const g = new T.SphereGeometry(1, 5, 14, (i * tau) / 12, tau / 12, 0, 2.94)
    const pos = g.getAttribute('position')
    for (let j = 0; j < pos.count; j++) {
      const r = (1 + 0.28 * pos.getY(j)) * (1 + 0.04 * Math.sin(Math.PI * g.getAttribute('uv').getX(j)))
      pos.setXYZ(j, pos.getX(j) * r, pos.getY(j) * 1.25, pos.getZ(j) * r)
    }
    g.computeVertexNormals()
    p.add(g, i % 2 ? color : 0xffefbe)
  }
  p.pole([0, -1.65, 0], [0, -1.44, 0], 0.12, 0x67432b, 0.15)
  p.oval([0, -1.3, 0], [0.06, 0.11, 0.07], 0xffcd4c)
  return p.draw(mat)
}

// Share the real wire heights with the diffuse light baked into the snow.
// The spans over the high route have a wider, fainter pool.
const wires: { s: number; ceiling: number }[] = []
for (let s = aurora.start + 45; s <= iceCave.start - 17; s += 46) {
  const high = s > skyways[2].start - 72 && s < skyways[2].end + 44
  wires.push({ s, ceiling: high ? 26 : 8.5 })
}

function buildSlopeFloor(scene: T.Scene, light: T.Vector4) {
  const mat = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, hearth: { value: light }, boots: { value: new T.Vector4() } },
    vertexShader: `
      attribute float ice, offset;
      varying float lane;
      attribute vec2 aurora;
      varying vec3 v, N;
      varying float vIce, vAurora, spill;
      void main(){
        lane=offset; v = position; N = normal; vIce = ice; vAurora = aurora.x; spill=aurora.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
      }`,
    fragmentShader: `
      varying vec3 v, N;
      varying float vIce, vAurora, spill;
      uniform float time; varying float lane;
      uniform vec4 hearth,boots;
      ${noise}
      float shadow(vec2 rel,vec2 foot){
        vec2 dir=foot-hearth.xz;
        float u=dot(rel,dir)/dot(dir,dir);
        float across=length(rel-u*dir);
        return smoothstep(.97,1.09,u)*(1.-smoothstep(1.19,1.96,u))
          *(1.-smoothstep(.18,.48+.67*max(0.,u-1.),across));
      }
      void main(){
        if(v.z< -${breakaway.start}. && v.z> -${breakaway.end}. && abs(lane)<15.44)discard;
        vec2 p = v.xz;
        float grain = brush(p * vec2(22., 22.));
        float clouds = brush(p * .045 + .14 * brush(p * .28));
        float ripple = brush(p * vec2(.26, .88) + .2 * clouds);
        float sun = dot(normalize(N), normalize(vec3(-.72, .65, -.38)));
        vec3 snow = mix(vec3(1., .988, .96), vec3(.55, .72, .95), clamp(.42 * clouds + .18 * ripple + .45 - .54 * sun, 0., 1.));
        snow += .052 * (grain - .46) + smoothstep(.915, .992, grain) * vec3(.45, .42, .36);
        if (v.z > -163.) {
          float m=1.-smoothstep(66.,163.,-v.z);
          float drift=brush(vec2(.16*p.y+.061*p.x,.48*p.y-.47*p.x)+.87*clouds);
          float shade=smoothstep(.41,.75,.58*clouds+.29*drift+.14*ripple+.19*abs(lane)/16.);
          float strip=.21*p.x+.36*p.y;
          float pine=brush(vec2(strip+.32*drift,.051*p.x));
          shade+=.60*smoothstep(.43,.77,pine+.13*drift-.02*lane);
          vec3 powder=mix(vec3(1.,.914,.884),vec3(.635,.684,.899),min(shade,1.));
          powder+=.088*(grain-.45)+.064*(ripple-.5);
          snow=mix(snow,powder,m*.86);
        }
        if (vIce > .01) {
          float streak = brush(p * vec2(1.7, 10.) + .8 * ripple);
          vec3 iceC = mix(vec3(.13, .46, .72), vec3(.58, .86, 1.), .45 * clouds + .22 * streak + .2 * ripple);
          float shine = pow(1. - max(.02, dot(normalize(cameraPosition - v), vec3(0., 1., 0.))), 3.5);
          iceC += shine * vec3(.22, .15, .08) + .18 * smoothstep(.78, .98, streak);
          // The far bank and a scattering of stars stretch across the ice.
          vec3 viewDir=normalize(cameraPosition-v);
          vec2 mirror=reflect(-viewDir,vec3(0.,1.,0.)).xy*vec2(62.,46.);
          float glitter=hash(floor(mirror));
          float star=smoothstep(.93,.995,glitter)*(1.-smoothstep(.024,.19,length(fract(mirror)-.5)));
          vec2 crystal=p*vec2(.34,.22)+.4*clouds;
          float seam=abs(fract(crystal.x+.21*sin(crystal.y*3.)+.3*brush(crystal))-.5);
          iceC+=vec3(.28,.65,.89)*(.26*(1.-smoothstep(.0,.017,seam))+star);
          snow = mix(snow, iceC, vIce);
        }
        if (vAurora > .01) {
          float shimmer = .5 + .5 * sin(p.y * .06 + time * 1.1 + p.x * .08);
          snow += vAurora * mix(vec3(.02, .14, .11), vec3(.08, .05, .14), shimmer) * .55;
        }
        float warmth=0.;
        if(hearth.w>0.){
          vec2 rel=p-hearth.xz;
          float d2=dot(rel,rel);
          float flicker=hearth.w*(.95+.1*ripple);
          warmth=min(1.,flicker*(1.-smoothstep(22.,132.,d2))/(1.+.045*d2));
          float shade=max(shadow(rel,boots.xy),shadow(rel,boots.zw));
          warmth*=1.-shade*.89;
          float soot=1.-smoothstep(1.7,6.2,d2);
          snow=mix(snow,vec3(1.19,.76,.34)+.16*(grain-.5),warmth*.96);
          snow=mix(snow,vec3(.23,.12,.081),soot*.96);
          snow*=1.-.21*shade*(1.-smoothstep(121.,289.,d2));
        }
        snow+=vec3(.18,.054,-.09)*spill;
        gl_FragColor = vec4(haze(snow, v), 1. - warmth*.79 - spill*.18);
      }`
  })

  // Build modular 100m chunks past both ends of the piste so geometry stays crisp & fast.
  const cols = slopeOffsets.length
  const chunkRows = 40 // 100m per chunk
  for (let startS = -40; startS < courseLength + 40; startS += chunkRows * slopeStep) {
    const rows = Array.from({ length: chunkRows + 1 }, (_, i) => startS + i * slopeStep)
    // Place a row exactly at each lip. Otherwise the last triangle of
    // the approach clips across the vertical drop before the skis take off.
    for (const cliff of starlightCliffs) {
      for (let d = -1; d <= 6; d += 0.5) {
        const s = cliff.s + d
        if (s > startS && s < startS + chunkRows * slopeStep && !rows.includes(s)) rows.push(s)
      }
    }
    rows.sort((a, b) => a - b)
    const g = new T.PlaneGeometry(1, 1, cols - 1, rows.length - 1)
    const pos = g.getAttribute('position')
    const offset = new T.BufferAttribute(new Float32Array(pos.count), 1)
    const ice = new T.BufferAttribute(new Float32Array(pos.count), 1)
    const veil = new T.BufferAttribute(new Float32Array(pos.count * 2), 2)
    for (let r = 0; r < rows.length; r++) {
      const s = rows[r]
      const cx = trackCenter(s)
      const au =
        smooth(s, aurora.start, aurora.start + 110) * (1 - smooth(s, aurora.end + 42, finishLine + 20))
      let pool = 0
      for (const wire of wires) {
        const distance = Math.abs(wire.s - s)
        if (distance < wire.ceiling * 1.6)
          pool += (8.5 / wire.ceiling) ** 2 * Math.exp(-2.2 * (distance / wire.ceiling) ** 2)
      }
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c
        const off = slopeOffsets[c]
        const x = cx + off
        pos.setXYZ(idx, x, groundY(s, x), -s)
        offset.setX(idx, off)
        ice.setX(idx, lakeIceAt(s, off))
        veil.setXY(idx, au * (1 - smooth(Math.abs(off), 16, 26)), pool * (1 - smooth(Math.abs(off), 6, 21)))
      }
    }
    const indices = g.getIndex()!
    for (let i = 0; i < indices.count; i += 3) {
      const t = indices.getX(i)
      indices.setX(i, indices.getX(i + 1))
      indices.setX(i + 1, t)
    }
    g.setAttribute('offset', offset)
    g.setAttribute('ice', ice)
    g.setAttribute('aurora', veil)
    g.computeVertexNormals()
    scene.add(new T.Mesh(g, mat))
  }
  scene.add(new T.Mesh(tunnelBank(), mat))
  return (t: number, m: MeadowPlay) => {
    mat.uniforms.boots.value.set(m.chuan.x, m.chuan.z, m.xiao.x, m.xiao.z)
    mat.uniforms.time.value = t
  }
}

export function buildSkyDome(scene: T.Scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(870, 40, 22),
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
      uniforms: {
        time: { value: 0 },
        night: { value: 0 },
        veil: { value: 0 },
        wonder: { value: 0 },
        winter: { value: 0 },
        meteor: { value: -1 },
        shower: { value: 0 },
        duet: { value: 0 }
      },
      vertexShader: `varying vec3 dir; void main(){ dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        varying vec3 dir; uniform float time, night, veil, meteor,wonder,winter,shower,duet;
        ${noise}
        void main(){
          vec3 d = normalize(dir); float h = d.y;
          float a = atan(d.x, -d.z);
          float horizon = smoothstep(-.07, .12, h);
          vec2 uv = vec2(a, h);
          float w = brush(uv * vec2(3., 11.) + time * .022);
          vec3 dark = mix(vec3(.26, .4, .66), vec3(.025, .055, .21), smoothstep(-.1, .32, h));
          vec2 field = uv * 72.;
          float dim = hash(floor(field));
          vec2 star = fract(field) - .18 - .62 * vec2(dim, hash(floor(field) + 7.));
          dark += smoothstep(.91, 1., dim) * (1. - smoothstep(.012, .11, length(star))) * vec3(.9, 1., 1.);
          float line = h - .14 - .06 * sin(5. * a + time * .28) - .10 * sin(2. * a - time * .18) - .1 * w;
          float arc = exp(-abs(line) * 9.5) * smoothstep(-.05, .03, line);
          float beams = (.35 + .65 * brush(vec2(115. * a + time * .8 + h * 7., h * .8))) * (.15 + .85 * veil);
          dark += vec3(.09,1.3,.82)*arc*beams*(.22+.78*smoothstep(.03,.39,wonder));
          float twin = line - .17 + .07 * sin(a * 4. + time * .2);
          dark += vec3(.52,.36,1.15)*exp(-abs(twin)*11.)*beams*smoothstep(-.014,.034,twin)*smoothstep(.18,.67,wonder);
          float rose=line-.32+.08*sin(a*5.+time*.3+.71);
          dark+=mix(vec3(1.,.3,.54),vec3(1.,.74,.24),w)*exp(-abs(rose)*9.)*beams*smoothstep(.52,1.,wonder);
          if(duet>.001){
            // Two crossing silk ribbons lengthen with each exchange.
            float span=(1.-smoothstep(duet*.89,duet*1.21,abs(a)))*smoothstep(.0,.22,duet);
            float ridge=.15+.042*cos(a*4.+time*.23);
            float braid=.063*sin(a*5.+time*.33);
            float shimmer=.49+.51*beams;
            dark+=span*shimmer*(vec3(.1,.51,1.4)*exp(-abs(h-ridge-braid)*53.)
                           +vec3(1.45,.46,.07)*exp(-abs(h-ridge+braid)*53.));
          }
          if(winter>.5) {
            float dust=brush(uv*vec2(11.,30.))+.36*brush(uv*vec2(39.,80.));
            float belt=exp(-abs(h-.16-.13*sin(a*3.+.84))*12.);
            dark+=vec3(.26,.32,.54)*dust*belt;
            dark+=vec3(1.,.94,.78)*smoothstep(.71,1.,dim)*(1.-smoothstep(.036,.134,length(star)));
            float silk=h-.21-.056*sin(a*4.+time*.21);
            dark+=veil*vec3(1.,.26,.59)*exp(-abs(silk)*17.)*beams*smoothstep(-.06,.03,silk);
            if (shower>.001) {
              dark *= 1. - .23*shower*smoothstep(.01,.18,h);
              for (int i=0;i<9;i++) {
                float seed=float(i);
                float phase=fract(time*(.54+.16*fract(seed*.73))+seed*.382);
                float head=.08+fract(seed*.577)*1.12-1.35*phase;
                float dh=.24+.17*fract(seed*.315)-.24*phase;
                vec2 local=vec2(a-head,h-dh);
                float len=local.x;
                float segment=smoothstep(-.005,0.,len)*(1.-smoothstep(.004,.32,len));
                float lineGlow=exp(-abs(local.y-.178*len)*375.)*segment;
                float headGlow=exp(-length(local)*144.);
                float fade=smoothstep(0.,.16,phase)*(1.-smoothstep(.63,1.,phase));
                dark+=vec3(1.,.91,.72)*(lineGlow*.9+headGlow*1.5)*fade*shower;
              }
            }
          }
          if (meteor > 0. && meteor < 1.) {
            float u = a - .85 + meteor * 1.15;
            float path = h - .42 + meteor * .24 - u * .2;
            float tail = exp(-abs(path) * 460.) * smoothstep(-.01, .001, u) * (1. - smoothstep(0., .35, u));
            dark += vec3(.86, 1., 1.) * tail;
          }
          gl_FragColor = vec4(dark, horizon * night * .94);
        }`
    })
  )
  sky.renderOrder = -9
  scene.add(sky)
  return sky
}

export function iceDeer(scene: T.Object3D, mat: T.Material, count = 4) {
  const fur = 0x80cbed,
    creamW = 0xffefd6,
    dark = 0x382d31
  const body = new Paint()
  body.oval([0, 1, 0], [0.86, 0.38, 0.37], fur)
  body.oval([0, 0.84, 0], [0.71, 0.26, 0.34], creamW)
  body.oval([-0.73, 1.2, 0], [0.2, 0.1, 0.1], creamW, [0, 0, -0.7])
  const head = new Paint()
  head.pole([0, 0, 0], [0.33, 0.61, 0], 0.25, fur, 0.14)
  head.oval([0.48, 0.67, 0], [0.27, 0.18, 0.19], fur, [0, 0, -0.18])
  head.oval([0.7, 0.62, 0], [0.18, 0.112, 0.122], creamW, [0, 0, -0.14])
  head.oval([0.84, 0.61, 0], [0.07, 0.07, 0.09], dark)
  for (const side of [-1, 1]) {
    head.oval([0.32, 0.9, 0.18 * side], [0.1, 0.22, 0.07], fur, [side * 0.8, 0, 0.58])
    head.oval([0.56, 0.72, side * 0.18], [0.035, 0.04, 0.021], dark, undefined, 6)
    for (let n = 0; n < 5; n++)
      body.oval(
        [-0.52 + n * 0.16, 1.15 + 0.06 * (n % 2), side * 0.303],
        [0.048, 0.048, 0.045],
        creamW,
        undefined,
        6
      )
  }
  const limb = new Paint()
  limb.pole([0, 0, 0], [-0.09, -0.48, 0], 0.13, fur, 0.063)
  limb.pole([-0.09, -0.48, 0], [0.02, -0.88, 0], 0.062, creamW, 0.04)
  limb.oval([0.055, -0.92, 0], [0.102, 0.063, 0.062], 0x446480, undefined, 6)
  for (const side of [-1, 1]) {
    head.pole([0.36, 0.87, side * 0.09], [0.27, 1.37, side * 0.29], 0.04, 0xffdc75, 0.02)
    head.pole([0.3, 1.12, side * 0.18], [0.55, 1.32, side * 0.33], 0.03, 0xffedbb, 0.02)
    head.pole([0.27, 1.33, side * 0.28], [0.42, 1.54, side * 0.46], 0.028, 0xffedbb, 0.008)
  }
  const parts = [body.draw(mat), head.draw(mat), limb.draw(mat)]
  return Array.from({ length: count }, (_, i) => {
    const fig = parts[0].clone(),
      gaze = parts[1].clone()
    gaze.position.set(0.52, 1.09, 0)
    fig.add(gaze)
    const legs = [-1, 1, -1, 1].map((side, j) => {
      const leg = parts[2].clone()
      leg.position.set(j < 2 ? -0.49 : 0.5, 0.95, side * 0.2)
      fig.add(leg)
      return leg
    })
    fig.scale.setScalar(i === 0 ? 1.45 : 1.05)
    scene.add(fig)
    return { fig, legs }
  })
}
function buildDeerHerd(scene: T.Scene, mat: T.Material) {
  const herd = iceDeer(scene, mat)
  return (m: MeadowPlay) => {
    const sMid = m.progressS,
      t = m.run.time
    const gathering = t - m.director.herdAt
    const cross = smooth(gathering, 0, 0.83) * (1 - smooth(gathering, 2.16, 3.1))
    const d = sMid - m.director.deerS
    const active = d >= 0 && d < 80
    const show = (sMid > lake.start - 40 && sMid < lake.end + 10) || active
    for (let i = 0; i < herd.length; i++) {
      const { fig, legs } = herd[i]
      fig.visible = show
      if (!show) continue
      // Trot briskly along the eastern lake bank alongside the skiers!
      const ds = active ? sMid + 7 + i * 3.9 : clamp(sMid + 14 + i * 5.2, lake.start + 48, lake.end - 65)
      const ahead = mix(ds, sMid + 8 + i * 2.8, cross)
      const bank = trackHalf(ds) - 3.2 + i * 2.2 - (active ? 12 * Math.sin((Math.PI * d) / 80) : 0)
      const x = trackCenter(ahead) + mix(bank, (i % 2 ? -1 : 1) * i * 1.35, cross)
      const z = -ahead
      const phase = t * 9.5 + i * 1.4
      fig.position.set(
        x,
        groundY(ahead, x) + 0.08 + (active ? 1.62 : 0.08 + cross * 0.76) * Math.abs(Math.sin(phase)),
        z
      )
      fig.rotation.y = Math.PI * 0.5 + (gathering < 1.5 ? 1 : -1) * 2.5 * cross * (1 - cross)
      legs.forEach((leg, j) => {
        leg.rotation.z = (j < 2 ? 1 : -1) * (j % 2 ? 1 : -1) * 0.5 * Math.sin(phase)
      })
    }
  }
}

// A snowbank over each bore, joined to the real piste edge rather than
// extending a box into the route as the snowfield bends back to the right.
function tunnelBank() {
  const rows = trainCrossing.tunnel + 16
  const snow = new T.PlaneGeometry(1, 1, 7, rows)
  const p = snow.getAttribute('position')
  const offset = new T.BufferAttribute(new Float32Array(p.count), 1)
  const zero = new T.BufferAttribute(new Float32Array(p.count), 1)
  snow.setAttribute('offset', offset)
  snow.setAttribute('ice', zero)
  snow.setAttribute('aurora', new T.BufferAttribute(new Float32Array(p.count * 2), 2))
  for (let i = 0; i <= rows; i++) {
    const s = trainCrossing.emerge - (i + 1.2)
    const edge = trackCenter(s) + trackHalf(s)
    const x = Math.max(trainCrossing.x, edge + 4.5)
    const toe = Math.max(edge, x - 10)
    const h = railHeight(s)
    const cover = 1 - smooth(i, trainCrossing.tunnel + 1, rows)
    const rise = smooth(i, 0, 5)
    const drift = 0.65 * Math.sin(s * 0.35) + 0.44 * Math.cos(s * 0.65)
    const crest = h + 7.4 + drift
    const row = i * 8
    const set = (j: number, u: number, y: number) => {
      offset.setX(row + j, u - trackCenter(s))
      p.setXYZ(row + j, u, mix(groundY(s, u) - 0.22, y, cover), -s)
    }
    set(0, toe, groundY(s, toe) - 0.1)
    set(1, mix(toe, x - 3.7, 0.3), groundY(s, toe) + 0.47)
    set(2, mix(toe, x - 3.7, 0.7), mix(groundY(s, toe), h + 2.5 + drift, rise))
    set(3, x - 3.65, mix(h + 6.08, crest - 0.3, rise))
    set(4, x - 1, mix(h + 6.08, crest + 0.58, rise))
    set(5, x + 3.5, mix(h + 6.08, crest + 1.67, rise))
    set(6, x + 9.7, mix(groundY(s, x + 9.7), crest + 0.94, rise))
    set(7, x + 18, groundY(s, x + 18) - 0.33)
  }
  snow.computeVertexNormals()
  return snow
}

function buildLanternCorridor(scene: T.Scene, mat: T.Material) {
  // Overhead bunting strings (Act 1 & Act 3) + Warm hanging lantern wires across Aurora Corridor (Act 4) + Finish Arch (Act 5)
  const p = new Paint()
  const lampCoords: XYZ[] = []
  const hangers: XYZ[] = []

  // Leave the high launch lanes clear of overhead strings.
  const colors = [0xe54635, 0xffc255, 0x397ea5, 0xfff2d3]
  for (const s of [214]) {
    const cx = trackCenter(s),
      hw = trackHalf(s) + 1.5
    const yL = groundY(s, cx - hw) + 7.2,
      yR = groundY(s, cx + hw) + 7.2
    p.pole([cx - hw, yL - 7.5, -s], [cx - hw, yL, -s], 0.14, wood)
    p.pole([cx + hw, yR - 7.5, -s], [cx + hw, yR, -s], 0.14, wood)
    for (let i = 0; i < 16; i++) {
      const u0 = i / 16,
        u1 = (i + 1) / 16,
        um = (i + 0.5) / 16
      const pt = (u: number): XYZ => [mix(cx - hw, cx + hw, u), mix(yL, yR, u) - 2.4 * u * (1 - u), -s]
      p.pole(pt(u0), pt(u1), 0.032, trim)
      const c = pt(um)
      p.box([c[0], c[1] - 0.52, c[2]], [0.82, 0.92, 0.06], colors[i % 4])
    }
  }

  // Overhead warm lantern strings across Act 4 Aurora Corridor
  for (const { s, ceiling } of wires) {
    const cx = trackCenter(s),
      hw = trackHalf(s) + 1
    const yL = groundY(s, cx - hw) + ceiling,
      yR = groundY(s, cx + hw) + ceiling
    p.pole([cx - hw, yL - ceiling - 0.3, -s], [cx - hw, yL, -s], 0.16, wood)
    p.pole([cx + hw, yR - ceiling - 0.3, -s], [cx + hw, yR, -s], 0.16, wood)
    for (let i = 0; i < 9; i++) {
      const u0 = i / 9,
        u1 = (i + 1) / 9,
        um = (i + 0.5) / 9
      const pt = (u: number): XYZ => [mix(cx - hw, cx + hw, u), mix(yL, yR, u) - 2.8 * u * (1 - u), -s]
      p.pole(pt(u0), pt(u1), 0.03, trim)
      hangers.push(pt(um))
    }
  }

  // A last double star gate makes a quiet run into a two-shot too.
  for (const side of [-1, 1]) {
    const x = trackCenter(forestGate) + side * 5.2,
      y = baseHeight(forestGate)
    p.add(
      new T.TorusGeometry(5.24, 0.085, 6, 48).translate(x, y + 2.22, -forestGate),
      side < 0 ? 0x70e6ff : amber
    )
    for (let j = 0; j < 11; j++) {
      const a = j * Math.PI * 0.1
      lampCoords.push([x + Math.cos(a) * 5.24, y + 2.22 + Math.sin(a) * 5.24, -forestGate])
    }
  }
  // Grand Finish Starlight Arch at `finishLine`
  const fx = trackCenter(finishLine),
    fw = 13.5
  const fyL = groundY(finishLine, fx - fw),
    fyR = groundY(finishLine, fx + fw)
  const fyTop = Math.max(fyL, fyR) + 9.2
  p.pole([fx - fw, fyL - 0.5, -finishLine], [fx - fw, fyTop, -finishLine], 0.34, wood)
  p.pole([fx + fw, fyR - 0.5, -finishLine], [fx + fw, fyTop, -finishLine], 0.34, wood)
  const span: XYZ[] = [
    [fx - fw, fyTop, -finishLine],
    [fx, fyTop + 3.2, -finishLine],
    [fx + fw, fyTop, -finishLine]
  ]
  p.curved(span, 0.26, 0xe8ad59)
  const arch = new T.CatmullRomCurve3(span.map(([x, y, z]) => new T.Vector3(x, y, z)))
  for (let i = 0; i <= 10; i++) {
    const { x, y, z } = arch.getPointAt((i + 0.5) / 11)
    hangers.push([x, y, z])
  }

  const pendants = paperLights(scene, true, hangers.length)
  hangers.forEach(([x, y, z], i) => pendants.set(i, x, y, z, z === -finishLine ? 0.92 : 0.67, i * 2.37))
  pendants.show(hangers.length)
  scene.add(p.draw(mat))
  return { lampCoords, pendants }
}

export function buildForest(
  scene: T.Object3D,
  trees: { x: number; z: number; y: number; size: number }[],
  atlas: T.Texture,
  hillside?: { value: number }
) {
  // Draw all three atlas variants in one far-to-near pass. An atlas slice
  // belongs to a tree, not to its changing position in the draw order.
  const slices = [
    [0, 588, 287],
    [596, 952, 774],
    [955, 1536, 1096]
  ]
  const order = trees.map((tree, i) => ({ tree, slice: slices[i % slices.length] }))
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const bases = new T.InstancedBufferAttribute(new Float32Array(trees.length * 4), 4)
  const frames = new T.InstancedBufferAttribute(new Float32Array(trees.length * 3), 3)
  g.setAttribute('tree', bases)
  g.setAttribute('slice', frames)
  const mat = new T.ShaderMaterial({
    transparent: true,
    uniforms: { atlas: { value: atlas }, eye: { value: new T.Vector3() }, opacity: hillside ?? { value: 1 } },
    vertexShader: `
      attribute vec4 tree;
      attribute vec3 slice;
      uniform vec3 eye; uniform float opacity;
      varying vec2 tex;
      varying vec3 v;
      varying float fade;
      ${treeFade}
      void main(){
        vec3 root = (modelMatrix*vec4(tree.xyz,1.)).xyz;
        float size = tree.w;
        fade = ${hillside ? 'opacity' : 'treeOpacity(root)'};
        if (fade <= 0.) {
          gl_Position = vec4(2.,2.,2.,1.);
          return;
        }
        vec3 right = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]);
        float px = mix(slice.x, slice.y, position.x);
        v = root + size * ((px - slice.z) / 930. * right + vec3(0., position.y - .055, 0.));
        tex = vec2(px / 1536., position.y);
        vec2 ray = eye.xz - cameraPosition.xz;
        float f = clamp(dot(root.xz - cameraPosition.xz, ray) / max(.01, dot(ray, ray)), 0., 1.);
        float radius = mix(1.4 + size * .32, .92 + size * .17, f);
        float clear = distance(root.xz, cameraPosition.xz + f * ray);
        fade *= max(smoothstep(radius, radius + .9, clear), smoothstep(.83, 1., f));
        gl_Position = projectionMatrix * viewMatrix * vec4(v, 1.);
      }`,
    fragmentShader: `
      varying vec2 tex; varying vec3 v; varying float fade;
      uniform sampler2D atlas;
      ${noise}
      void main(){
        vec4 col = texture2D(atlas, tex);
        if (col.a <= .20 || fade <= 0.) discard;
        vec3 tint=col.rgb * vec3(1., .986, 1.07) * (.87 + .17 * tex.y);
        vec3 rgb = ${hillside ? 'mix(tint*vec3(.77,.84,.89),vec3(.64,.739,.82),smoothstep(108.,435.,distance(v,cameraPosition))*.72)' : 'haze(tint,v)'};
        gl_FragColor = vec4(rgb, fade * smoothstep(.20, .52, col.a));
      }`
  })
  const mesh = new T.Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = hillside ? -8.6 : -8 // above the sky, behind snow and lights
  scene.add(mesh)
  return {
    upload(origin = 0, originY = 0) {
      order.sort((a, b) => a.tree.z - b.tree.z)
      let i = 0
      for (const { tree, slice } of order) {
        if (!tree.size) continue
        bases.setXYZW(i, tree.x, tree.y - originY, tree.z + origin, tree.size)
        frames.setXYZ(i++, slice[0], slice[1], slice[2])
      }
      g.instanceCount = i
      bases.needsUpdate = frames.needsUpdate = true
    },
    focus(x: number, z: number) {
      mat.uniforms.eye.value.set(x, 0, z)
    }
  }
}

export function buildStarlightWorld(scene: T.Scene, mat: T.Material, treeAtlas: T.Texture) {
  const layout = buildSceneryLayout()
  const fire = campfire(scene)
  const tickFloor = buildSlopeFloor(scene, fire.light)
  const skyDome = buildSkyDome(scene)
  scene.add(alpineRange(skyDome.material.uniforms.night))
  const tickDeer = buildDeerHerd(scene, mat)
  const tickTrain = canyonRail(scene, mat)
  const tickSet = starlightSet(scene, mat)
  const vistas = cliffViews(scene, mat)
  const { lampCoords: overheadLamps, pendants } = buildLanternCorridor(scene, mat)
  for (const tree of layout.trees) {
    const s = -tree.z
    const high = 1 - smooth(s, iceCave.start, aurora.end + 65)
    const side = Math.sign(tree.x - trackCenter(s))
    const clearing = smooth(side * Math.sin(s * 0.044) + 0.4 * Math.cos(s * 0.13), -0.55, 0.85)
    tree.size *= 1 - high * (0.19 + clearing * 0.58)
  }
  // The snowy shoulders frame the distant lake, leaving the pole line
  // and the entire first takeoff clear.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const s = 19 + 4.18 * i + 1.33 * side
      const x = trackCenter(s) + side * (trackHalf(s) + 2.8 + 5.4 * Math.sin(2.54 * i + side) ** 2)
      const size = 9.2 + 3.1 * Math.cos(1.72 * i + side) + 0.093 * s + 10 * (1 - smooth(s, 20, 50))
      layout.trees.push({ x, y: groundY(s, x), z: -s, size })
    }
  }
  const grove = buildForest(scene, layout.trees, treeAtlas)
  grove.upload()

  // Place cabins, snowmen, clocktower & floating hot-air balloons.
  for (const h of layout.cabins) {
    const m = lodgeMesh(h.w, h.d, h.h, h.color, mat)
    m.position.set(h.x, h.y, h.z)
    m.rotation.y = h.yaw
    scene.add(m)
  }
  // Lamps below the second cornice. Keep the roof ridges well under the
  // shortest legal arc, including a jump from the lower side of the village.
  const roofs = new T.Group()
  for (let j = 0; j < 7; j++) {
    const s = 451 + Math.floor(j / 2) * 11.2
    const x = trackCenter(s) + (j % 2 ? -1 : 1) * (6.8 + Math.sin(2.4 * j) * 2.1)
    const house = lodgeMesh(7.8, 7.4, 4.1, j % 2 ? 0x954f3c : 0xa66443, mat)
    house.position.set(x, groundY(s, x), -s)
    house.rotation.y = j % 2 ? 0.24 : -0.17
    roofs.add(house)
  }
  scene.add(roofs)
  const snowTpl = snowmanMesh(mat)
  for (const sm of layout.snowmen) {
    const m = snowTpl.clone()
    m.position.set(sm.x, sm.y, sm.z)
    m.rotation.y = sm.yaw
    scene.add(m)
  }
  const clock = clockMesh(mat)
  clock.position.set(layout.clockSpot.x, layout.clockSpot.y, layout.clockSpot.z)
  scene.add(clock)

  const balloonSpots = [
    { s: 222, off: -42, rise: 36, col: 0xda3820, sc: 4.8 },
    { s: 605, off: 52, rise: 42, col: 0x1089a9, sc: 5.6 },
    { s: 1080, off: -48, rise: 44, col: 0xffa120, sc: 5.2 },
    { s: 1680, off: 46, rise: 40, col: 0xda3820, sc: 5.0 },
    { s: 2070, off: -28, rise: 34, col: 0xffa120, sc: 5.8 }
  ]
  const balloons = balloonSpots.map((b) => {
    const m = balloonMesh(b.col, mat)
    m.scale.setScalar(b.sc)
    scene.add(m)
    return { m, ...b }
  })

  return {
    overheadLamps,
    fireLight: fire.light,
    grove,
    updateShared(model: MeadowPlay, low = false) {
      const t = model.run.time
      pendants.time.value = low ? 0 : t
      fire.update(model.progressS, t, low)
      tickFloor(t, model)
      roofs.visible = model.progressS > 211 && model.progressS < 558
      tickDeer(model)
      skyDome.material.uniforms.wonder.value = model.wonder
      const d = model.director
      skyDome.material.uniforms.duet.value =
        ((d.lights - (1 - smooth(t - d.ringAt, 0, 0.48))) / 3) * (1 - smooth(model.progressS, 1845, 1922))
      tickSet(model, low)
      vistas(model, low)
      tickTrain(model, low)
      for (let i = 0; i < balloons.length; i++) {
        const b = balloons[i]
        const x = trackCenter(b.s) + b.off + Math.sin(t * 0.25 + i) * 6
        const y = baseHeight(b.s) + b.rise + Math.sin(t * 0.55 + i * 2) * 2.5
        b.m.position.set(x, y, -b.s)
        b.m.rotation.z = 0.04 * Math.sin(t * 0.6 + i)
      }
    },
    applyAtmosphere(
      view: T.PerspectiveCamera,
      sHere: number,
      t: number,
      low: boolean,
      post: ReturnType<typeof summitView>
    ) {
      const opening = post.outlook(view, sHere, t, low)
      // Seamless lighting arc across the 5 scenic acts:
      const dusk = smooth(sHere, 770, 1215)
      const night =
        smooth(sHere, aurora.start - 60, aurora.start + 145) +
        0.51 * smooth(sHere, lake.start - 47, lake.start + 60) * (1 - smooth(sHere, lake.end - 126, lake.end))
      skyDome.visible = night > 0.01
      skyDome.position.copy(view.position)
      const u = skyDome.material.uniforms
      u.time.value = low ? 0 : t
      u.night.value = night
      u.veil.value = 0.39 + 0.61 * smooth(sHere, aurora.start, aurora.start + 212)
      u.meteor.value = low || night < 0.4 ? -1 : ((t % 6.2) - 1.5) / 1.35

      post.u.era.value = night > 0.5 ? 2 : 1
      post.u.cold.value = 0.06 * (1 - dusk)
      post.u.sunset.value = mix(0.32 + 0.34 * dusk, 0.08, night) - 0.26 * opening
      post.u.memory.value = mix(0.36, 0.16, night) - 0.29 * opening
      post.u.night.value = 0.64 * night
    }
  }
}

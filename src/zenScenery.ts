import * as T from 'three'
import { random, smooth } from './course'
import { Paint, enamel, noise, type XYZ } from './paint'
import { cloudSea, iceFalls } from './iceFalls'
import { steamTrain } from './railway'
import { buildForest, buildSkyDome, iceDeer } from './starlightScenery'
import { winterForest } from './zenForest'
import { paperLights } from './lanterns'
import {
  archSpacing,
  lakeGrade,
  iceFall,
  inletEnd,
  lightAt,
  range,
  sector,
  season,
  sectionLength,
  winterRail,
  type ZenPlay
} from './zenCourse'

// Recycle one strip. Only rows entering the front are sampled, even when a
// frame crosses a section boundary. All texture coordinates are course-local.
function powder(scene: T.Scene, m: ZenPlay, reflection: T.Texture) {
  const xs = [
    -148,
    -98,
    -65,
    -42,
    -33,
    ...Array.from({ length: 41 }, (_, i) => (i - 20) * 1.5),
    33,
    42,
    65,
    98,
    148
  ]
  const cols = xs.length,
    rows = range.ahead + range.behind + 1
  const g = new T.PlaneGeometry(1, 1, cols - 1, rows - 1)
  const pos = g.getAttribute('position') as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage)
  const blend = new T.BufferAttribute(new Float32Array(pos.count * 4), 4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('trail', blend)
  const paint = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      clock: { value: 0 },
      dusk: { value: 0 },
      night: { value: 0 },
      mirror: { value: reflection },
      lakeStart: { value: 0 },
      polish: { value: 0 }
    },
    vertexShader: `attribute vec4 trail; varying vec4 path; varying vec3 at, screen; varying float spill;
      void main(){path=trail; at=position; gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        float gap=mod(trail.y+${archSpacing / 2},${archSpacing}.0)-${archSpacing / 2};
        spill=exp(-.042*gap*gap)*smoothstep(.26,.76,trail.w)*(1.-smoothstep(6.,20.,abs(trail.x)));
        screen=gl_Position.xyw;}`,
    fragmentShader: `varying vec4 path; varying vec3 at, screen; uniform float clock,dusk,night,polish,lakeStart;
      varying float spill;
      uniform sampler2D mirror;
      ${noise}
      void main(){
        vec2 p=vec2(at.x,path.y);
        vec3 ray=normalize(at-cameraPosition);
        vec3 N=normalize(cross(dFdx(at),dFdy(at)));
        if(N.y<0.)N=-N;
        float r=length(at-cameraPosition);
        float side=smoothstep(12.,24.,abs(path.x));
        float flake=brush(p*vec2(8.,18.))-.49;
        float furrow=brush(p*vec2(14.,.75))-.5;
        float cloud=brush(p*.075+.24*brush(p*.21));
        float snowShadow=smoothstep(.58,.94,brush(vec2(.075*p.x-.018*p.y,.102*p.y+.067*p.x))+.25*side);
        float sun=dot(N,normalize(vec3(-.57,.81,-.22)));
        vec3 grains=mix(vec3(.64,.76,.90),vec3(1.,.982,.93),.52*cloud+.78*sun-.23);
        grains+=.052*flake+.044*furrow;
        grains=mix(grains,vec3(.50,.66,.82),snowShadow*.27);
        grains+=dusk*vec3(.13,.046,-.018)*(1.-snowShadow);
        grains+=path.w*vec3(.02,.08,.05)*(.46+.52*sin(p.x*.1+p.y*.037));
        // Thin blue ice in the birches opens into polished mirror ice.
        float icy=path.z;
        float reflectedSun=0.;
        if(icy>.006){
          vec2 reflected=vec2(atan(ray.x,-ray.z),abs(ray.y));
          float frost=brush(p*vec2(.65,4.)+cloud);
          float shimmer=sin(7.*reflected.x+.18*clock+.7*cloud);
          float reflection=exp(-abs(reflected.y-.12-.09*shimmer)*11.);
          vec3 glass=mix(vec3(.12,.46,.68),vec3(.52,.84,.94),.38*cloud+.33*frost+.31*reflection);
          glass+=vec3(.02,.24,.22)*reflection;
          vec2 cells=reflected*83.;
          float h=hash(floor(cells));
          vec2 starUv=fract(cells)-.5;
          float star=1.-smoothstep(.024,.19,length(starUv));
          float flare=1.-smoothstep(.0,.043,min(abs(starUv.x),abs(starUv.y)));
          float scattered=star+.71*flare*(1.-smoothstep(.06,.38,length(starUv)));
          glass+=night*vec3(1.,1.,.88)*scattered*smoothstep(.72,.99,h);
          float band=exp(-abs(abs(ray.y)-.28-.14*sin(reflected.x*4.+.51))*8.);
          glass+=night*band*vec3(.29,.21,.39)*brush(p*.65);
          if(polish>0. && path.y<${inletEnd}.){
            vec2 uv=screen.xy/screen.z*.5+.5;
            uv+=vec2(.002*(frost-.5),.004*flake+.006*furrow+.012*(frost-.5));
            vec4 peak=texture2D(mirror,uv);
            float fleck=brush(p*vec2(1.34,17.3))-.5;
            float polishLine=brush(p*vec2(.5,6.5)+frost*.27);
            float vein=abs(brush(p*vec2(.55,.95))-.42+.15*fleck);
            vec3 iceColor=vec3(.42,.61,.808)+.06*furrow+.15*fleck+.06*polishLine;
            float mist=smoothstep(.36,.87,cloud*.6+.46*polishLine+.18*fleck);
            float crack=.075*(1.-smoothstep(0.,.017,vein));
            vec3 echo=peak.rgb*vec3(.945,.93,1.)+vec3(.031,.076,.126);
            float inlet=polish*(1.-smoothstep(14.,${inletEnd}.,path.y));
            vec3 ice=mix(iceColor,echo,.76-.41*mist)+crack+.041*fleck;
            glass=mix(glass,ice,inlet);
            // Cold shadows tint the foreground. Keep the warm reflections
            // in the ice tied to the hue of the sky rather than the piste.
            reflectedSun=.71*inlet*icy*smoothstep(.07,.57,peak.r-peak.b)*(1.-peak.a);
          }else if(polish>0. && path.y>=lakeStart){
            vec2 uv=screen.xy/screen.z*.5+.5;
            uv+=vec2(.005*(frost-.5),.011*flake+.006*furrow);
            vec4 twin=texture2D(mirror,uv);
            glass=mix(glass,twin.rgb*vec3(.74,.92,1.)+vec3(.025,.048,.095),polish*twin.a*(.82-.12*frost));
          }
          float softBank=.67*(1.-smoothstep(24.,56.,path.y))*(1.-polish*(1.-smoothstep(14.,${inletEnd}.,path.y)));
          glass=mix(glass,grains,softBank+.18*frost+.11*smoothstep(.24,.54,abs(path.x)*.01));
          grains=mix(grains,glass,icy*.93);
        }
        grains+=vec3(.19,.063,-.105)*spill;
        float far=smoothstep(71.,308.,r);
        vec3 mist=mix(vec3(.88,.925,.982),vec3(1.,.87,.69),dusk);
        gl_FragColor=vec4(mix(grains,mist,far),1.-reflectedSun);
      }`
  })
  const mesh = new T.Mesh(g, paint)
  mesh.frustumCulled = false
  scene.add(mesh)
  const c = m.course
  let first = Infinity,
    base = 0
  return (time: number, night: number, dusk: number) => {
    paint.uniforms.clock.value = time
    paint.uniforms.night.value = night
    paint.uniforms.dusk.value = dusk
    paint.uniforms.polish.value = m.course.polishAt(m.progressS)
    paint.uniforms.lakeStart.value = c.shape(sector(m.progressS)).iceLip + iceFall.depth
    const start = Math.floor(m.progressS) - range.behind
    if (first === start) return
    const shift = base !== m.origin || start < first ? rows : Math.min(rows, start - first)
    base = m.origin
    first = start
    // Plane rows run downhill. The fragment shader derives upward-facing normals.
    if (shift < rows) {
      pos.array.copyWithin(0, shift * cols * 3)
      blend.array.copyWithin(0, shift * cols * 4)
    }
    for (let row = rows - shift; row < rows; row++) {
      const s = start + row,
        center = c.center(s)
      const curtain = lightAt(s, 3)
      for (let j = 0; j < cols; j++) {
        const k = row * cols + j,
          x = xs[j]
        const rise = smooth(Math.abs(x), 30, 88) * (3.4 + 6 * Math.sin(0.033 * x + 0.023 * s))
        pos.setXYZ(k, center + x, c.surface(s, x) - m.originY + rise, m.origin - s)
        blend.setXYZW(k, x, s, c.ice(s, x), curtain)
      }
    }
    pos.needsUpdate = blend.needsUpdate = true
  }
}

function birch() {
  const p = new Paint(),
    white = 0xfff9ed,
    ink = 0x5e6074
  p.pole([0, -0.4, 0], [0.24, 9.5, 0.22], 0.24, white, 0.081, 9)
  for (let j = 0; j < 14; j++) {
    const y = 0.59 * j + 0.12,
      k = j % 2 ? 1 : -1
    p.oval([0.028 * y + k * 0.089, y, 0.23 + 0.013 * y], [0.146, 0.031, 0.06], ink, [0.03, 0.2, k * 0.12], 6)
    if (j < 5) continue
    const dir = j * 2.4,
      x = Math.cos(dir),
      z = Math.sin(dir)
    const end: XYZ = [2.36 * x, y + 2.05, 2.34 * z]
    const mid: XYZ = [1.28 * x, y + 0.73, z]
    p.pole([0.18, y, 0.1], mid, 0.097, ink, 0.054)
    p.pole(mid, end, 0.06, ink, 0.018)
    p.pole(mid, [1.72 * x, y + 2.46, z], 0.05, ink, 0.016)
    p.oval([mid[0] * 0.82, y + 0.84, mid[2] * 0.82], [0.92, 0.15, 0.41], 0xf6fbff, [0, -dir, 0.45], 7)
  }
  return p.geometry()
}

const wireHeight = (x: number) => 7.46 + x * x * 0.0094
function lanternArch() {
  const p = new Paint()
  for (const sign of [-1, 1]) {
    p.pole([sign * 18, -0.75, 0], [sign * 18, 10.7, 0], 0.17, 0x664533, 0.11)
    p.oval([sign * 18, 10.72, 0], [0.3, 0.17, 0.32], 0xf5faff)
  }
  const pt = (x: number): XYZ => [x, wireHeight(x), 0]
  for (let x = -18; x < 18; x += 3) p.pole(pt(x), pt(x + 3), 0.034, 0x43304c)
  return p.geometry()
}

function winterGrove(scene: T.Scene, mat: T.Material, atlas: T.Texture, m: ZenPlay) {
  const c = m.course
  const { trees, rows, update } = winterForest(c)
  const grove = buildForest(scene, trees, atlas)
  const bark = enamel()
  bark.defines.TREE_LINE = true
  bark.transparent = true
  bark.side = T.FrontSide
  const trunks = new T.InstancedMesh(birch(), bark, rows.length * 2)
  trunks.renderOrder = -7
  const arches = new T.InstancedMesh(lanternArch(), mat, 20)
  const transform = new T.Object3D()
  const lights = paperLights(scene, true, 20 * 13)
  trunks.frustumCulled = arches.frustumCulled = false
  scene.add(trunks, arches)
  function regenerate(t: number) {
    lights.time.value = t
    if (!update(m.progressS)) return
    let j = 0,
      k = 0,
      q = 0
    for (const { s, birches, arch } of rows) {
      if (arch) {
        const cx = c.center(s)
        const y = c.height(s) - m.originY
        transform.position.set(cx, y, m.origin - s)
        transform.rotation.set(0, 0, 0)
        transform.scale.setScalar(1)
        transform.updateMatrix()
        arches.setMatrixAt(k++, transform.matrix)
        for (let i = -6; i <= 6; i++) {
          const x = i * 3
          lights.set(q++, cx + x, y + wireHeight(x), m.origin - s, 0.79, s * 0.139 + i * 1.73)
        }
      }
      for (const b of birches) {
        transform.position.set(b.x, b.y - m.originY, m.origin - s)
        transform.rotation.set(0, b.yaw, b.tilt)
        transform.scale.setScalar(b.size)
        transform.updateMatrix()
        trunks.setMatrixAt(j++, transform.matrix)
      }
    }
    trunks.count = j
    arches.count = k
    trunks.instanceMatrix.needsUpdate = arches.instanceMatrix.needsUpdate = true
    lights.show(q)
    grove.upload(m.origin, m.originY)
  }
  return { regenerate, focus: grove.focus }
}

function goldenPass(scene: T.Scene, mat: T.Material, m: ZenPlay) {
  const group = new T.Group(),
    p = new Paint()
  const train = steamTrain(mat)
  p.box([0, -0.6, 0], [124, 1.12, 4], 0x937c75)
  p.box([0, -0.09, 0], [124, 0.19, 4.17], 0xfdf5e3)
  for (const side of [-1, 1]) p.box([0, 0.084, side * 0.82], [124, 0.16, 0.15], 0x57403b)
  for (let i = -6; i < 7; i++) {
    const x = i * 10.1
    p.box([x, -9, 0], [1.9, 17, 3.4], 0x997f75)
    for (const side of [-1, 1]) {
      p.pole([x, -5, 0], [x + side * 4, -1, 0], 0.67, 0xedd2ad)
      p.pole([x, 0.16, side * 1.83], [x, 0.93, side * 1.83], 0.071, 0x4d4350)
      p.box([x, 0.93, side * 1.83], [10, 0.086, 0.083], 0x57473e)
    }
  }
  const clouds = cloudSea(false)
  clouds.position.y = -1.89
  group.add(p.draw(mat), train.group, clouds)
  scene.add(group)
  return (t: number) => {
    const i = sector(m.progressS + sectionLength / 2)
    const idx = i - season(i) + 1
    const c = m.course
    const profile = c.shape(idx)
    const at = profile.lip
    const d = at - m.progressS
    group.visible = d < 270 && d > -105
    if (!group.visible) return
    const crossing = at + winterRail.beyondLip
    group.position.set(
      c.center(crossing),
      c.height(crossing) - m.originY + winterRail.deck,
      m.origin - crossing
    )
    train.move(t, 7 - 0.154 * d)
    clouds.material.uniforms.time.value = t
    clouds.material.uniforms.gold.value = profile.wonder === 'clouds' ? 1 : 0
  }
}

function slowDeer(scene: T.Group, mat: T.Material, m: ZenPlay) {
  const herd = iceDeer(scene, mat, 10)
  return (t: number) => {
    const idx = sector(m.progressS)
    const near = idx - season(idx) + 2
    const start = near * sectionLength
    const d = m.progressS - start
    const gathering = m.course.shape(near).wonder === 'herd'
    const trot = smooth(d, 110, 193) * (1 - smooth(d, 400, 474))
    for (let j = 0; j < herd.length; j++) {
      const { fig, legs } = herd[j]
      fig.visible = gathering ? d > 12 && d < 521 : j < 4 && d > -38 && d < sectionLength
      if (!fig.visible) continue
      const side = gathering ? (j % 2 ? 1 : -1) : j < 2 ? -1 : 1
      const pace = (gathering ? 6.7 : 1.43) * t + j * 1.83
      const s =
        start +
        (gathering
          ? Math.min(469, Math.max(119, d)) + 8 + (j % 5) * 4.3 + 1.7 * Math.sin(0.71 * t + j)
          : (j < 2 ? 172 : 407) - (j % 2) * 6 + 5.4 * Math.sin(0.29 * pace))
      const x =
        side *
        (gathering
          ? 5.8 + (j % 3) * 2.3 + 18 * (1 - trot) + Math.sin(0.91 * t + j)
          : 14.2 + (j % 2) * 2.7 + 1.9 * Math.sin(pace * 0.22))
      const bound = gathering && t > 0 ? Math.max(0, Math.sin(pace)) : 0
      fig.position.set(
        m.course.center(s) + x,
        m.course.surface(s, x) - m.originY + 0.06 + 0.085 * Math.abs(Math.sin(pace)) + 0.71 * bound,
        m.origin - s
      )
      fig.rotation.y = gathering
        ? Math.PI / 2 + 0.13 * Math.sin(t + j) + side * (1 - trot) * (d < 300 ? 0.78 : -0.78)
        : Math.PI * (0.5 + 0.44 * smooth(-Math.cos(pace * 0.29), -0.65, 0.65))
      fig.rotation.z = gathering ? 0.12 * Math.cos(pace) : 0
      legs.forEach(
        (leg, n) =>
          (leg.rotation.z = gathering
            ? (n < 2 ? -1 : 1) * 0.73 * Math.cos(pace + 0.39 * (n % 2))
            : (n === 0 || n === 3 ? 1 : -1) * 0.32 * Math.cos(pace))
      )
    }
  }
}

function fallingSnow(scene: T.Scene) {
  const rnd = random(12370),
    g = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(770 * 3), 3)
  for (let j = 0; j < pos.count; j++) pos.setXYZ(j, rnd() * 68 - 34, rnd() * 26 - 8, rnd() * 68 - 50)
  g.setAttribute('position', pos)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 }, weight: { value: 0 }, drift: { value: 0 } },
    vertexShader: `varying float fade;uniform float clock, drift;void main(){
      vec3 p=position;
      p.y=mod(p.y-clock*(1.8+.042*position.x),26.)-8.;
      p.x=mod(p.x+34.-drift,68.)-34.+.71*sin(p.z+clock*.7);
      vec4 v=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(45./max(.01,-v.z),.9,7.);
      fade=smoothstep(.3,3.,-v.z)*(1.-smoothstep(30.,62.,-v.z));
    }`,
    fragmentShader: `varying float fade; uniform float weight; void main(){
      float a=1.-smoothstep(.23,.51,length(gl_PointCoord-.5));
      gl_FragColor=vec4(1.,.98,.92,a*weight*fade);
    }`
  })
  const points = new T.Points(g, material)
  points.frustumCulled = false
  scene.add(points)
  return (m: ZenPlay, t: number, low: boolean) => {
    points.position.set(m.chuan.x, m.chuan.y, -m.progressS + m.origin)
    material.uniforms.clock.value = t
    material.uniforms.drift.value = low ? 0 : m.drift
    material.uniforms.weight.value =
      (m.atFoot ? 0.055 : low ? 0.18 : 0.62) * (0.38 + 0.62 * lightAt(m.progressS, 3) + 0.6 * m.breeze)
  }
}

export function zenScenery(scene: T.Scene, mat: T.Material, trees: T.Texture, m: ZenPlay) {
  // Only the two skiers, the far peak and the deer are mirrored.
  // Both eyes reuse one small target, consumed before the next view is drawn.
  const subjects = new T.Group()
  subjects.matrixAutoUpdate = false
  scene.add(subjects)
  const reflection = new T.WebGLRenderTarget(448, 288)
  const ground = powder(scene, m, reflection.texture)
  const grove = winterGrove(scene, mat, trees, m)
  const sky = buildSkyDome(scene)
  const train = goldenPass(scene, mat, m)
  const falls = iceFalls(scene, iceFall.drop, iceFall.depth)
  const deer = slowDeer(subjects, mat, m)
  const flakes = fallingSnow(scene)
  const light = sky.material.uniforms
  light.winter.value = 1
  return {
    subjects,
    dispose: () => reflection.dispose(),
    reflect(renderer: T.WebGLRenderer, cam: T.Camera) {
      if (!m.course.polishAt(m.progressS)) return
      // Plane in the rebased world is y - k*z = b. Reflect across
      // its unit normal; the lifted skis leave the ice with their owner.
      const s = m.progressS
      const k = lakeGrade,
        r = 2 / (1 + k * k)
      const b = m.course.mirrorHeight(s) - m.originY - k * (m.origin - s)
      subjects.matrix.set(1, 0, 0, 0, 0, 1 - r, r * k, r * b, 0, r * k, 1 - r * k * k, -r * k * b, 0, 0, 0, 1)
      subjects.matrixWorldNeedsUpdate = true
      const alpha = renderer.getClearAlpha()
      renderer.setClearAlpha(0)
      renderer.setRenderTarget(reflection)
      renderer.render(subjects, cam)
      renderer.setClearAlpha(alpha)
      subjects.matrix.identity()
      subjects.matrixWorldNeedsUpdate = true
    },
    update(low: boolean) {
      const t = low ? 0 : m.morningTime
      const s = m.progressS
      const day = lightAt(s, 0),
        dusk = lightAt(s, 1),
        lake = lightAt(s, 2),
        veil = lightAt(s, 3)
      light.night.value = 0.98 * veil + 0.97 * lake
      light.veil.value = veil + 0.17 * lake
      light.wonder.value = 0.71 + 0.24 * veil + (0.05 * m.run.flow.tier) / 3
      light.time.value = t * 0.46
      light.shower.value = m.meteorShower
      light.meteor.value = low ? -1 : ((t % 17) - 3) / 2.82
      sky.visible = light.night.value > 0.005
      grove.regenerate(t)
      ground(t, light.night.value, dusk)
      train(t)
      const lakeIndex = sector(s + 300)
      const lip = m.course.shape(lakeIndex - season(lakeIndex) + 2).iceLip
      const x = m.course.center(lip)
      falls(t, lip - s, x, m.course.height(lip) - m.originY, m.origin - lip)
      deer(t)
      flakes(m, t, low)
      return { day, dusk, lake, veil }
    },
    focus(camera: T.Camera, x: number, z: number) {
      sky.position.copy(camera.position)
      grove.focus(x, z)
    }
  }
}

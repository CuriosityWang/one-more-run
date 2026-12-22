import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { clamp, mix, smooth } from './course'
import { gripFrames as g } from './grip'
import { noise, Paint } from './paint'
import { silkRibbon } from './ribbon'

// Macro lens on the back of the sled. Coordinates are relative to the two
// hinge pins. The same bar, hand and wrist loop play through both shots.
function lacquer() {
  return new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    uniforms: { shadow: { value: new T.Vector3() }, bar: { value: new T.Vector2() } },
    vertexShader: `varying vec3 n,c,p,w;
    void main(){
      c=color;p=position;w=(modelMatrix*vec4(position,1.)).xyz;
      n=normalize(mat3(modelMatrix)*normal);
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
    }`,
    fragmentShader: `varying vec3 n,c,p,w;uniform vec3 shadow;uniform vec2 bar;
    ${noise}
    void main(){
      vec3 N=normalize(n),V=normalize(cameraPosition-w),sun=normalize(vec3(-.61,.72,.34));
      float light=dot(N,sun);
      float rim=pow(1.-abs(dot(N,V)),2.3);
      float grain=brush(p.xy*vec2(240.,610.)+p.z*115.);
      vec3 col=c*(.78+.21*light+.22*smoothstep(.42,.54,light));
      if(c.r>.35 && c.g<c.r*.64){
        // Grain follows the lid, including the end grain around the knots.
        vec2 uv=vec2(p.x*6.,p.y*46.)+.97*brush(p.xy*9.);
        uv.y+=.42*sin(uv.x*2.)+.25*brush(uv*1.2);
        float rings=brush(uv*vec2(1.15,4.6));
        col*=.70+.31*brush(uv)+.31*rings+.09*grain;
        col+=vec3(.15,.074,.037)*smoothstep(.63,.90,light);
        vec2 h=w.xy-shadow.xy-vec2(.034,-.044);
        col*=1.-.52*(1.-smoothstep(.07,.225,length(h*vec2(.7,1.))))*(1.-smoothstep(.12,.35,shadow.z));
        float contact=length(vec2(max(0.,abs(w.x-bar.x-.025)-.155),w.y-bar.y+.052));
        col*=.52+.48*smoothstep(.014,.049,contact);
      }else if(c.r>.82 && c.g<.81){
        float spec=pow(max(0.,dot(reflect(-V,N),sun)),18.);
        float strip=pow(abs(dot(N,normalize(vec3(.04,.55,1.)))),17.);
        col=mix(vec3(.32,.142,.054),vec3(.95,.635,.288),.34+.41*light+.11*grain);
        col+=vec3(.55,.47,.39)*strip+.76*spec+rim*.24;
        if(c.b<.28)col=mix(c*.94,vec3(1.,.86,.37),.25+.15*light);
      }else if(c.r<.26){
        float shine=pow(max(0.,dot(N,normalize(sun+V))),7.);
        col+=vec3(.24,.241,.249)*shine*(.71+.52*grain)+vec3(.25,.18,.104)*rim*smoothstep(-.18,.54,light);
        col+=.034*(grain-.5);
        float crease=brush(p.xy*vec2(43.,99.)+p.z*21.);
        col*=.814+.37*crease;
      }
      gl_FragColor=vec4(col,1.);
    }`
  })
}

const black = 0x181923,
  leather = 0x26252e,
  metal = 0xf5b966
const axis = new T.Vector3(1, 0, 0)
function fingerSegment(length: number, r: number, material: T.Material) {
  const p = new Paint()
  const tip = length - r * 0.3
  p.pole([0, 0, 0], [tip, 0, 0], r, black, 0.91 * r, 16)
  p.oval([0, 0, 0], [r, r, r], black, undefined, 16)
  p.oval([tip, 0, 0], [r * 0.9, r * 0.91, r * 0.91], black, undefined, 16)
  p.curved(
    [
      [0.004, -r * 0.68, 0.69 * r],
      [tip * 0.58, -r * 0.76, 0.64 * r],
      [tip, -r * 0.65, 0.63 * r]
    ],
    0.0008,
    0x494452,
    5,
    5
  )
  return p.draw(material)
}

function glove(material: T.Material) {
  const wrist = new T.Group()
  const palm = new Paint()
  palm.contour(
    [
      [-0.018, 0.041, 0.032],
      [0.012, 0.046, 0.032],
      [0.058, 0.061, 0.036],
      [0.098, 0.058, 0.032],
      [0.119, 0.048, 0.024]
    ],
    black,
    32
  )
  const back = palm.draw(material)
  back.rotation.z = -Math.PI / 2
  wrist.add(back)
  const seams = new Paint()
  for (const y of [-0.028, 0, 0.028]) {
    seams.curved(
      [
        [0.022, y * 0.73, 0.029],
        [0.068, y, 0.035],
        [0.099, y, 0.029]
      ],
      0.0014,
      0x343542
    )
  }
  seams.oval([0.038, 0.034, -0.004], [0.042, 0.026, 0.031], black, [0, 0, 0.39], 18)
  wrist.add(seams.draw(material))
  const fingers = Array.from({ length: 4 }, (_, i) => {
    const length = [0.095, 0.106, 0.098, 0.078][i],
      r = [0.0158, 0.0157, 0.0151, 0.0143][i]
    const a = fingerSegment(0.44 * length, r, material),
      b = fingerSegment(0.32 * length, r * 0.945, material),
      c = fingerSegment(0.24 * length, r * 0.893, material)
    a.add(b)
    b.add(c)
    wrist.add(a)
    a.position.set(0.111 - (i === 3 ? 0.012 : 0), 0.043 - i * 0.029, 0)
    b.position.x = 0.44 * length
    c.position.x = 0.32 * length
    return { a, b, c }
  })
  const thumb = fingerSegment(0.057, 0.021, material),
    end = fingerSegment(0.04, 0.017, material)
  thumb.position.set(0.036, 0.041, 0)
  end.position.x = 0.051
  thumb.add(end)
  wrist.add(thumb)
  function bend(curl: number, spread: number) {
    fingers.forEach(({ a, b, c }, i) => {
      const f = clamp(curl + (i - 1) * 0.08 * curl * (1 - curl), 0, 1)
      a.rotation.set(0, 0.08 + f * 0.79, spread * [0.21, -0.025, -0.3, -0.61][i], 'ZYX')
      b.rotation.y = 0.052 + f * 1.44
      c.rotation.y = 0.087 + f * 0.88
    })
    thumb.rotation.set(0, -0.14 + curl * 1.14, 0.19 + 0.92 * spread, 'ZYX')
    end.rotation.y = -0.26 + curl * 1.15
  }
  return { wrist, bend }
}

export function handleCloseup(renderer: T.WebGLRenderer) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(34, 1, 0.025, 12)
  scene.background = new T.Color().setRGB(0.964, 0.956, 0.931)
  const mat = lacquer(),
    panel = new T.Group(),
    walnut = new Paint()
  function board(y: number, w: number, h: number, d: number, color: number) {
    walnut.add(new RoundedBoxGeometry(w, h, 0.57, 3, 0.007).translate(0, y, d - 0.285), color)
  }
  board(0, 0.8, 0.447, 0, 0xab5431)
  board(0.224, 0.84, 0.046, 0.025, 0x763721)
  board(0.253, 0.81, 0.019, 0.011, 0xd9935e)
  board(0.269, 0.765, 0.025, -0.014, 0x9d4b2a)
  board(-0.223, 0.837, 0.032, 0.021, 0x7e3820)
  board(-0.248, 0.872, 0.026, 0.027, 0x462f2c)
  walnut.box([0.313, 0.012, 0.028], [0.042, 0.526, 0.014], 0x412729)
  for (const x of [0.29, 0.336]) walnut.pole([x, -0.16, 0.04], [x, -0.08, 0.04], 0.004, metal)
  for (const y of [-0.16, -0.08]) walnut.pole([0.29, y, 0.04], [0.336, y, 0.04], 0.004, metal)
  for (const x of [-0.164, 0.164]) {
    walnut.oval([x, 0, 0.007], [0.036, 0.049, 0.009], 0x562a13, undefined, 28)
    walnut.oval([x, 0, 0.012], [0.033, 0.045, 0.01], metal, undefined, 28)
    for (const y of [-0.031, 0.031]) walnut.oval([x, y, 0.021], [0.005, 0.005, 0.003], 0x48241a)
    walnut.oval([x, 0, 0.024], [0.022, 0.024, 0.026], metal, undefined, 24)
  }
  const handle = new Paint()
  handle.curved(
    [
      [-0.164, 0, 0],
      [-0.164, 0, 0.063],
      [-0.144, 0, 0.085],
      [0, 0, 0.086],
      [0.144, 0, 0.085],
      [0.164, 0, 0.063],
      [0.164, 0, 0]
    ],
    0.0145,
    metal,
    20,
    64
  )
  for (const x of [-0.124, 0.124])
    handle.pole([x - 0.004, 0, 0.086], [x + 0.004, 0, 0.086], 0.0173, metal, 0.0173, 22)
  const hinge = handle.draw(mat)
  hinge.position.z = 0.033
  const bow = silkRibbon(mat, -1)
  bow.root.scale.setScalar(0.44)
  bow.root.position.set(0.09, 0.295, -0.13)
  bow.root.rotation.y = Math.PI
  panel.add(walnut.draw(mat), hinge, bow.root)
  const wood = new Paint()
  wood.curved(
    [
      [-0.018, -0.29, -0.26],
      [-0.39, -0.305, -0.26],
      [-0.57, -0.255, -0.22],
      [-0.63, -0.194, -0.22]
    ],
    0.012,
    0x615c58,
    14
  )
  panel.add(wood.draw(mat))
  const sleeve = new Paint()
  sleeve.contour(
    [
      [-0.62, 0.125, 0.134],
      [-0.34, 0.1, 0.103],
      [-0.138, 0.078, 0.079],
      [-0.106, 0.083, 0.081],
      [-0.071, 0.072, 0.076]
    ],
    0x242531
  )
  sleeve.contour(
    [
      [-0.072, 0.065, 0.061],
      [-0.042, 0.059, 0.056]
    ],
    0xf1ede2
  )
  sleeve.contour(
    [
      [-0.043, 0.048, 0.044],
      [0.009, 0.044, 0.042]
    ],
    0xaa6144
  )
  sleeve.contour(
    [
      [-0.03, 0.054, 0.05],
      [-0.019, 0.055, 0.051],
      [0.014, 0.049, 0.046]
    ],
    black
  )
  const cuff = new T.Group(),
    coat = sleeve.draw(mat)
  coat.rotation.z = -Math.PI / 2
  cuff.add(coat)
  const leatherLoop = new Paint()
  leatherLoop.curved(
    [
      [0, 0, 0],
      [-0.1, -0.034, 0.008],
      [-0.156, -0.021, 0.019],
      [-0.17, 0.008, 0.012],
      [-0.119, 0.027, 0.018],
      [0, 0.014, 0.003]
    ],
    0.006,
    leather,
    8,
    30
  )
  const strap = leatherLoop.draw(mat)
  const { wrist, bend } = glove(mat)
  scene.add(panel, wrist, cuff, strap)
  const aim = new T.Vector3(),
    dir = new T.Vector3()
  return (frame: number, aspect: number, reduce: boolean) => {
    const n = clamp((1.48 - aspect) * 1.21, 0, 1)
    const second = frame >= g.return
    const reach = smooth(frame, 53, g.caught),
      grasp = smooth(frame, 56, g.caught + 3)
    const slip = smooth(frame, g.unclasp - 2, g.unclasp + 3),
      brace = smooth(frame, g.rim - 4, g.rim + 1)
    const lose = smooth(frame, g.empty - 11, g.empty),
      open = smooth(frame, g.empty - 3, g.empty + 5)
    const jolt = reduce ? 0 : 0.003 * Math.sin(frame * 0.92)
    const travel = smooth(frame, 204, 228)
    const drag = 0.171 * slip + 1.54 * travel
    panel.position.set(drag, jolt, 0)
    bow.fly(frame / 30, 1)
    const lift = smooth(frame, 60, 67) * (1 - smooth(frame, 190, 196))
    hinge.rotation.x =
      0.99 - 1.12 * lift + 0.14 * Math.sin(frame - 195) * Math.exp(-Math.abs(frame - 195) * 0.2) * slip
    const barY = -0.086 * Math.sin(hinge.rotation.x),
      barZ = 0.033 + 0.086 * Math.cos(hinge.rotation.x)
    mat.uniforms.bar.value.set(drag, barY)
    const wx = mix(-0.61, -0.087, reach)
    const wy = barY + 0.105 + 0.065 * (1 - reach)
    const catchX = Math.min(-0.069, drag - 0.548)
    wrist.position.set(
      mix(mix(wx, -0.4, slip), catchX, brace) + 0.01 * open,
      mix(wy, 0.171 + 0.004 * brace, slip) - 0.042 * open + jolt,
      mix(barZ + 0.044, 0.066, slip) + 0.045 * open
    )
    wrist.rotation.set(
      0.17 + 0.58 * slip - 0.71 * open,
      -0.065 - 0.36 * brace + 0.38 * lose,
      mix(-0.25 - 0.87 * grasp, 0.72, slip) - 0.42 * lose - 0.56 * open,
      'ZYX'
    )
    bend(grasp * (1 - slip) + 0.72 * brace * (1 - lose), 0.24 * (1 - grasp) + 0.13 * slip + 0.87 * open)
    cuff.position.copy(wrist.position)
    dir.set(1, -0.38 + 0.31 * brace - 0.25 * open, -0.086).normalize()
    cuff.quaternion.setFromUnitVectors(axis, dir)
    strap.position.copy(wrist.position)
    strap.position.y -= 0.037
    strap.position.z += 0.017
    strap.rotation.z = 0.29 + slip * 0.45 + open * 0.75 + 0.093 * Math.sin(frame * 0.39)
    mat.uniforms.shadow.value.copy(wrist.position).add(dir.multiplyScalar(0.075))
    const focus = second ? -0.089 - 0.112 * slip + 0.222 * travel : 0
    aim.set(focus, second ? 0.046 + 0.088 * slip : 0.02, 0)
    const distance = (second ? 0.874 : 0.782) + 0.806 * n
    camera.aspect = aspect
    camera.position.set(focus - 0.175, 0.209 + aim.y, distance)
    camera.lookAt(aim)
    camera.rotateZ(0.078 + jolt * 0.96)
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
}

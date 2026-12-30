import * as T from 'three'
import { mix, random, smooth } from './course.ts'
import { noise, tau } from './paint.ts'
import { baseHeight, courseLength, trackCenter, trainCrossing } from './starlightCourse.ts'

// Summit station, lateral offset, relief above the piste and length of
// the descending spur. A low spur can pass in front of a much taller horn.
const summits = [
  [206, 116, 113, 96],
  [298, -107, 185, 149],
  [345, -58, 79, 98],
  [379, 80, 142, 115],
  [467, -72, 114, 101],
  [554, 161, 254, 191],
  [604, -168, 207, 185],
  [745, -105, 113, 117],
  [812, 103, 149, 166],
  [910, 154, 177, 126],
  [955, -151, 224, 174],
  [1014, 63, 101, 85],
  [1129, -83, 144, 103],
  [1225, 140, 222, 154],
  [1344, -172, 216, 166],
  [1390, 73, 93, 94],
  [1471, -82, 127, 120],
  [1586, 119, 184, 127],
  [1659, -116, 177, 137],
  [1734, -74, 92, 96],
  [1773, 101, 112, 113],
  [1852, -142, 197, 155],
  [1933, 118, 148, 131],
  [1992, -87, 67, 127],
  [2054, 131, 65, 124],
  [2161, -137, 111, 142],
  [2238, 179, 168, 185],
  [2583, 87, 129, 181],
  [3041, -115, 339, 290],
  [3250, -362, 491, 442],
  [3537, 219, 520, 504],
  [3721, -15, 474, 435]
]

export function alpineRange(night: { value: number }) {
  const vertices: number[] = []
  const heights: number[] = []
  const faces: number[] = []
  const sectors = 32
  const levels = 14
  for (const [station, offset, rise, length] of summits) {
    const rand = random(station * 187)
    const side = Math.sign(offset)
    // The divide beyond the finish can extend across the centreline.
    const distant = station - 2 * length > courseLength
    const width = Math.abs(offset) - 27
    const summit = heights.length
    const top = baseHeight(station) + rise
    vertices.push(trackCenter(station) + offset, top, -station)
    heights.push(1)
    const phase = tau * rand()
    const tilt = rand() - 0.5
    const rake = (rand() - 0.25) * 0.59
    const scoop = 0.22 * rand()
    const teeth = 3 + Math.floor(rand() * 4)
    const crags = Array.from({ length: sectors }, () => rand() - 0.5)
    // Creases run from summit to valley floor. The lee face widens into
    // a snow fan while the windward side breaks into steep buttresses.
    for (let row = 1; row <= levels; row++) {
      for (let col = 0; col < sectors; col++) {
        const t = (row + 0.62 * (rand() - 0.5)) / levels
        const a = (col * tau) / sectors + phase + 0.35 * Math.sin(5 * t + phase)
        const ribs = Math.sin(a * teeth + phase) + 0.6 * Math.sin(a * 9 + t) + 1.15 * crags[col]
        const reach = t + (1 - t) * scoop * smooth(t, 0, 0.16)
        const r = reach * (1 + 0.19 * ribs + 0.13 * Math.sin(t * 14 + a) + 0.18 * (rand() - 0.5))
        const s = station + length * r * (Math.sin(a) + tilt)
        const flank = Math.cos(a) * r + rake * t - 0.33 * t * t
        const dist = distant
          ? Math.abs(offset) + length * flank
          : 27 + width * (flank < 0 ? Math.exp(1.17 * flank) : 1 + flank)
        // Leave the transverse viaduct and its tunnel mouth in the open.
        const recess = side < 0 ? 65 * (1 - smooth(Math.abs(s - trainCrossing.s), 26, 123)) : 0
        const x = trackCenter(s) + side * dist - recess
        const ledge = 0.061 * Math.sin(25 * t + phase + a * 2) + 0.084 * (rand() - 0.5)
        const y = top - rise * (t + ledge * smooth(t, 0, 0.2))
        vertices.push(x, mix(y, baseHeight(s) - 70, smooth(t, 0.68, 1)), -s)
        heights.push(1 - t)
        const current = summit + 1 + (row - 1) * sectors + col
        const next = current + (col + 1 === sectors ? 1 - sectors : 1)
        const a0 = side > 0 ? current : next
        const a1 = side > 0 ? next : current
        if (row === 1) faces.push(summit, a0, a1)
        else faces.push(a0 - sectors, a0, a1, a0 - sectors, a1, a1 - sectors)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('height', new T.Float32BufferAttribute(heights, 1))
  g.setIndex(faces)
  g.computeVertexNormals()
  const material = new T.ShaderMaterial({
    uniforms: { night },
    vertexShader: `
      attribute float height;
      varying float h;
      varying vec3 v, N;
      void main() {
        v=position; N=normal; h=height;
        // Keep the distant divide behind the ski area but inside the
        // 870m sky dome. The viewing direction and parallax stay exact.
        vec3 ray=v-cameraPosition;
        float d=length(ray);
        float far=max(0.,d-600.);
        float depth=min(d,600.)+250.*far/(250.+far);
        gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+ray*(depth/d),1.);
      }`,
    fragmentShader: `
      varying float h;
      varying vec3 v, N;
      uniform float night;
      ${noise}
      void main() {
        float d=distance(v,cameraPosition);
        vec3 facet=normalize(cross(dFdx(v),dFdy(v)));
        vec3 n=normalize(mix(normalize(N),facet,.34));
        vec2 cut=vec2(.78*v.x+.57*v.z+.29*v.y,.78*v.y-.34*v.x+.18*v.z);
        float moraine=brush(cut*vec2(.056,.042));
        float wash=brush(cut*vec2(.18,.12)+1.31*moraine);
        float seam=brush(cut*vec2(.64,.23)+1.6*wash);
        float grain=brush(cut*vec2(1.32,.74)+.9*seam);
        float fleck=.24*(moraine-.5)+.21*(wash-.5)+.16*(seam-.5)+.10*(grain-.5);
        float light=smoothstep(-.22,.6,dot(n,normalize(vec3(-.79,.46,.19)))+fleck);
        // Snow holds on shelves and the high crest. Raking light catches
        // the exposed edges of the slate, even in the blue of polar night.
        float frost=smoothstep(.32,.51,n.y*.52+h*.41+fleck);
        vec3 rock=mix(vec3(.15,.23,.38),vec3(.43,.56,.7),light);
        vec3 snow=mix(vec3(.54,.69,.88),mix(vec3(1.04,.94,.84),vec3(.65,1.,1.),night),light);
        float shoulder=1.-smoothstep(154.,412.,-v.z);
        vec3 slate=mix(vec3(.332,.406,.621),vec3(.578,.659,.839),light);
        vec3 drift=mix(vec3(.654,.716,.934),vec3(1.,.915,.824),light);
        vec3 c=mix(rock,snow,frost)+fleck*.47;
        c=mix(c,mix(slate,drift,.39+.61*frost)+.45*fleck,shoulder);
        vec3 mist=mix(vec3(.797,.84,.95),vec3(.36,.53,.76),night);
        float air=.38*smoothstep(50.,635.,d)+.29*smoothstep(660.,1600.,d);
        c=mix(c,mist,air);
        float plume=brush(vec2(.023*v.x+.011*v.z,.092*v.y));
        float cloud=1.-smoothstep(.04,.69,h+.22*fleck+.16*(plume-.5));
        float depth=smoothstep(64.,536.,d);
        c=mix(c,mix(vec3(.99,.95,.94),vec3(.65,.74,.91),night),cloud*(.29+.57*depth));
        gl_FragColor=vec4(c,1.);
      }`
  })
  return new T.Mesh(g, material)
}

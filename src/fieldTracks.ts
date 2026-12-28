import * as T from 'three'
import type { FieldSkier } from './fieldSkier.ts'

export function trail(scene: T.Scene, color: number) {
  // Retain actual tracks for a full turn and a second pass over the drawing.
  const count = 2400,
    mesh = new T.PlaneGeometry(1, 1, 1, count - 1)
  const pos = mesh.getAttribute('position')
  const shade = new T.BufferAttribute(new Float32Array(2 * count), 1)
  mesh.setAttribute('tint', shade)
  const path = new T.Mesh(
    mesh,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { ink: { value: new T.Color(color) } },
      vertexShader: `
      varying float u,v,a;attribute float tint;
      void main(){
        u=uv.x*2.-1.;
        v=uv.y;
        a=tint;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying float u,v,a;uniform vec3 ink;
      void main(){
        if(a<-.94){
          // A short brush of colour follows the real flight path across
          // the train, even when the other skier is seen from below.
          float fly=smoothstep(.925,.995,v);
          float line=1.-smoothstep(.12,.98,abs(u));
          gl_FragColor=vec4(mix(ink,vec3(1.,.98,.77),.5*line*line),fly*line*.74);
          return;
        }
        if(a<.6)discard;
        float line=1.-smoothstep(.042,.16,abs(abs(u)-.58));
        float flare=1.-smoothstep(.0,.022,1.-v);
        gl_FragColor=vec4(mix(ink,vec3(1.,.94,.72),flare*.78),
          (.19+.55*line)*smoothstep(.0,.38,v)*(1.-smoothstep(.75,1.,abs(u))));
      }`
    })
  )
  path.frustumCulled = false
  scene.add(path)
  // A chairlift is a break in the strip. Disconnect the two triangles
  // across each break, keeping the previous run visible down the valley.
  const faces = mesh.getIndex()!
  const breaks: number[] = []
  function join(row: number, connected: boolean) {
    const a = row * 2
    const b = connected ? a + 2 : a
    faces.set([a, b, a + 1, b, b + 1, a + 1], row * 6)
    faces.needsUpdate = true
  }
  let x0 = 0,
    z0 = 0,
    rows = 0
  return (at: FieldSkier, air: boolean) => {
    const { x, z, heading } = at
    const d = Math.hypot(x - x0, z - z0)
    if (rows && d < 0.36) return
    x0 = x
    z0 = z
    for (let i = breaks.length - 1; i >= 0; i--) {
      join(breaks[i], true)
      if (++breaks[i] === count - 1) breaks.splice(i, 1)
      else join(breaks[i], false)
    }
    if (rows && d > 5) {
      breaks.push(0)
      join(0, false)
    }
    pos.array.copyWithin(6, 0, pos.array.length - 6)
    shade.array.copyWithin(2, 0, shade.array.length - 2)
    const s = Math.sin(heading),
      c = Math.cos(heading)
    const soaring = air && at.jump === 'roof'
    for (let i = 0; i < 2; i++) {
      const offset = (i - 0.5) * (soaring ? 1.3 : 0.78)
      const a = x - 0.77 * s + c * offset,
        b = z + 0.77 * c + s * offset
      pos.setXYZ(i, a, soaring ? at.y + 0.15 : at.surface(a, b) + 0.047, b)
      shade.setX(i, soaring ? -1 : air ? 0 : 1)
    }
    pos.needsUpdate = shade.needsUpdate = true
    rows = Math.min(count, rows + 1)
    mesh.setDrawRange(0, (rows - 1) * 6)
  }
}

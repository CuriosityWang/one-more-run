import * as T from 'three'
import type { FieldSkier } from './fieldSkier'

export function shadowDisk(scene: T.Scene, height: (s: number, x: number) => number) {
  const disk = new T.Mesh(
    new T.PlaneGeometry(1.8, 3.6).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { light: { value: 1 } },
      vertexShader: `varying vec2 p; void main(){ p=2.*uv-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 p; uniform float light; void main(){ gl_FragColor=vec4(.22,.32,.52,(1.-smoothstep(.04,1.,length(p)))*light); }`
    })
  )
  scene.add(disk)
  return (at: FieldSkier) => {
    const lift = at.upper >= 0 ? 0 : at.pose.lift
    disk.position.set(at.x + 0.09 + lift * 0.35, at.ground + 0.05, at.z + 0.04 + lift * 0.15)
    disk.rotation.set(
      Math.atan((height(at.s + 1, at.x) - height(at.s - 1, at.x)) * 0.5),
      -at.heading,
      0,
      'YXZ'
    )
    disk.visible = lift < 4.5 && at.state !== 'rescue'
    disk.material.uniforms.light.value = Math.max(0.08, 0.42 - lift * 0.09)
  }
}

export function disposeViews(...scenes: T.Scene[]) {
  const materials = new Set<T.Material>()
  for (const s of scenes) {
    s.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Sprite || o instanceof T.Points) {
        if (o instanceof T.InstancedMesh) o.dispose()
        if (!(o instanceof T.Sprite)) o.geometry.dispose()
        materials.add(o.material)
      }
    })
  }
  for (const m of materials) {
    if ('map' in m && m.map instanceof T.CanvasTexture) m.map.dispose()
    m.dispose()
  }
}

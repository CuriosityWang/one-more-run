import * as T from 'three'
import { banks, centre, debrisCenter, height, random, smooth } from './course'
import type { Run } from './race'
import { Paint, tau, noise } from './paint'

// The intact drift and the pieces it breaks into share a fixed origin on the slope.
// Motion uses course time so pausing or replaying cannot age a cloud of snow.
export function snowBanks(run: Run, material: T.Material) {
  const group = new T.Group()
  const rng = random(714)
  const wood = new Paint()
  // Finer grains mix with broad translucent puffs, all travelling through
  // the same space as the splinters. Fade before crossing the camera.
  const powder = new T.PlaneGeometry(2, 2)
  const frost = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 offset; varying float density,seed;
      void main(){
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        float r=length(instanceMatrix[0].xyz);
        seed=float(gl_InstanceID)*3.7;
        offset=position.xy;
        center.xy+=offset*r;
        density=(1.-.58*smoothstep(.05,.62,r))*smoothstep(.7,3.2,-center.z);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `varying vec2 offset; varying float density,seed;
      ${noise}
      void main(){
        float puff=brush(offset*4.7+seed);
        float alpha=(1.-smoothstep(.08,.92,length(offset)+.33*(puff-.5)))*density;
        vec3 c=mix(vec3(.78,.85,.94),vec3(.986,.997,1.),puff*.55+.25+.24*offset.y);
        gl_FragColor=vec4(c,alpha);
      }`
  })
  wood.pole([0, -1, 0], [0, 1, 0], 0.116, 0x5a372c, 0.08, 6)
  wood.pole([0, 0.33, 0], [0.12, 0.95, 0.1], 0.092, 0xeadeca, 0.012, 4)
  const timber = wood.geometry()
  const m = new T.Matrix4(),
    rot = new T.Euler(),
    scale = new T.Vector3()
  const debris = banks.map(({ side, s }, j) => {
    const plow = new Paint()
    for (let k = 0; k < 34; k++) {
      const x = side * (2.81 + rng() * 4.14),
        z = (rng() - 0.5) * 2.12
      const r = 0.45 + rng() * 0.47
      plow.oval(
        [x, 0.14 + z * 0.23 + 0.12 * (Math.abs(x) - 3), z],
        [1.16 * r, r, r * 1.14],
        k % 3 ? 0xe6edf8 : 0xc5d6e8,
        [0, rng(), -0.15 * side],
        8
      )
    }
    for (let k = 0; k < 3; k++) {
      const x = side * (3.1 + k * 1.47)
      plow.pole([x, -0.13, 0.22], [x - 0.25 * side, 0.92 + 0.22 * k, 0.42], 0.123, 0x554137, 0.086, 7)
      plow.oval([x - 0.25 * side, 0.93 + 0.22 * k, 0.41], [0.15, 0.088, 0.15], 0xf2f3fa, undefined, 7)
    }
    plow.pole([2.49 * side, 0.613, 0.39], [6.93 * side, 1.32, 0.54], 0.137, 0x583d32, 0.081, 8)
    plow.pole([2.58 * side, 0.721, 0.39], [6.91 * side, 1.414, 0.54], 0.103, 0xf3f6ff, 0.062, 7)
    const mound = plow.draw(material)
    const fragments = new T.InstancedMesh(timber, material, 9)
    const flakes = new T.InstancedMesh(powder, frost, 186)
    const models = [fragments, flakes]
    for (const item of models) {
      item.frustumCulled = false
      item.visible = false
    }
    const cluster = new T.Group()
    cluster.position.set(centre(s, 3), height(s, 3), -s)
    cluster.add(mound, ...models)
    group.add(cluster)
    const pieces = models.map((model) =>
      Array.from({ length: model.count }, (_, i) => ({
        x: (rng() - 0.5) * 2.78,
        z: (rng() - 0.5) * 1.48,
        y: 0.33 + rng() * 0.5,
        vy: 1.6 + rng() * 5.38,
        vz: rng() * 7.2 - 5.6,
        spin: tau * rng(),
        spread: rng() - 0.5,
        cloud: model === flakes && i % 6 === 0,
        r: model === fragments ? 0.16 + 0.38 * rng() : 0.022 + 0.096 * rng() ** 3 + (i % 6 === 0 ? 0.72 : 0)
      }))
    )
    return { side, j, mound, models, pieces }
  })
  return {
    group,
    update() {
      for (const { side, j, mound, models, pieces } of debris) {
        const mark = run.collisions[j]
        const t = run.time - mark.at
        mound.visible = mark.at < 0
        models.forEach((model, k) => {
          model.visible = !mound.visible && t < 1.5
          if (!model.visible) return
          const mid = debrisCenter(side, t)
          pieces[k].forEach((p, n) => {
            const z = p.z + t * p.vz,
              x = mid + p.x + t * p.spread * 4.1
            const y = Math.max(0, p.y + p.vy * t - 5.4 * t * t) + z * 0.246
            const growth = p.cloud ? 0.45 + smooth(t, 0, 0.55) : 1
            const size = p.r * growth * (1 - smooth(t, 0.69, 1.5))
            rot.set(t * 5 + p.spin, p.spin * 0.32, t * (0.42 + p.spin))
            m.makeRotationFromEuler(rot).scale(scale.setScalar(size)).setPosition(x, y, z)
            model.setMatrixAt(n, m)
          })
          model.instanceMatrix.needsUpdate = true
        })
      }
    },
    dispose() {
      for (const d of debris) {
        d.mound.geometry.dispose()
        d.models.forEach((m) => m.dispose())
      }
      frost.dispose()
      powder.dispose()
      timber.dispose()
    }
  }
}

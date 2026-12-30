import * as T from 'three'
import { random } from './course.ts'
import { shoulder, span, wheelRadius } from './liftPath.ts'
import { buildForest } from './starlightScenery'
import { noise } from './paint.ts'

export function stationRidge(mountain: T.Texture, atlas: T.Texture) {
  const terrain = new T.PlaneGeometry(346, 308, 173, 154).rotateX(-Math.PI / 2).translate(75, 0, -90)
  const p = terrain.getAttribute('position')
  for (let i = 0; i < p.count; i++) p.setY(i, shoulder(p.getX(i), -p.getZ(i)))
  terrain.computeVertexNormals()
  const fog = { value: 0 },
    fade = { value: 0 },
    gold = { value: 0 },
    day = { value: 0 }
  const slope = new T.Mesh(
    terrain,
    new T.ShaderMaterial({
      transparent: true,
      uniforms: { mountain: { value: mountain }, fog, fade, gold, day },
      vertexShader: `
    varying vec3 v,n;
    void main(){
      v=position;
      n=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec3 v,n;
    uniform sampler2D mountain;
    uniform float fog,fade,gold,day;
    ${noise}
    void main(){
      vec2 face=vec2(.65*v.x-.56*v.z-.19*v.y,v.y);
      float wash=brush(face*vec2(.17,.09))-.5;
      float grain=brush(face*vec2(1.1,.75)+wash*1.6)-.5;
      vec2 tex=vec2(.535+face.x*.00095,.41+v.y*.00184)+wash*.005;
      vec4 rock=texture2D(mountain,tex);
      float relief=.53*wash+.32*grain+.58*(rock.r-.53);
      vec3 N=normalize(n);
      float light=dot(N,normalize(vec3(-.84,.34,.49)))+.47*relief;
      float sun=smoothstep(.27,.68,light);
      float snow=smoothstep(.33,.84,N.y+.4*relief+.13*smoothstep(37.,88.,v.y));
      vec3 shade=mix(vec3(.15,.25,.38),vec3(.59,.7,.85),snow);
      vec3 lit=mix(vec3(.47,.52,.61),vec3(1.,.96,.88),snow);
      vec3 c=mix(shade,lit,sun)+.23*relief;
      vec3 ice=rock.rgb*(.75+.26*sun)+.062;
      c=mix(c,ice,rock.a*(.17+.47*smoothstep(14.,71.,v.y)));
      float rim=smoothstep(40.,68.,v.y+10.*relief)*sun*gold;
      c=mix(c,vec3(1.,.714,.369)+relief*.18,rim*.83);
      float mist=1.-smoothstep(-13.,47.,v.y);
      c=mix(c,mix(vec3(.64,.74,.87),vec3(.84,.89,.96),day),.08+.54*mist);
      c=mix(c,vec3(.896,.924,.96),1.-smoothstep(-84.,-6.,v.y));
      // The distant sky disappears behind mist before any rock or trees
      // resolve. The crags themselves never show the second skyline.
      float wind=.55*brush(face*.031)+.31*brush(face*.084)+.14*brush(face*.21);
      vec3 air=mix(vec3(.84,.883,.929),vec3(.53,.652,.791),smoothstep(-20.,115.,v.y));
      air+=.14*(wind-.5)+.066*relief+.075*(sun-.45);
      float bank=fog+.07*(wind-.5)+.32*(smoothstep(18.,110.,v.y)-.5)+.00085*(v.x-65.);
      float cover=smoothstep(-.091,.072,bank);
      float detail=smoothstep(.063,.335,bank);
      gl_FragColor=vec4(mix(air,c,.69*detail+.31*fade),cover);
    }`
    })
  )
  slope.renderOrder = -8.7
  // A small forest gives the shelf a readable scale against the glacier.
  const trees = []
  const rand = random(731)
  for (let j = 0; j < 870; j++) {
    const x = rand() * 196 - 74,
      s = 25 + 154 * rand()
    const y = shoulder(x, s)
    if (
      y < -5 ||
      Math.abs(x - wheelRadius) < 12 ||
      (x < 24 && Math.abs(s - span - 8.4) < 8) ||
      (y > 49 && rand() > 0.25)
    )
      continue
    trees.push({ x, y: y - 0.5, z: -s, size: 3.1 + 6.7 * rand() })
  }
  const group = new T.Group()
  group.add(slope)
  buildForest(group, trees, atlas, fade).upload()
  return { group, fog, fade, gold, day }
}

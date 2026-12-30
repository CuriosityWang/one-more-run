import * as T from 'three'
import { mix, smooth } from './course'
import { noise } from './paint'
import { firstSun, fullSun } from './zenCourse'

// Re-light one painting in world space. Bright ice catches a low sun first,
// the deep blue rock and the lee face stay cold as the light moves down.
export function sunrise(scene: T.Object3D, painting: T.Texture) {
  const u = {
    mountain: { value: painting },
    time: { value: 0 },
    rise: { value: 0 },
    day: { value: 0 },
    morning: { value: 0 },
    visible: { value: 1 },
    centre: { value: 0 },
    span: { value: 0.51 },
    elevation: { value: 0.34 }
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(855, 40, 22),
    new T.ShaderMaterial({
      uniforms: u,
      side: T.BackSide,
      depthWrite: false,
      transparent: true,
      // Leave the sky's alpha clear for the post pass. Only the skiers,
      // trees and piste need the valley's cold blue shadow.
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec3 dir;
    void main(){
      dir=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec3 dir;
    uniform sampler2D mountain;
    uniform float time, rise, day, morning, visible, centre, span, elevation;
    ${noise}
    float vapour(vec2 q) {
      return .53*brush(q) + .26*brush(q*2.14+15.) + .14*brush(q*4.89) + .07*brush(q*10.6);
    }
    vec3 skyLight(vec2 p) {
      float high = smoothstep(.03, .59, p.y);
      vec3 night=mix(vec3(.41,.493,.65), vec3(.012,.045,.158), high);
      vec3 dawn=mix(vec3(.995,.764,.636), vec3(.208,.438,.687), high);
      vec3 blue=mix(vec3(.78,.88,.957), vec3(.016,.397,.785), high);
      // The rising sun is off camera to the left. The warm end of the
      // horizon and the light on the ridges share this direction.
      float east=1.-smoothstep(-.86,.62,p.x);
      dawn+=vec3(.102,.056,.017)*(east-.47)*(1.-high);
      vec3 c=mix(mix(night,dawn,morning),blue,day);
      vec2 grid=p*66.;
      float bright=hash(floor(grid));
      vec2 star=fract(grid)-.23-.54*vec2(bright,hash(floor(grid)+3.));
      float speck=smoothstep(.83,1.,bright)*(1.-smoothstep(.014,.092,length(star)));
      c+=vec3(.85,.89,1.)*speck*(1.-morning)*smoothstep(.08,.4,p.y);
      // A thin banner cloud catching the first sunlight above the crest.
      float h=p.y-elevation;
      float a=p.x-.014*time;
      float w=vapour(vec2(a*4.,h*31.));
      float plume=h-.017-.019*sin(8.*p.x+.75)-.055*(w-.5);
      float shape=1.-smoothstep(.09,1.1,length(vec2((p.x-.127)*3.25,plume*19.)));
      float feather=vapour(vec2(a*13.,plume*137.));
      float cap=smoothstep(.10,.81,shape+.41*(feather-.51)+.24*(w-.5));
      vec3 cloud=mix(vec3(.344,.383,.529),vec3(1.15,.54,.21),smoothstep(-.032,.017,plume+.048*(feather-.5)));
      cloud+=.18*(feather-.47)+.17*(w-.46);
      cloud=mix(vec3(.4,.48,.63),cloud,smoothstep(.0,.53,morning));
      cloud=mix(cloud,vec3(.88,.92,.98)+.32*(feather-.57),day);
      float streak=vapour(vec2(a*3.3,(p.y+.093*p.x)*47.+w*.42));
      vec3 cirrus=mix(vec3(.827,.79,.887),vec3(1.,.784,.637),morning*(1.-day));
      c=mix(c,cirrus,smoothstep(.51,.9,streak)*.4);
      return mix(c,cloud,cap*(.24+.74*morning-.57*day));
    }
    vec3 alpenglow(vec2 uv, vec3 rock){
      float face=smoothstep(.35,1.04,rock.r);
      float ice=dot(rock,vec3(.54,.37,.09));
      float shadow=smoothstep(.19,.85,ice);
      // Relief casts an irregular shadow along the buttresses. Keep
      // the highest tip first even on a shadow-facing side of the crown.
      float depth=1.-uv.y;
      float crevasse=.051*(brush(uv*vec2(52.,9.))-.45)+.034*(brush(uv*98.)-.5);
      float slope=.15*(uv.x-.5)+.11*(.5-face);
      float shelf=depth+smoothstep(.02,.25,depth)*(slope+crevasse+.029*sin(uv.x*35.));
      float gold=1.-smoothstep(rise-.049,rise+.017,shelf);
      vec3 shade=mix(vec3(.021,.048,.136)+rock*vec3(.352,.421,.54),
        vec3(.028,.076,.183)+rock*vec3(.565,.62,.71),morning);
      vec3 edge=mix(vec3(.196,.071,.143),vec3(.991,.311,.046),shadow);
      vec3 sun=mix(edge,vec3(1.17,.714,.035),face)+vec3(.05,.31,.34)*(ice-.53);
      float tip=smoothstep(.957,.998,uv.y);
      float lit=gold*(.19+.81*smoothstep(.18,.59,ice)+.23*tip);
      vec3 c=mix(shade,sun,min(1.,lit));
      c+=gold*tip*vec3(.21,.124,.092);
      c+=vec3(.21,.09,.044)*smoothstep(.0,.03,rise)*exp(-abs(shelf-rise)*17.)*face;
      c+=gold*smoothstep(.944,1.,ice)*vec3(.21,.062,.128);
      return mix(c,rock,day);
    }
    void main(){
      vec3 ray=normalize(dir);
      vec2 p=vec2(atan(ray.x,-ray.z)-centre,asin(ray.y));
      float depth=elevation-p.y;
      vec2 uv=vec2(.504+p.x/(3.*span),1.-depth/span);
      vec3 c=skyLight(p);
      // The distant ends fall behind the nearer blue ridges.
      float edge=smoothstep(.385,.54,abs(uv.x-.5));
      uv.y+=.24*edge;
      uv.x=1.-abs(1.-abs(uv.x));
      vec4 rock=texture2D(mountain,uv);
      float mask=smoothstep(.13,.79,rock.a)*step(uv.y,1.);
      vec3 blue=alpenglow(uv,rock.rgb);
      vec3 haze=mix(vec3(.204,.32,.48),vec3(.675,.779,.893),day);
      blue=mix(blue,haze,.5*(1.-smoothstep(.04,.39,uv.y))+.12*edge);
      c=mix(c,blue,mask);
      // Wisps travel through the saddles well below the snow line.
      float wisp=vapour(vec2(p.x*4.1-time*.036,p.y*35.+.53*sin(p.x*16.)));
      float band=1.-smoothstep(.018,.125,abs(p.y-.016-.036*sin(6.*p.x)));
      c=mix(c,mix(vec3(.557,.665,.78),vec3(.995,.929,.88),morning),band*smoothstep(.38,.78,wisp)*.68);
      // Let the painted foothills recede into the same mist as the piste.
      float cloudBase=p.y+.039*(wisp-.5);
      float distanceFog=1.-smoothstep(-.139,.062,cloudBase);
      vec3 valley=mix(vec3(.449,.581,.758),vec3(.905,.926,.974),day);
      c=mix(c,valley,distanceFog);
      // Hand off across a strip of open sky at the trailing edge. Opaque
      // rock stays in front of the next skyline as we pass the lift.
      float turn=smoothstep(.3,.68,centre);
      float border=smoothstep(-1.10,-.68,p.x);
      gl_FragColor=vec4(c,visible*mix(1.,border,turn));
    }`
    })
  )
  sky.renderOrder = -9.5
  scene.add(sky)
  return {
    light(t: number, daylight: number, opacity: number, low: boolean) {
      sky.visible = opacity > 0
      u.visible.value = opacity
      u.day.value = daylight
      u.morning.value = smooth(t, 0, fullSun)
      u.rise.value = mix(-0.04, 0.56, smooth(t, firstSun - 1.15, fullSun)) + 0.36 * daylight
      u.time.value = low ? 0 : t
    },
    place(cam: T.Camera, azimuth: number, elevation: number, span: number) {
      sky.position.copy(cam.position)
      u.centre.value = azimuth
      u.elevation.value = elevation
      u.span.value = span
    }
  }
}

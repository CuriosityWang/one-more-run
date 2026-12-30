import * as T from 'three'
import { mix, smooth } from './course.ts'
import { noise, vignette } from './paint.ts'
import { followLift } from './fieldView.ts'
import { firstSun, fullSun } from './zenCourse.ts'
import { baseHeight, groundY, starlightCliffs, summitVisibility, trackSlopeX } from './starlightCourse.ts'

// Re-light one painting in world space. Bright ice catches a low sun first,
// the deep blue rock and the lee face stay cold as the light moves down.
export function sunrise(scene: T.Object3D, painting: T.Texture, target?: T.WebGLRenderTarget) {
  if (target) target.depthTexture = new T.DepthTexture(1, 1)
  const u = {
    mountain: { value: painting },
    depth: { value: target?.depthTexture },
    unproject: { value: new T.Matrix4() },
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
    target ? new T.PlaneGeometry(2, 2) : new T.SphereGeometry(855, 40, 22),
    new T.ShaderMaterial({
      uniforms: u,
      defines: target ? { DOWNHILL: 1 } : {},
      side: target ? T.FrontSide : T.BackSide,
      depthTest: !target,
      depthWrite: false,
      transparent: true,
      // Leave the sky's alpha clear for the post pass. Only the skiers,
      // trees and piste need the valley's cold blue shadow.
      blending: target ? T.NormalBlending : T.CustomBlending,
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
    #ifdef DOWNHILL
      uniform mat4 unproject;
      uniform sampler2D depth;
    #endif
    uniform float time, rise, day, morning, visible, centre, span, elevation;
    ${noise}
    // The peak is at (1466,129) on the 2172 x 724 panorama. Coordinates
    // are in the landscape, so the reflected view has the same sunrise.
    const vec2 horn=vec2(.675,.822);

    vec3 firstLight(vec3 paint,vec2 uv,float sky){
      float light=dot(paint,vec3(.29,.58,.13));
      // The snowfields facing left were painted in peach. The reverse
      // slopes, snow gullies and deep cuts in the rock stay ultramarine.
      float ice=smoothstep(.44,.97,paint.r);
      float face=smoothstep(-.175,.102,paint.r-paint.b)*ice;
      float rib=brush(uv*vec2(89.,23.))-.5;
      float shelf=horn.y-uv.y;
      shelf+=smoothstep(.012,.19,shelf)*(.067*(.5-face)+.039*rib+.017*sin(uv.x*86.));
      float gold=1.-smoothstep(rise-.032,rise+.012,shelf);
      float crest=(1.-sky)*smoothstep(.33,.56,uv.y);
      vec3 cold=vec3(.032,.065,.173)+vec3(.30,.367,.466)*light;
      cold=mix(cold,paint*vec3(.875,.897,.957)+vec3(.011,.027,.046),morning);
      vec3 fire=paint*mix(vec3(1.17,.715,.312),vec3(1.05,.938,.786),morning);
      fire+=vec3(.048,.018,.005)+vec3(.024,.041,.071)*rib;
      vec3 snow=mix(cold,fire,gold*crest*face);
      snow+=vec3(.048,.019,.006)*gold*crest*ice;
      vec3 night=vec3(.015,.039,.121)+light*vec3(.285,.318,.43);
      float east=1.-smoothstep(.26,.85,uv.x);
      float dawn=(1.-smoothstep(.54,.91,uv.y))*(.45+.55*east);
      vec3 atmosphere=mix(night,paint*vec3(.92,.913,.929),morning);
      atmosphere+=vec3(.119,.05,.012)*dawn*morning;
      return mix(mix(snow,atmosphere,sky),paint,day);
    }

    void main(){
      #ifdef DOWNHILL
      // Reconstruct a ray through this particular lens, including camera
      // roll and split-screen aspect, from the game's existing depth buffer.
      float z=texture2D(depth,dir.xy*.5+.5).r;
      vec4 at=unproject*vec4(dir.xy,2.*z-1.,1.);
      float r=length(at.xyz)/at.w;
      float mist=smoothstep(43.,131.,r);
      if (mist<=.001) discard;
      vec3 ray=normalize(at.xyz);
      #else
      vec3 ray=normalize(dir);
      #endif
      float bearing=mod(atan(ray.x,-ray.z)-centre+3.141593,6.283186)-3.141593;
      vec2 p=vec2(bearing,asin(ray.y)-elevation);
      vec2 uv=horn+p/vec2(3.*span,span);
      // Extend the low outlying ranges behind wide and turning views.
      float wing=smoothstep(.36,.53,abs(uv.x-.5));
      vec2 sampleAt=vec2(1.-abs(mod(uv.x,2.)-1.),uv.y+.067*wing);
      vec3 paint=texture2D(mountain,sampleAt).rgb;
      float high=smoothstep(.93,1.015,sampleAt.y);
      vec3 clear=mix(vec3(.228,.482,.86),vec3(.094,.315,.667),smoothstep(1.,1.38,sampleAt.y));
      paint=mix(paint,clear,high);
      #ifdef DOWNHILL
      vec3 c=paint;
      #else
      float ridge=max(.552,.822-1.79*abs(sampleAt.x-.675));
      ridge=max(ridge,.68-1.15*abs(sampleAt.x-.84));
      float sky=smoothstep(ridge-.019,ridge+.058,sampleAt.y);
      vec3 c=firstLight(paint,sampleAt,sky);
      vec2 grid=p*68.;
      float bright=hash(floor(grid));
      vec2 star=fract(grid)-.23-.54*vec2(bright,hash(floor(grid)+3.));
      float speck=smoothstep(.82,1.,bright)*(1.-smoothstep(.01,.092,length(star)));
      c+=vec3(.79,.86,1.)*speck*(1.-morning)*sky;
      #endif
      // A single disc, on the luminous side of the range. Angular distance
      // makes the sun circular on widescreen, portrait and the two lenses.
      float height=mix(.512,.687,smoothstep(.55,1.,morning))+.067*day;
      float sunY=elevation+(height-horn.y)*span;
      #ifdef DOWNHILL
      float sunX=mix(-.248,-.391,smoothstep(.61,.755,span));
      #else
      float sunX=centre+(.294-horn.x)*3.*span;
      #endif
      vec3 sun=vec3(sin(sunX)*cos(sunY),sin(sunY),-cos(sunX)*cos(sunY));
      float d=distance(ray,sun);
      float dawn=smoothstep(.56,.97,morning)*(1.-smoothstep(.44,.72,centre)*(1.-step(2.8,centre)));
      c+=vec3(.385,.176,.034)*exp(-d*12.)*dawn;
      c=mix(c,vec3(1.,.796,.448),.74*exp(-d*d*350.)*dawn);
      float disc=1.-smoothstep(.014,.016,d);
      c=mix(c,vec3(1.,.998,.927),disc*dawn*smoothstep(.544,.556,uv.y));

      // Moving mist joins the painted foothills to the real banks.
      vec2 wind=vec2(uv.x*16.-.052*time,uv.y*38.);
      float fog=.68*brush(wind)+.32*brush(wind*2.7);
      float wisps=1.-smoothstep(.012,.088,abs(uv.y-.32-.022*sin(17.*uv.x)));
      c=mix(c,vec3(.979,.912,.904),wisps*smoothstep(.51,.83,fog)*.29*morning);
      vec3 air=mix(vec3(.295,.429,.641),vec3(.784,.826,.947),morning);
      float folds=.52*brush(wind*.54)+.30*fog+.18*brush(wind*vec2(2.1,4.3));
      float bottom=uv.y+.154*(folds-.5)+.016*sin(uv.x*57.);
      float low=1.-smoothstep(.0,.071,min(bottom,uv.y));
      vec3 cloud=mix(vec3(.587,.677,.887),vec3(1.,.937,.883),smoothstep(.15,.82,folds));
      c=mix(c,mix(air,cloud,morning*.94),low);
      #ifdef DOWNHILL
      vec3 fogLight=mix(vec3(.718,.774,.913),vec3(.99,.906,.851),.38+.43*fog);
      c=mix(fogLight,c,smoothstep(.13,.99,mist)*smoothstep(.31,.92,visible));
      c+=.023*(hash(gl_FragCoord.xy)-.5);
      // Keep the distant canyon behind the cloud layer even where a steep
      // lens sees below the bottom of the painting. Near cabins stay clear.
      float shelf=max(smoothstep(-.178,.027,bottom),smoothstep(130.,202.,r));
      gl_FragColor=vec4(c,smoothstep(0.,.74,mist)*smoothstep(0.,.55,visible)*shelf);
      #else
      // Pass the mountain on the right when continuing past the cable car.
      float turn=smoothstep(.49,.86,centre)*(1.-smoothstep(2.,2.8,centre));
      float border=smoothstep(-1.10,-.68,p.x);
      gl_FragColor=vec4(c,visible*mix(1.,border,turn));
      #endif
    }`
    })
  )
  sky.renderOrder = target ? 1 : -9.5
  scene.add(sky)
  return {
    light(t: number, daylight: number, opacity: number, low: boolean) {
      sky.visible = opacity > 0
      u.visible.value = opacity
      u.day.value = daylight
      u.morning.value = Math.max(daylight, smooth(t, 0, fullSun))
      u.rise.value = mix(-0.025, 0.45, smooth(t, firstSun - 0.95, fullSun))
      u.time.value = low ? 0 : t
    },
    place(cam: T.Camera, azimuth: number, elevation: number, span: number) {
      if (target) {
        u.unproject.value.copy(cam.matrixWorld).setPosition(0, 0, 0).multiply(cam.projectionMatrixInverse)
      } else sky.position.copy(cam.position)
      u.centre.value = azimuth
      u.elevation.value = elevation
      u.span.value = span
    }
  }
}

// The first pitch looks over a layer of cloud. Composite only the distant
// landscape, so the two riders, skiable slope and close trees stay in depth.
export function summitView(painting: T.Texture) {
  const post = vignette(true)
  const sky = sunrise(post.scene, painting, post.target)
  return {
    ...post,
    outlook(view: T.PerspectiveCamera, s: number, time: number, low: boolean) {
      const visibility = summitVisibility(s)
      post.target.resolveDepthBuffer = visibility > 0
      sky.light(time, 1, visibility, low)
      if (visibility) {
        // Blend the portrait, split-screen and wide compositions. Frame
        // the lake below the horn and leave the upper right for controls.
        const wide = smooth(view.aspect, 0.89, 1.57)
        const portrait = 1 - smooth(view.aspect, 0.43, 0.99)
        const half = 1 - wide - portrait
        const elevation = 0.061 * wide - 0.024 * portrait + 0.016 * half
        const centre = 0.269 * portrait + 0.049 * half + 0.472 * wide
        const scale = 0.501 * portrait + 0.593 * half + 0.755 * wide
        sky.place(view, centre, elevation, scale)
      }
      return visibility
    }
  }
}

// A narrow lens moves back to fit two skiers. Raise the eye above the
// convex roll too, or the crest will hide both pairs of bindings.
export function crestCamera(s: number, x: number, y: number, aspect: number) {
  const portrait = 1 - smooth(aspect, 0.43, 0.99)
  const { s: lip, span } = starlightCliffs[0]
  const approach = smooth(s, 51, lip)
  const back = 8.64 + portrait * 4.5 + (1.56 - 1.12 * portrait) * approach
  const heading = trackSlopeX(s)
  const eyeX = x - back * heading
  const hump = smooth(s, 14, 27) * (1 - smooth(s, 27, 44))
  const bank = groundY(s - back, eyeX) + 1.69 + portrait * (0.9 + 3 * hump)
  // Glide on a chord above the cliff, not along its vertical wall.
  const landing = lip + span + 4
  let ground = groundY(s, x)
  if (s >= lip && s <= landing) {
    const chord = mix(baseHeight(lip), baseHeight(landing), (s - lip) / (landing - lip))
    ground = Math.max(ground, chord)
  }
  const lift = followLift(Math.max(0, y - ground), 8)
  const eyeY = Math.max(bank, ground + back * (0.948 + 0.101 * portrait) + lift)
  // Only the shape of the run and the framing set the viewing direction.
  const pitch = 0.382 + 0.068 * smooth(s, 8, 37) * (1 - smooth(s, 41, 75)) + 0.12 * portrait
  return { back, eyeX, eyeY, pitch, heading: heading * 0.54 }
}

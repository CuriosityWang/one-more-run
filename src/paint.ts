import * as T from 'three'
export type XYZ = [number, number, number]
export const tau = Math.PI * 2
export const point = (v: XYZ) => new T.Vector3(...v)
export const rgb = (color: number): XYZ =>
  [color >> 16, (color >> 8) & 255, color & 255].map((v) => v / 255) as XYZ
const up = new T.Vector3(0, 1, 0)

export class Paint {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private indices: number[] = []

  add(g: T.BufferGeometry, color: number) {
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      c = g.getAttribute('color')
    const [red, green, blue] = rgb(color),
      base = this.positions.length / 3
    for (let i = 0; i < p.count; i++) {
      this.positions.push(p.getX(i), p.getY(i), p.getZ(i))
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i))
      if (c) this.colors.push(red * c.getX(i), green * c.getY(i), blue * c.getZ(i))
      else this.colors.push(red, green, blue)
    }
    const idx = g.getIndex()
    for (let i = 0; i < (idx ? idx.count : p.count); i++) this.indices.push(base + (idx ? idx.getX(i) : i))
    return this
  }
  box(pos: XYZ, dimensions: XYZ, color: number, rotation: XYZ = [0, 0, 0]) {
    const g = new T.BoxGeometry(...dimensions)
    this.add(
      g
        .rotateX(rotation[0])
        .rotateY(rotation[1])
        .rotateZ(rotation[2])
        .translate(...pos),
      color
    )
    return this
  }
  oval(pos: XYZ, dimensions: XYZ, color: number, rotation: XYZ = [0, 0, 0], size = 12) {
    const g = new T.SphereGeometry(1, size, Math.max(4, Math.round(size * 0.69)))
    this.add(
      g
        .scale(...dimensions)
        .rotateX(rotation[0])
        .rotateY(rotation[1])
        .rotateZ(rotation[2])
        .translate(...pos),
      color
    )
    return this
  }
  pole(a: XYZ, b: XYZ, r: number, color: number, tip = r, sides = 8) {
    const start = point(a),
      end = point(b),
      delta = end.clone().sub(start)
    const g = new T.CylinderGeometry(tip, r, delta.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, delta.normalize()))
    this.add(g.translate(...start.lerp(end, 0.5).toArray()), color)
    return this
  }
  curved(path: XYZ[], r: number, color: number, sides = 5, steps = 14) {
    const curve = new T.CatmullRomCurve3(path.map(point))
    return this.add(new T.TubeGeometry(curve, steps, r, sides, false), color)
  }
  // Horizontal rings define the outline of the coat, hat and other soft forms.
  contour(rows: [number, number, number, number?][], c: number, sides = 24) {
    const g = new T.PlaneGeometry(1, 1, sides, rows.length - 1),
      p = g.getAttribute('position')
    rows.forEach(([y, rx, rz, z = 0], i) => {
      for (let j = 0; j <= sides; j++) {
        const a = (j * tau) / sides
        p.setXYZ(i * (sides + 1) + j, Math.cos(a) * rx, y, Math.sin(a) * rz + z)
      }
    })
    g.computeVertexNormals()
    return this.add(g, c)
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    return g
  }
  draw(m: T.Material) {
    return new T.Mesh(this.geometry(), m)
  }
}

export const noise = `
  float hash(vec2 p){
    vec3 a=fract(p.xyx * vec3(.103,.107,.115));
    a+=dot(a,a.zxy+33.3);
    return fract((a.x+a.y)*a.z);
  }
  float brush(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
      mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  vec3 haze(vec3 c,vec3 pos){
    float d=length(pos-cameraPosition);
    return mix(c,vec3(.905,.917,.925),smoothstep(32.,250.,d)*.86);
  }
`

// The winter slope blends into the horizon by 308 m. Fade into the actual
// backdrop first, well inside the 360 m window that supplies the next trees.
export const treeFade = `
  float treeOpacity(vec3 root){
    return 1. - smoothstep(145., 300., distance(root.xz, cameraPosition.xz));
  }
`

export function enamel(people = false, visibility?: { value: number }, fire?: T.Vector4) {
  return new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: !!visibility,
    uniforms: {
      grey: { value: 0 },
      visibility: visibility ?? { value: 1 },
      ...(fire ? { hearth: { value: fire } } : {})
    },
    vertexShader: `
    varying vec3 tint,n,world,p;
    void main(){
      mat4 local=modelMatrix;
      #ifdef USE_INSTANCING
        local=modelMatrix*instanceMatrix;
      #endif
      world=(local*vec4(position,1.)).xyz;
      n=normalize(mat3(local)*normal);
      tint=color;p=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader: `
    varying vec3 tint,n,world,p;
    uniform float grey,visibility;
    ${fire ? 'uniform vec4 hearth;' : ''}
    ${noise}
    #ifdef TREE_LINE
      ${treeFade}
    #endif
    void main(){
      float cover=visibility;
      #ifdef TREE_LINE
        cover*=treeOpacity(world);
        if(cover<=0.)discard;
      #endif
      vec3 N=normalize(n),V=normalize(cameraPosition-world);
      float light=dot(N,normalize(vec3(-.78,.64,-.29)));
      float ink=abs(dot(V,N));
      float glow=pow(max(0.,1.-ink),2.);
      vec3 base=tint;
      ${
        people
          ? `
        if(distance(base,vec3(.22,.137,.117))<.014)base=mix(base,vec3(.83,.805,.765),grey);
      `
          : ''
      }
      vec3 shade=mix(vec3(.54,.63,.79),vec3(.78,.83,.945),smoothstep(-.4,-.18,light));
      shade=mix(shade,vec3(1.06,1.,.907),smoothstep(.05,.35,light));
      vec3 c=base*shade+.032;
      c+=mix(vec3(.028,.045,.083),vec3(.122,.094,.037),smoothstep(.13,.55,base.r+base.g))*smoothstep(.12,.9,light)*(.45+.3*glow);
      c=mix(c,c*vec3(.62,.71,.81),1.-smoothstep(.04,.25,ink));
      vec2 fibre=p.xy*vec2(15.,28.)+vec2(p.z*9.,-p.z*16.);
      float stroke=brush(fibre+.41*brush(fibre*.34));
      c+=(stroke-.5)*.042+(brush(fibre*vec2(3.,1.1))-.5)*.026;
      if(base.r<.34&&base.b<.49){
        c=mix(c,vec3(.25,.335,.46),.136+.11*glow);
        c+=vec3(.106,.129,.159)*smoothstep(.51,.95,N.y+stroke*.34)*.46;
      }
      ${
        visibility
          ? `
      // Pine bark and the snow caught on its windward ridges.
      if (base.r<.6){
        vec2 bark=vec2(p.x*10.+p.z*6.,p.y*1.65);
        float fissure=brush(bark*1.8+2.2*brush(bark*.36));
        c*=.58+.85*fissure;
        float snow=smoothstep(.65,.87,fissure+.18*stroke+.26*N.y-.085*p.x);
        c=mix(c,vec3(.70,.78,.88),snow*.71);
      }`
          : ''
      }
      if(base.r>.99 && base.g>.63 && base.b<.44)c=base;
      ${
        fire
          ? `
      if(hearth.w>0.){
        vec3 toFire=hearth.xyz-world;
        float d=dot(toFire,toFire);
        float facing=dot(N,normalize(toFire));
        float falloff=hearth.w*18./(18.+d);
        float rim=glow*smoothstep(-.28,.57,facing);
        float bounce=.09+.78*smoothstep(-.24,.8,facing)+1.85*rim;
        c+=vec3(1.,.434,.128)*falloff*bounce;
        cover*=1.-clamp(falloff*(.66*rim+.45*bounce),0.,.88);
      }`
          : ''
      }
      gl_FragColor=vec4(haze(c,world),cover);
    }`
  })
}

export function vignette(preserveFire = false) {
  const target = new T.WebGLRenderTarget(1, 1, { samples: 4 })
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const u = {
    image: { value: target.texture },
    pixel: { value: new T.Vector2() },
    sunset: { value: 0 },
    cold: { value: 0 },
    fog: { value: 0 },
    night: { value: 0 },
    memory: { value: 0 },
    era: { value: -1 },
    speed: { value: 0 },
    rush: { value: 0 },
    gliding: { value: 0 },
    steam: { value: 0 },
    powder: { value: 0 },
    glow: { value: 0 },
    travel: { value: 0 },
    flow: { value: new T.Vector2() }
  }
  scene.add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: u,
        vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
        fragmentShader: `
      varying vec2 p;
      uniform sampler2D image;
      uniform vec2 pixel;
      uniform float sunset,cold,night,memory,speed,fog,era,rush,travel,glow,powder,gliding,steam;
      uniform vec2 flow;
      ${noise}
      float sprayGrain(vec2 at, float scale){
        vec2 cell=at*scale;
        vec2 tile=floor(cell);
        vec2 origin=.22+.56*vec2(hash(tile),hash(tile+27.1));
        float r=length(fract(cell)-origin);
        return smoothstep(.52,.91,hash(tile-22.8))*(1.-smoothstep(.008,.21,r));
      }
      void main(){
        vec2 q=gl_FragCoord.xy;
        float sparkle=hash(q);
        vec2 uv=p+(sparkle-.5)*pixel*.68;
        vec4 source=texture2D(image,uv);
        vec3 c=source.rgb;
        float edge=length(texture2D(image,uv+vec2(.0,pixel.y)*1.5).rgb-c)+length(texture2D(image,uv+vec2(pixel.x,.0)*1.5).rgb-c);
        c=mix(c,c*vec3(.31,.39,.52),min(.57,edge*.49));
        float l=dot(c,vec3(.30,.54,.16));
        float warm=smoothstep(.25,.78,c.r-c.b);
        vec3 eve=mix(c*vec3(1.08,.817,.756)+vec3(.14,.058,.048),c*vec3(.969,.757,.939)+vec3(.039,.002,.072),1.-smoothstep(.3,.89,l));
        c=mix(c,eve,sunset);
        vec3 dusk=c*vec3(.346,.517,.73)+vec3(.025,.042,.107)+vec3(.14,.05,.03)*smoothstep(.8,1.,l);
        dusk=mix(dusk,c*vec3(1.18,1.06,.86),warm);
        c=mix(c,dusk,night);
        ${preserveFire ? 'c=mix(c,source.rgb,1.-source.a);' : ''}
        vec3 ash=vec3(l)*vec3(.87,.921,.99)+vec3(.043,.051,.064);
        c=mix(c,mix(ash,c,.19+warm*.77),cold);
        c+=vec3(.021,.033,.049)*cold*(1.-smoothstep(.15,.58,l))*(1.-warm);
        float radius=length((p-.5)*vec2(.94,1.13));
        c+=vec3(1.,.88,.69)*smoothstep(.31,.72,radius)*memory*.235;
        float sunlight=1.-smoothstep(.0,.52,length((p-vec2(.29,.69))*vec2(1.45,1.)));
        c+=vec3(1.,.681,.283)*sunlight*(memory*.19+sunset*.095);
        c*=1.+.025*memory;
        // A soft amber rim on snowy highlights at the crest of the jump.
        c+=vec3(.09,.054,.011)*glow*sunlight*smoothstep(.36,.89,l);
        // Sun-faded print, saturated reversal stock, then clear modern winter light.
        float grain=.041, vignette=.16;
        if(era==0.){
          c=mix(c,vec3(dot(c,vec3(.32,.56,.12))),.12)*vec3(1.02,.994,.90)+vec3(.033,.021,.02);
          grain=.078; vignette=.295;
        }else if(era==1.){
          c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.14);
          c=(c-.46)*1.036+.46+vec3(.012,.006,-.025);
          grain=.047; vignette=.215;
        }else if(era==2.){
          c=c*vec3(1.026,1.047,1.04)-.009;
          grain=.012; vignette=.077;
        }
        c*=1.-vignette*smoothstep(.3,.81,radius)*(1.-memory);
        c+=grain*(sparkle-.5+.46*(brush(q*.37)-.5)+.34*(brush(q*.107)-.5));
        if(rush>.01){
          vec2 axis=p-flow;
          float edgeMask=smoothstep(.28,.51,max(abs(p.x-.5),abs(p.y-.5)));
          float bearing=atan(axis.y,axis.x)*102.;
          float seed=hash(vec2(floor(bearing),.74));
          float gold=smoothstep(2.,3.,gliding);
          float run=fract(length(axis)*(1.32-.52*gold)+seed*17.-travel*(.071+seed*.065));
          float tail=smoothstep(.0,.19,run)*(1.-smoothstep(.19,.27,run));
          float width=max(.13,.67*fwidth(bearing));
          float brushTip=(.13/width)*(1.-smoothstep(.0,width,abs(fract(bearing)-.5)));
          c+=mix(vec3(1.),vec3(1.4,1.1,.42),gold)*rush*edgeMask*tail*brushTip*smoothstep(.36-.045*gliding,1.,seed)*.67;
        }
        if(speed>.01){
          float streak=pow(hash(vec2(floor(atan(p.y-.5,p.x-.5)*230.))),12.);
          c+=speed*(.231-.152*rush)*smoothstep(.24,.59,radius)*streak;
        }
        if(abs(steam)>.001){
          float glowBand=smoothstep(.21,.68,radius);
          float lit=steam<0.?glowBand*.29:.25+.21*glowBand+.19*brush(p*4.+travel*.12);
          c=mix(c,vec3(1.,.86,.53)+sunlight*.16,abs(steam)*lit);
        }
        if(abs(powder)>.001 && p.y<.33){
          vec2 gust=vec2(p.x+.042*travel*sign(powder),p.y-.013*travel);
          float wash=brush(gust*vec2(12.,25.));
          float dust=brush(gust*vec2(150.,88.));
          float rise=1.-smoothstep(.02,.14+.066*wash,p.y);
          float flecks=smoothstep(.69,.89,dust);
          float foam=rise*(.42*wash+.74*flecks);
          if(era==0.||era==1.){
            float side=powder<0.?1.-p.x:p.x;
            vec2 flow=vec2(p.x*pixel.y/pixel.x,p.y);
            float edge=1.-smoothstep(.04,.16+.12*side+.04*wash,p.y);
            float large=sprayGrain(flow+vec2(-.022*sign(powder),.014)*travel,14.);
            float fine=sprayGrain(flow+vec2(-.015*sign(powder),.022)*travel,41.);
            foam=(.56+.74*side)*edge*(.16+.52*wash+.87*large+.83*fine);
          }
          c=mix(c,vec3(.92,.97,1.),min(.98,abs(powder)*foam));
        }
        if(fog>.001){
          float snowCloud=brush(uv*vec2(6.,5.)+vec2(fog*.38,.3));
          float density=clamp(.36+.76*radius+.37*snowCloud,0.,1.);
          c=mix(c,vec3(1.,.983,.97),fog*density);
        }
        gl_FragColor=vec4(c,1.);
      }`
      })
    )
  )
  function resize(w: number, h: number) {
    target.setSize(w, h)
    u.pixel.value.set(1 / w, 1 / h)
  }
  return { target, scene, camera, u, resize }
}

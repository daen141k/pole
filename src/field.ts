import {
  Matrix4,
  Vector3,
  DataTexture,
  RepeatWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  ShaderMaterial,
  Mesh,
  Group,
  DoubleSide,
  MathUtils,
  Float32BufferAttribute,
  Points,
  BufferGeometry,
} from 'three'
import ground from './ground.frag?raw'
import { Part, carbon, satin, vermilion, ivory } from './geometry'

let seed = 1783
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const data = Uint8Array.from({ length: 256 * 256 * 4 }, () => rnd() * 256)
export const randomField = new DataTexture(data, 256, 256)
randomField.wrapS = randomField.wrapT = RepeatWrapping
randomField.magFilter = LinearFilter
randomField.minFilter = LinearMipmapLinearFilter
randomField.generateMipmaps = true
randomField.needsUpdate = true
const { lerp, smoothstep } = MathUtils
const sample = (i: number, j: number) => data[4 * ((i & 255) + 256 * (j & 255))] / 255
function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = smoothstep(x - i, 0, 1),
    v = smoothstep(z - j, 0, 1)
  return lerp(lerp(sample(i, j), sample(i + 1, j), u), lerp(sample(i, j + 1), sample(i + 1, j + 1), u), v)
}
function hill(x: number, z: number, sx: number, sz: number) {
  return Math.exp(-((x * x) / sx / sx + (z * z) / sz / sz))
}
function elevation(x: number, z: number) {
  const distance = Math.max(0, -z)
  const horizon = smoothstep(distance, 9, 41)
  let a = 0.58,
    ridge = 0,
    snow = 0
  let u = ((x - 0.39 * z) * 0.28) / (1 + 0.075 * distance),
    v = (z * 0.31) / (1 + 0.031 * distance)
  u += 0.63 * noise(u, v)
  for (let i = 0; i < 7; i++) {
    const n = noise(u + 11, v + 1) - 0.5
    const relief = a * (1 - .8 * horizon * smoothstep(i, 1, 5))
    ridge += (0.26 - Math.abs(n)) * relief
    snow += relief * n
    a *= 0.51
    const t = u
    u = 1.94 * t + 0.66 * v
    v = 1.94 * v - 0.66 * t
  }
  const crag = smoothstep(distance, 5, 21)
  const bed = -1.52 - 0.034 * z + 0.12 * Math.sin(x * 1.35 + z * 0.48) + snow * 0.73
  const drifts =
    0.83 * hill(x + 4.5, z - 5, 2.4, 1.8) +
    0.94 * hill(x - 4.1, z - 6, 2.4, 2.3) +
    0.48 * hill(x - 0.8, z - 2.27, 1.43, 1.04) +
    0.24 * hill(x + 2, z - 1.6, 1.3, 1)
  const peaks =
    7 * hill(x + 17, z + 23, 9, 7) +
    5 * hill(x + 4, z + 43, 17, 8) +
    8.7 * hill(x - 14, z + 18, 7, 9) +
    7 * hill(x - 23, z + 38, 12, 8)
  const back = -distance * 0.069 + peaks * 0.63 + ridge * (2 + 0.27 * distance) + snow * 1.7
  return (
    bed +
    drifts +
    crag * back +
    ridge * 0.32 +
    2.1 * hill(x - 7, z + 5, 4, 3) +
    1.62 * hill(x + 10, z + 6, 3, 5)
  )
}

export function passField(uniforms: ShaderMaterial['uniforms'], metal: ShaderMaterial) {
  const field = new Group()
  const geo = new PlaneGeometry(1, 1, 440, 316)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const f = pos.getY(i) + 0.5
    // Concentrate rows near the lip of the imprint without adding triangles.
    const z = 15 - 25 * f - 58 * f ** 4 + 27 * Math.max(0, 1 - f * 6) ** 3
      + 28 * (f - .43) * Math.exp(-(((f - .43) / .145) ** 2))
    const x = pos.getX(i) * (22 + Math.max(0, -z) * 2.1 + 88 * (2 * pos.getX(i)) ** 8)
    pos.setXYZ(i, x, elevation(x, z), z)
  }
  geo.computeVertexNormals()
  const exposure = new Float32Array(pos.count)
  for (let row = 0; row < 317; row++) {
    let crest = -40,
      previous = 0
    for (let x = 440; x >= 0; x--) {
      const i = row * 441 + x
      const u = pos.getX(i),
        y = pos.getY(i)
      crest = x === 440 ? y : Math.max(crest - (previous - u) * 0.342, y)
      exposure[i] = 1 - smoothstep(crest - y, 0, 0.28)
      previous = u
    }
  }
  geo.setAttribute('exposure', new Float32BufferAttribute(exposure, 1))
  // Sample only the snow under the case. Retain the compressed bed as the rim lifts.
  const local = new Vector3()
  const stride = geo.parameters.widthSegments + 1
  const bed: Array<{
    i: number, x: number, y: number, z: number,
    depth: number, distance: number, heave: number, lip: number,
    dx: number, dz: number, skew: number
  }> = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i)
    if (Math.abs(x) > 5.2 || Math.abs(z) > 5.2) continue
    bed.push({
      i, x, y: pos.getY(i), z, depth: 0, distance: 0, heave: 0,
      lip: .31 + .038 * Math.sin(6*x + 4*z),
      dx: 1 / (pos.getX(i+1) - pos.getX(i-1)),
      dz: 1 / (pos.getZ(i+stride) - pos.getZ(i-stride)),
      skew: pos.getX(i+stride) - pos.getX(i-stride),
    })
  }
  const pressure = new Float32BufferAttribute(new Float32Array(pos.count * 3), 3)
  const first = bed[0].i
  const span = bed[bed.length - 1].i - first + 1
  geo.setAttribute('pressure',pressure)
  const dust = new BufferGeometry()
  const origins = new Float32BufferAttribute(new Float32Array(6400*3),3)
  dust.setAttribute('position',origins)
  const plume = new Points(dust,new ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader:`attribute vec3 launch;
      uniform float screenHeight,powderTime;
      varying float fade, mist;
      void main(){
        float t=powderTime-launch.x;
        if(t>1.15){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
        float s=fract(sin(float(gl_VertexID)*43.12)*7231.);
        float j=fract(s*37.), k=fract(s*13.);
        mist=step(.87,k);
        float speed=launch.z;
        vec3 v=vec3(launch.y*(1.3+3.6*s),1.25+3.15*j,.6+2.45*fract(s*73.))*speed;
        vec3 q=position+v*t-vec3(0.,5.6*t*t,0.);
        if(mist>.5) q=position+v*(1.-exp(-3.2*t))*.23+vec3(.62,-.13,.14)*t;
        vec4 mv=modelViewMatrix*vec4(q,1.);
        gl_Position=projectionMatrix*mv;
        float diameter=mix(.034+.129*k*k,.37+1.55*t,mist);
        gl_PointSize=clamp(screenHeight*diameter/max(.1,-mv.z),1.4,110.);
        fade=mix(.78*(1.-smoothstep(.22,.91,t)),.069*(1.-smoothstep(.07,1.15,t)),mist);
      }`,
    fragmentShader:`varying float fade, mist;
      void main(){
        float a=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(vec3(.96),fade*mix(a,a*a,mist));
      }`
  }))
  const launch = new Float32BufferAttribute(new Float32Array(origins.count*3).fill(-10),3)
  dust.setAttribute('launch', launch)
  plume.frustumCulled=false
  field.add(plume)
  let last=0, cursor=0, lastEmission=-1
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  function displace(body:Matrix4, now:number) {
    const active=last>0 && now-last<.25 && !reduced.matches
    const dt=Math.min(.06,now-last)
    last=now
    uniforms.powderTime.value=now
    let emitted=false
    for (const cell of bed) {
      const {x,y,z,i}=cell
      local.set(x,y,z).applyMatrix4(body)
      // Round the join between the face and the barrel. The front pushes
      // loose snow ahead while compacted snow takes longer to refill.
      const barrel = Math.sqrt(local.x**2+local.y**2)-2.98
      const face = Math.abs(local.z)-1.23
      const fillet = Math.max(0, .54-Math.abs(barrel-face))
      const distance = Math.max(barrel, face) + fillet*fillet/2.16
      const delta = active ? cell.distance-distance : 0
      cell.distance = distance
      const load = 1-smoothstep(distance,-.6,.33)
      const edge = 1-smoothstep(Math.abs(distance-.39),0,.79)
      cell.depth = Math.max(load, cell.depth*(1-dt*.52))
      cell.heave = Math.min(.25, cell.heave*(1-dt*3.1)+Math.max(0,delta)*edge*.85)
      const bank = edge*(cell.lip+cell.heave)
      const height = bank-.88*cell.depth
      pressure.setX(i,height)
      const speed = Math.abs(delta)/Math.max(.001,dt)
      if (local.z<-.4 || distance<.16 || distance>.77 || speed<.045) continue
      const force = smoothstep(speed,.035,1.7)
      const count = Math.min(3,Math.abs(delta)*edge*(delta>0?4.7:2.6))
      for (let j=Math.random(); j<count; j++) {
        const side = local.x + (Math.random()-.5)*1.8 < 0 ? -1 : 1
        origins.setXYZ(cursor,x,y+height+.065,z)
        launch.setXYZ(cursor,now,side,.51+.53*force)
        cursor=(cursor+1)%origins.count
        emitted=true
      }
    }
    // Central differences on the nonuniform grid give a smooth normal
    // across neighboring triangles, even in a steep track.
    for (const {i,dx,dz,skew} of bed) {
      const sx=(pressure.getX(i+1)-pressure.getX(i-1))*dx
      const sz=(pressure.getX(i+stride)-pressure.getX(i-stride)-sx*skew)*dz
      pressure.setY(i,sx)
      pressure.setZ(i,sz)
    }
    pressure.clearUpdateRanges()
    pressure.addUpdateRange(first*3,span*3)
    pressure.needsUpdate=true
    if(emitted) {
      origins.needsUpdate=launch.needsUpdate=true
      lastEmission=now
    }
    plume.visible=now-lastEmission<1.15
  }
  field.add(
    new Mesh(
      geo,
      new ShaderMaterial({
        uniforms,
        fragmentShader: ground,
        vertexShader: `varying vec3 p,n;
    attribute float exposure;varying float lightLevel;
    attribute vec3 pressure; varying float packedSnow;
    void main(){
      lightLevel=exposure;
      p=position;
      p.y+=pressure.x;
      packedSnow=pressure.x;
      n=normalize(normal-normal.y*vec3(pressure.y,0.,pressure.z));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
      }),
    ),
  )

  // Narrow wind pennants mark the traverse up to the pass.
  const posts: Group[] = []
  const gusts: { value: number }[] = []
  for (const [x, z, height, tilt] of [
    [-5.02, 6.1, 1.04, 0.09],
    [-3.84, 3.8, 0.72, -0.07],
    [-3.71, 1, 0.62, 0.115],
    [3.46, 0.45, 0.99, -0.12],
    [4.64, -3.3, 0.73, 0.11],
  ]) {
    const mount = new Group()
    field.add(mount)
    mount.position.set(x, elevation(x, z) - 0.13, z)
    mount.rotation.z = tilt
    const post = new Part(mount)
    post.rotation.x = -Math.PI * 0.5
    post.ring(0, 0.014, height * 0.5, height, carbon, 0.002)
    for (let i = 0; i < 4; i++)
      post.ring(0, 0.016, height - 0.12 - i * 0.105, 0.053, i % 2 ? ivory : vermilion, 0.002)
    post.ring(0, 0.023, height, 0.037, satin, 0.004)
    post.ring(0, 0.024, height - 0.089, 0.025, carbon, 0.002)
    post.finish(metal)
    const gust = { value: 0 }
    gusts.push(gust)
    const flag = new Mesh(
      new PlaneGeometry(1, 1, 35, 5),
      new ShaderMaterial({
        side: DoubleSide,
        uniforms: { ...uniforms, gust, base: { value: height }, seed: { value: x } },
        vertexShader: `uniform float time,base,seed,gust;varying vec2 tex;varying float shade;
      void main(){
       tex=uv;float t=time*4.+seed;
       float w=uv.x, f=w*9.-t+sin(5.*w-t*.44);
       vec3 p=vec3(w*base*.49,base-.052+(.5-uv.y)*.083+w*(sin(f)*.047-.065+.045*sin(t*.71)),w*(.094*cos(f)+.043*sin(f*2.35)));
       p.x+=gust*w*.21;
       p.y+=gust*w*(.15+.081*sin(f*1.6));
       p.z+=gust*w*.13*cos(f*1.6);
       shade=.8+.24*sin(f)+.12*sin(2.35*f);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
        fragmentShader: `varying vec2 tex;varying float shade;void main(){
        if(tex.x>.87+.26*abs(tex.y-.5)+.011*sin(tex.y*93.))discard;
        float seam=1.-smoothstep(.01,.04,abs(tex.x-.17));
        gl_FragColor=vec4(vec3(.78*shade+.09-.31*seam),1.);
      }`,
      }),
    )
    mount.add(flag)
    const pin = new Group()
    pin.position.y = height
    mount.add(pin)
    posts.push(pin)
  }
  function sizePosts(ratio: number) {
    posts[1].parent!.visible = posts[2].parent!.visible = ratio >= 0.8
    const x = ratio < 0.8 ? -2.63 : -5.02,
      z = ratio < 0.8 ? 4.08 : 6.1
    posts[0].parent!.position.set(x, elevation(x, z) - 0.13, z)
  }
  return { field, posts, sizePosts, gusts, displace }
}

export function blizzard(uniforms: ShaderMaterial['uniforms']) {
  const cloud = new BufferGeometry()
  const p = []
  for (let i = 0; i < 20200; i++) p.push(rnd(), rnd(), rnd())
  cloud.setAttribute('position', new Float32BufferAttribute(p, 3))
  const fog = new Points(
    cloud,
    new ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
    uniform float time,opening,wind,screenHeight;
    uniform vec3 glint;
    varying float alpha,blur,streak;
    void main(){
      float seed=position.z*544.;
      float t=time*(.64+.57*fract(seed));
      vec3 p=vec3(fract(position.x+.055*t+.023*sin(seed+t*.54))-.5,fract(position.y-.043*t+.012*sin(t*1.3+seed))-.5,fract(position.z+.011*time));
      p=p*vec3(32.,17.,31.)-vec3(0,0,10.);
      p.z+=cameraPosition.z-5.+opening*1.83;
      vec2 d=p.xy-glint.xy;
      p.xy+=d*exp(-dot(d,d)*.51)*glint.z*.51;
      vec4 mv=modelViewMatrix*vec4(p,1.);
      float z=-mv.z;
      float r=fract(seed*72.63);
      blur=1.-smoothstep(1.,8.,z);
      alpha=(.61+.45*r)*smoothstep(.72,3.8,z)*(1.-smoothstep(14.,25.,z))*(1.-blur*.43);
      streak=.83-wind*.59;
      gl_PointSize=clamp(screenHeight*(.018+.056*r*r+blur*.061)/max(z,.5),1.2,screenHeight*.038);
      gl_Position=projectionMatrix*mv;
    }`,
      fragmentShader: `varying float alpha,blur,streak;
    void main(){
     vec2 q=mat2(.91,-.41,.41,.91)*(gl_PointCoord-.5);
     q.y*=1.+streak*(1.-blur);
     float shape=1.-smoothstep(.04,.5,length(q));
     gl_FragColor=vec4(.985,.993,1.,shape*alpha);
    }`,
    }),
  )
  fog.frustumCulled = false
  fog.renderOrder = 10
  return fog
}

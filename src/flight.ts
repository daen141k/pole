import {
  InstancedBufferGeometry,
  InstancedBufferAttribute,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  DoubleSide,
} from 'three'
export function flight(uniforms: ShaderMaterial['uniforms']) {
  const geo = new InstancedBufferGeometry()
  // Fold each pair of wings independently at the shoulder and wrist.
  const shape: number[] = []
  for (const s of [-1, 1]) {
    shape.push(
      0,
      0.35,
      0,
      s * 0.46,
      0.2,
      0,
      0,
      -0.34,
      0,
      s * 0.46,
      0.2,
      0,
      s * 0.4,
      -0.17,
      0,
      0,
      -0.34,
      0,
      s * 0.46,
      0.2,
      0,
      s,
      -0.21,
      0,
      s * 0.4,
      -0.17,
      0,
      0,
      0.52,
      0,
      s * 0.105,
      0,
      0,
      0,
      -0.59,
      0,
    )
  }
  geo.setAttribute('position', new Float32BufferAttribute(shape, 3))
  const n = 970
  let seed = 5
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  geo.setAttribute('flock', new InstancedBufferAttribute(Float32Array.from({ length: n * 4 }, rnd), 4))
  geo.instanceCount = n
  const mesh = new Mesh(
    geo,
    new ShaderMaterial({
      uniforms,
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
    attribute vec4 flock;
    uniform float t,phase,hold,aspect,hover;
    uniform vec2 cursor;
    varying float opacity;
    void main(){
      float f=flock.x;
      float z=flock.z;
      float i=flock.w;
      float u=fract(f+t*(.011+.008*z));
      float a=6.283*u;
      float reveal=smoothstep(.04,.44,hold);
      float cloud=.3+reveal*1.7;
      vec3 p=vec3(4.85*cos(a),.84*sin(a)+.98*cos(a)+.61*sin(a*2.+t*.4),3.12*sin(a));
      p.y+=.39*sin(a*4.+t*.6);
      float field=pow(z,4.)*2.7;
      p.x+=sin(i*132.+t*.38)*(field+cloud);
      p.y+=(flock.y-.5)*(field+cloud)*2.1;
      p.z+=(i-.5)*5.;
      p*=1.+hold*.31;
      p.y+=hold*sin(4.*a+t)*1.12;
      float scale=(.025+.088*pow(i,6.))*(.55+field*.29+hold*.41);
      float flap=sin(i*62.+t*(4.7+z*2.9));
      vec3 wing=position;
      wing.y+=abs(wing.x)*flap*.81;
      wing.z=wing.y;
      wing.y=wing.y*.8+wing.x*cos(a+11.*i+t*.4)*.68;
      vec4 mv=modelViewMatrix*vec4(p+wing*scale,1.);
      vec4 clip=projectionMatrix*mv;
      vec2 d=(clip.xy/clip.w-cursor)*vec2(aspect,1.);
      mv.xy+=d*hover*exp(-dot(d,d)*15.)*13.;
      gl_Position=projectionMatrix*mv;
      opacity=smoothstep(-.44,-.24,clip.x/clip.w+.5*reveal+.58*(1.-step(1.09,aspect)))*(.45+.53*i)*(1.-smoothstep(.07,.38,phase))*smoothstep(.0,.13,u)*(1.-smoothstep(.86,1.,u));
    }`,
      fragmentShader: `varying float opacity; void main(){gl_FragColor=vec4(vec3(.054),opacity);}`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}

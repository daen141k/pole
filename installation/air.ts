import * as T from 'three'
// A low density veil of scattered light inside the rotunda. The volume is
// integrated in a plane behind the portrait, so the cuts occlude it too.
export function atmosphere(scene: T.Scene) {
  const u = { clock: { value: 0 }, glow: { value: 0 }, offset: { value: 0 }, narrow: { value: 0 } }
  const plane = new T.Mesh(
    new T.PlaneGeometry(60, 40),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 v;
   void main(){
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    v=position.xy;
   }`,
      fragmentShader: `varying vec2 v;
   uniform float clock,glow,offset;
   float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
   float noise(vec2 p){
    vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
   }
   void main(){
    vec2 q=v;
    q.x+=offset;
    float x=(q.x-.24*q.y)/max(1.,6.-q.y*.5);
    float mist=noise(q*.75+vec2(clock*.05,0.))*.65+noise(q*1.6-clock*.03)*.24+noise(q*3.5)*.11;
    float ray=(.16*noise(vec2(x*21.,.12*clock))+.07*noise(vec2(x*58.,.17*clock))+.32*noise(vec2(x*6.,.06*clock))+.42);
    float fade=smoothstep(-3.,1.,q.y);
    float halo=exp(-.073*q.x*q.x-.028*pow(abs(q.y-2.6),2.));
    float l=halo*ray*(.8+mist*.4)*(.16+.48*fade+.09*q.y+.38*glow);
    gl_FragColor=vec4(vec3(.94,.955,1.)*max(l,0.)*smoothstep(-2.44,-.58,v.y),1.);
   }`,
    }),
  )
  scene.add(plane)
  const grain = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: u,
      vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 p;
    uniform float narrow;
    void main(){
     float d=dot(p,p);
     float n=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
     gl_FragColor=vec4(vec3(.028+.034*n),.08*d+.18*d*d+.37*smoothstep(.52,1.,-p.y)+.23*smoothstep(.71,1.,p.y)+narrow*.42*smoothstep(.30,.65,p.y));
    }`,
    }),
  )
  grain.frustumCulled = false
  grain.renderOrder = 10
  scene.add(grain)
  return (yaw: number, time: number, glow: number) => {
    plane.position.set(-Math.sin(yaw) * 2.65, 0, -Math.cos(yaw) * 2.65)
    plane.rotation.y = yaw
    u.narrow.value = innerWidth / innerHeight <= 1.12 ? 1 : 0
    u.clock.value = time
    u.glow.value = glow
    u.offset.value = 0.45 - 1.6 * Math.sin(yaw)
  }
}

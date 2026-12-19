varying vec2 q,bend;
varying vec4 shape;
varying vec4 scale;
void main(){
  float inv = 1./(scale.x*scale.x);
  // Advect the tip more than the foot. Transform its differential too.
  float falloff=exp(-6.*dot(q,q));
  vec2 v=q+bend*(1.-falloff);
  float r2=dot(v,v);
  float f = max(0.,1.-r2*inv);
  float r = sqrt(r2+scale.z*scale.z);
  float k=3.68*scale.w;
  float u=1./(1.+k*(r-scale.z));
  float h=shape.x*u*u*f*f;
  vec2 g=-h*(8.*inv*f+2.*k*u*f*f/r)*v/scale.y;
  float bed = shape.y*(shape.w<0. ? .004:.064);
  float density = shape.z*f*f*f;
  g-=6.*inv*f*f*bed*v/scale.y;
  g+=12.*q*falloff*dot(g,bend);
  gl_FragColor=vec4(h*f*f+bed*f*f*f,g,density);
}
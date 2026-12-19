uniform vec2 basin;
uniform bool dry;
uniform sampler2D hills;
varying vec3 world;
varying float distanceToLens;
void main(){
#ifdef PEARL
  world=(modelMatrix*vec4(position,1.)).xyz;
#else
  world=vec3(position.x*basin.x,dry?0.:texture2D(hills,uv).r,position.y*basin.y);
#endif
  vec4 eye=viewMatrix*vec4(world,1.);
  distanceToLens=-eye.z;
  gl_Position=projectionMatrix*eye;
}
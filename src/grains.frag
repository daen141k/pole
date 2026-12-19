varying float tone,alpha,glow;
uniform float phase;
void main(){
  float d=distance(gl_PointCoord,vec2(.5));
  if(d>.5)discard;
  float f=smoothstep(.29,.57,phase);
  float brightness=mix(tone,.93,f);
  gl_FragColor=vec4(vec3(brightness),alpha*mix(1.,glow,f)*(1.-smoothstep(.28,.5,d)));
}

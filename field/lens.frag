uniform sampler2D frame;
uniform vec2 viewport;
uniform float time,tone;
varying vec2 v;
float grain(vec2 x){
 return fract(52.982*fract(dot(x,vec2(.06711056,.00583715))));
}
void main(){
  vec4 px=texture2D(frame,v);
  float blur=abs(px.g);
  vec2 pixel=1./viewport;
  float rand=grain(gl_FragCoord.xy);
  vec2 dir=vec2(cos(6.283*rand),sin(6.283*rand));
  vec2 sum=px.ra;
  float weight=1.;
  float maxblur=clamp(blur,1.25,12.5);
  if(blur<.33){
    // Compact prefilter inside the focal plane.
    sum+=texture2D(frame,v+pixel*vec2(-.52,.40)).ra;
    sum+=texture2D(frame,v+pixel*vec2(.52,-.40)).ra;
    sum+=texture2D(frame,v+pixel*vec2(.40,.52)).ra;
    sum+=texture2D(frame,v+pixel*vec2(-.40,-.52)).ra;
    weight=5.;
  }else for(int i=0;i<TAPS;i++){
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    float r=sqrt((float(i)+.5)/float(TAPS))*maxblur;
    vec4 q=texture2D(frame,v+pixel*dir*r);
    float w=(1.-smoothstep(.0,1.2,r-max(blur,abs(q.g))))*(1.+q.r*q.r*.72);
    w*=mix(.18,1.,smoothstep(-1.,1.,px.g-q.g+.9));
    sum+=w*q.ra;
    weight+=w;
  }
  sum/=weight;
  float grey=sum.x;
  float noise=grain(gl_FragCoord.xy+fract(time*24.)*132.)-.5;
  grey+=noise*.017*sum.y;
  grey*=1.-.105*dot(v-.5,v-.5);
  // Two very soft flags at the lower edges keep the controls legible.
  float fade=(1.-smoothstep(.01,.182,v.y))*smoothstep(.11,.42,abs(v.x-.5));
  float upper=smoothstep(.845,1.,v.y)*smoothstep(.19,.42,abs(v.x-.5))*.86;
  grey=mix(grey,mix(.014,.915,tone),.33*fade);
  grey=mix(grey,.91,upper);
  float matte=mix(mix(sum.y,1.,.33*fade),1.,upper);
  gl_FragColor=vec4(vec3(grey),matte);
}
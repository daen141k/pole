varying vec2 vUv;
uniform sampler2D picture;
uniform sampler2D zMap;
uniform vec2 size;
uniform vec3 frustum;
uniform vec3 travel;
uniform float lens, wind;
uniform sampler2D randomField;
uniform float opening;
uniform vec2 pointer;
uniform vec2 moon;
uniform vec3 focus;

float noise(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}

vec3 point(vec2 uv) {
  float z=textureLod(zMap,uv,0.).r;
  float realZ=frustum.x*frustum.y/(frustum.y-z*(frustum.y-frustum.x));
  return vec3((uv-focus.xy)*size/size.y*realZ*frustum.z,-realZ);
}

float ambient(vec3 p, vec3 n,float random) {
  float angle=random*6.283185;
  vec2 dir=vec2(cos(angle),sin(angle));
  float sum=0.;
  float radius=.47/(-p.z*frustum.z);
  for(int i=0;i<10;i++){
    float s=(float(i)+.65)/10.;
    vec2 offset=dir*radius*(.010+s*s)*vec2(size.y/size.x,1.);
    vec3 v=point(vUv+offset)-p;
    float l=length(v);
    sum+=max(0.,dot(n,v)-.003-.066*l)/(l+.0001)*(1.-smoothstep(.05,.69,l));
    dir=mat2(-.737,.676,-.676,-.737)*dir;
  }
  return 1.-min(.57,sum*.146);
}

// Macro focus falls off behind the balance. Weight the aperture samples by
// depth so that the distant gear train never bleeds over the front edge.
vec4 aperture(vec4 color,vec3 p,float coc,float seed) {
  vec2 dir=vec2(cos(seed*6.28),sin(seed*6.28));
  float total=1.;
  for(int i=1;i<=12;i++) {
    vec2 uv=vUv+sqrt(float(i)/12.)*dir*coc/size;
    float w=1.-smoothstep(.03,.38,point(uv).z-p.z);
    color+=w*textureLod(picture,uv,0.);
    total+=w;
    dir=mat2(-.737,.676,-.676,-.737)*dir;
  }
  return color/total;
}


float sky(vec2 uv){
  float aspect=size.x/size.y;
  vec2 scale=vec2(aspect,1.);
  bool portrait=aspect<1.09;
  vec2 lunar=(uv-moon)*scale;
  float radius=portrait?min(.068,aspect*.112):.083;
  float r=length(lunar);
  vec2 cloudUV=(uv*scale-vec2(.011*travel.x,0.))*vec2(.016,.073);
  float cloud=texture2D(randomField,cloudUV).r;
  cloud+=.47*texture2D(randomField,cloudUV*2.35).b;
  cloud+=.23*texture2D(randomField,cloudUV*5.2).g;
  float haze=smoothstep(.54,1.31,cloud);
  float air=.029+.125*smoothstep(.0,.46,1.-uv.y);
  float halo=exp(-max(0.,r-radius)*6.8);
  air+=(.115+.19*haze)*halo+.18*pow(halo,6.);
  vec2 grid=uv*scale*84.+pointer*.49;
  float star=smoothstep(.959,1.,noise(floor(grid)))*(1.-smoothstep(.0,.103,length(fract(grid)-.5)));
  air+=star*.56*(1.-haze)+.059*haze;
  vec2 rock=lunar/radius;
  float depth=sqrt(max(0.,1.-dot(rock,rock)));
  rock*=1.24-.24*depth;
  float rockField=texture2D(randomField,rock*.012).r
    +.46*texture2D(randomField,rock*.031).g+.22*texture2D(randomField,rock*.094).b;
  float maria=smoothstep(.71,1.22,rockField);
  float cirrus=texture2D(randomField,cloudUV*vec2(1.6,3.8)).r;
  float veil=smoothstep(.8,1.62,cloud+.32*cirrus);
  float disc=1.09+.13*depth-.23*maria-.073*rockField-.095*rock.x-.32*veil;
  float edge=1.6/size.y+.023*opening;
  return mix(air,disc,(1.-.52*opening)*(1.-smoothstep(radius-edge,radius+edge,r)));
}
void main() {
  vec4 base=texture2D(picture,vUv);
  vec3 p=point(vUv);
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  float rand=noise(gl_FragCoord.xy);
  float dz=abs(-p.z-focus.z);
  float coc=mix(2.5*smoothstep(4.,12.,dz),8.6*smoothstep(.22,2.,dz),opening)*size.y/1350.;
  if(p.z > -frustum.y+.01){
    if(coc>1. && dz<20.)base=aperture(base,p,coc,rand);
    if(dz<3.2)base.rgb*=mix(ambient(p,n,rand),1.,smoothstep(.26,5.,coc)*.85);
  }
  vec2 d=vUv-focus.xy;
  vec2 stretch=(d+.12*pointer)*.104*lens;
  vec4 bloom=vec4(0.);
  vec2 dir=vec2(cos(rand*6.28),sin(rand*6.28));
  for(int i=0;i<10;i++){
    float f=(float(i)+rand)*.1;
    vec2 sampleUv=vUv+stretch*(f-.41)+dir*vec2(size.y/size.x,1.)*.023*f*f;
    bloom+=textureLod(picture,sampleUv,0.);
    dir=mat2(-.737,.676,-.676,-.737)*dir;
  }
  bloom*=.1;
  base=mix(base,bloom,.085+lens*.68);
  // Soften the far skyline in the air column without blurring the case.
  if(dz>13. && vUv.y>.46) {
    vec2 stepY=vec2(0.,.0022);
    vec4 mist=.5*(textureLod(picture,vUv+stepY,0.)+textureLod(picture,vUv-stepY,0.));
    base=mix(base,mist,.46*smoothstep(13.,24.,dz));
  }
  if(lens>.01){
    base.r+=.29*(texture2D(picture,vUv+stretch*.12).r-base.r)*lens;
    base.b+=.29*(texture2D(picture,vUv-stretch*.12).b-base.b)*lens;
  }
  vec3 col=base.rgb+vec3(sky(vUv))*(1.-base.a);
  col+=max(vec3(0.),bloom.rgb-.61)*.26;
  vec2 uv=vUv-.5;
  float t=travel.x;
  vec2 a=uv*vec2(.024,.102)-vec2(.003*t,0.);
  float veil=texture2D(randomField,a).r+.45*texture2D(randomField,a*2.35).b;
  float drift=exp(-19.*(uv.y+.166)*(uv.y+.166))*.19;
  col=mix(col,vec3(.29,.44,.68),(.033+drift*.64+wind*.073)*veil);
  float rim=length(d*vec2(size.x/size.y,1.));
  float halo=exp(-abs(rim-.234)*21.)*(1.-opening);
  col+=halo*vec3(.24,.41,.61)*(.06+.31*wind);
  float vertical=smoothstep(.34,.72,vUv.y);
  float portrait=1.-smoothstep(.72,1.12,size.x/size.y);
  col*=1.-portrait*vertical*.154;
  col*=1.-smoothstep(.76,.97,vUv.y)*.17;
  col=mix(col,vec3(.523,.605,.72),.056*opening);
  float shade=(1.-smoothstep(.19,.57,vUv.x))*(1.-smoothstep(.67,.97,vUv.y));
  col*=1.-.174*shade-.087*smoothstep(.78,.99,vUv.y);
  col*=1.-.411*dot(uv,uv)-.162*(1.-smoothstep(.0,.21,vUv.y));
  float silver=dot(col,vec3(.23,.68,.09));
  silver=1.08*silver-.019+.019*(rand-.5);
  gl_FragColor=vec4(vec3(silver),1.);
}

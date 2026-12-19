uniform sampler2D shadows;
uniform sampler2D imprint;
uniform vec3 source;
uniform float pulse,opening,wind;
uniform sampler2D randomField;
uniform vec3 glint;
varying vec3 vNormal, vPosition, vLight, vLocal;
varying vec4 vColor, vSurface;

float grain(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}

// A white cyclorama with strips of black flagging and three area lights.
// Analytic soft edges keep the highlights sharp at macro distances.
vec3 studio(vec3 d, float r) {
  float blur=.008+.82*r*r;
  float y=d.y+.125*d.x-.13*d.z;
  float floorLight=1.-smoothstep(-.4-blur,-.018+blur,y);
  vec3 env=mix(vec3(.014,.016,.018),vec3(.51,.514,.52),floorLight);
  env+=vec3(.31,.33,.36)*smoothstep(.05-blur,.77+blur,y);
  float x=d.x+.27*d.z;
  float card=1.-smoothstep(.23-blur,.31+blur,abs(x+.88));
  env+=vec3(1.3,1.32,1.34)*card*smoothstep(-.48-blur,.34+blur,d.y);
  float strip=1.-smoothstep(.056-blur*.45,.072+blur,abs(x-.52));
  env+=vec3(2.4,2.38,2.34)*strip*smoothstep(-.23-blur,.22+blur,y);
  env+=1.51*smoothstep(.89-blur,.93+blur,d.y-.16*d.z);
  env*=1.-.88*(1.-smoothstep(.057-blur*.45,.09+blur,abs(d.z+.21)))*smoothstep(.4,.77,d.y);
  env+=.47*(1.-smoothstep(.085-blur*.36,.102+blur,abs(d.y+.49)));
  env*=1.-.87*(1.-smoothstep(.043-blur*.32,.094+blur,abs(d.y+.62)));
  env*=1.-.94*(1.-smoothstep(.105-blur*.51,.136+blur,abs(d.z+.493)))*smoothstep(-.58,.55,d.x);
  env+=vec3(.88,.9,.95)*(1.-smoothstep(.041-blur*.3,.052+blur,abs(y+.28)))*smoothstep(.1,.8,d.z);
  env*=1.-.9*(1.-smoothstep(.097-blur*.3,.13+blur,abs(x-.03)))*smoothstep(-.56,-.44,d.y);
  return env;
}

float visibility(float nDotL){
  if(vLight.x<0. || vLight.x>1. || vLight.y<0. || vLight.y>1.) return 1.;
  float bias=.00039+.00053*(1.-nDotL);
  float phase=grain(gl_FragCoord.xy)*6.283;
  vec2 dir=vec2(cos(phase),sin(phase));
  float shade=0.;
  float gap=0.;
  for(int i=0;i<8;i++){
    dir=mat2(-.737,.676,-.676,-.737)*dir;
    float block=textureLod(shadows,vLight.xy+dir*(float(i)+1.)*.0025,0.).r;
    gap+=max(0.,vLight.z-block);
  }
  float radius=clamp(gap*.036,.0027,.028);
  for(int i=0;i<20;i++){
    dir=mat2(-.737,.676,-.676,-.737)*dir;
    vec2 uv=vLight.xy+dir*radius*sqrt((float(i)+.5)/20.);
    float dz=vLight.z-textureLod(shadows,uv,0.).r;
    shade+=smoothstep(bias,bias+.0016+radius*.24,dz);
  }
  return 1.-shade/20.;
}

void main(){
  vec3 n=normalize(vNormal);
  vec3 eye=normalize(cameraPosition-vPosition);
  bool rock=vColor.a>.01 && vColor.a<.014;
  bool lit=vColor.a>.014 && vColor.a<.018;
  bool crust=vColor.a>.018;
  vec2 q=vLocal.xy+vLocal.z*vec2(.31,.67);
  vec3 ice=texture2D(randomField,q*.029).xyz-.5;
  ice+=.71*(texture2D(randomField,q*.144+ice.xy*.004).xyz-.5);
  ice+=.54*(texture2D(randomField,q*.498).xyz-.5);
  if(crust)n=normalize(cross(dFdx(vPosition),dFdy(vPosition))+.38*n);
  float snow=smoothstep(.15,.83,n.y+.49*ice.z+.13*vPosition.y)*(1.-opening*.81);
  float metal=vSurface.x, rough=vSurface.y;
  rough+=rock?.12:snow*.22;
  n=normalize(n+ice*(rock?.33:.012+snow*.16));
  vec3 color=vColor.rgb;
  if(vColor.w>.001 && vColor.w<.006 && vLocal.z>.077) color*=texture2D(imprint,vLocal.xy/5.+.5).rgb;
  if(vColor.w>.006 && vColor.w<.01 && vLocal.z>.294) color*=texture2D(imprint,(vLocal.xy+vec2(.73,-.032))/2.95+.5).rgb;
  float random=grain(gl_FragCoord.xy);
  float brush=grain(vec2(floor(vSurface.w*1240.),13.));
  float groove=vSurface.z*(brush-.5);
  rough+=groove*.07;
  vec3 refl=reflect(-eye,n);
  float fres=pow(max(0.,1.-max(0.,dot(n,eye))),4.);
  vec3 chrome=studio(refl,rough);
  vec2 spot=vPosition.xy-glint.xy;
  float shine=glint.z*exp(-dot(spot,spot)*1.47);
  chrome+=vec3(.31,.296,.285)*shine;
  #ifdef LENS
    vec3 glass=mix(color*.93,chrome,.24+.53*fres);
    gl_FragColor=vec4(glass,.33+fres*.57);
    return;
  #endif
  float ndl=max(0.,dot(n,source));
  float shadow=visibility(ndl);
  float bounce=clamp(.54+n.y*.29+.08*n.z,0.,1.);
  vec3 illumination=vec3(.377,.389,.405)+bounce*.318+vec3(1.,.994,.97)*(.103+.235*ndl)*shadow;
  vec3 porcelain=color*illumination;
  vec3 metalColor=color*(sqrt(chrome)*.86+.028+rough*.22+groove*.079);
  metalColor*=mix(.51,1.,shadow);
  porcelain+=chrome*(fres*.18+.019)+shine*.11;
  vec3 col=mix(porcelain,metalColor,metal);
  float spec=max(dot(refl,source),0.);
  col+=(.32+.35*metal)*pow(spec,14./(rough+.12))*shadow;
  if(color.r-color.b>.48) {
    if(color.r<.9) col=vec3(.39,.012,.008)+vec3(.41,.016,.003)*ndl+chrome*.084+vec3(.22,.011,.002)*pulse;
    else col+=vec3(.17,.015,0.)*(1.+pulse*.87);
  }
  col+=(random-.5)*(.009+.032*vSurface.z);
  // Roll off the highlights on the broad faces, retain the specular edge.
  col=min(col,vec3(.872))+.128*(1.-exp(-max(vec3(0.),col-.872)*7.8));
  vec3 frost=vec3(.69,.763,.856)*(.47+.27*n.y+.37*ndl*shadow+.14*ice.z)+.058*fres;
  col*=mix(vec3(.595,.685,.796),vec3(.823,.882,.963),opening);
  col+=vec3(.048,.074,.115)+vec3(.13,.144,.139)*pow(max(0.,dot(n,source)),3.)*shadow;
  col+=vec3(.063,.137,.214)*(.35+wind)*exp(-abs(length(vLocal.xy)-2.57)*6.);
  col=mix(col,frost,snow*.86);
  if(rock)col=mix(col,frost,.47)+ice.r*.104;
  if(crust)col=frost*.886+.057*ice.x;
  if(lit)col=vec3(.83,.938,1.)+wind*.22;
  if(color.r-color.b>.48)col=mix(col,vec3(.93)*(.67+.33*shadow),.91);
  float rim=pow(1.-clamp(dot(n,eye),0.,1.),2.);
  col+=rim*max(n.x+.24,0.)*vec3(.18,.212,.244)*shadow;
  col=mix(col,(col-.47)*1.23+.455,.82);
  col+=vec3(.18,.271,.359)*(.1+wind+.13*pulse)*exp(-abs(length(vLocal.xy)-2.57)*4.);
  col*=1.-.27*(1.-opening)*(1.-smoothstep(-1.41,-.54,vPosition.y));
  col=min(vec3(.754),col)+.172*(1.-exp(-max(vec3(0.),col-.754)*5.81));
  if(color.r-color.b<.48) col*=vec3(.49,.65,.85)+vec3(.33)*smoothstep(.58,.93,col.b);
  gl_FragColor=vec4(col,1.);
}

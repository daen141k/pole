uniform sampler2D hills;
uniform bool dry;
uniform vec3 magnet;
uniform vec2 basin;
uniform float time, focus, aperture, radius, bloom, speed, press, progress;
varying vec3 world;
varying float distanceToLens;

float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
vec4 field(vec2 x){return texture2D(hills,x/basin+.5);}
float H(vec2 x){return field(x).r;}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p);
  vec2 f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

// Photographic light tent. Rectangular banks and two black flags, in world space.
float panel(vec3 r,vec3 aim,vec2 size,float blur){
  vec3 axis=normalize(aim);
  vec3 x=normalize(cross(axis,vec3(0,1,0)));
  vec3 y=cross(x,axis);
  vec2 p=abs(vec2(dot(x,r),dot(y,r)))/max(.001,dot(axis,r));
  vec2 q=p-size;
  return 1.-smoothstep(-blur,blur,length(max(q,0.))+min(max(q.x,q.y),0.));
}
float room(vec3 r,float b){
  float top=smoothstep(.03,1.,r.y);
  float grey=.012+.45*sq(top)+.43*smoothstep(-.23,.46,-r.z);
  grey *= 1.-.91*panel(r,vec3(.11,.38,1.),vec2(.81,.8),.065+b);
  grey += panel(r,vec3(-.84,.85,-.56),vec2(.36,1.3),b+.028)*mix(1.6,16.,sat(r.y*.78+.6));
  grey += panel(r,vec3(-.24,.82,-1.),vec2(.041,1.02),.025+b)*2.;
  grey += panel(r,vec3(.96,.64,.15),vec2(.145,1.65),b+.04)*5.1;
  grey += panel(r,vec3(.42,.32,-1.),vec2(.58,.13),b+.032)*2.5;
  grey += panel(r,vec3(-.71,1.,.45),vec2(.4,.046),b+.051)*1.78;
  return mix(.61,grey,smoothstep(-.17-b,.08+b,r.y));
}

// Reflection ray against the same surface used for displacement.
float bounce(vec3 o,vec3 r,float rough,out float nearHit){
  float t=.045;
  nearHit=0.;
  float lit=room(r,rough);
  float before=0.;
  for(int i=0;i<STEPS;i++){
    vec3 p=o+t*r;
    vec4 s=field(p.xz);
    if(p.y<s.r){
       // Refine the first collision rather than shading the end of the last step.
       float lo=before,hi=t;
       for(int j=0;j<4;j++){
         float m=.5*(lo+hi);
         vec3 mid=o+m*r;
         if(mid.y<H(mid.xz))hi=m;else lo=m;
       }
       s=field(o.xz+hi*r.xz);
       vec3 n=normalize(vec3(-s.y,1.,-s.z));
       float rim=1.-abs(dot(r,n));
       float nf=pow(rim,5.);
       nearHit=1.-smoothstep(.15,3.8,t);
       float refl=room(reflect(r,n),.145)*(.027+.52*nf);
       return mix(.51,refl+.004,smoothstep(.09,.24,s.a));
    }
    before=t;
    #ifdef PEARL
    t+=.059+t*.039;
    #else
    t+=.051+t*.158;
    #endif
  }
  return lit;
}
float horizon(vec3 o,vec2 d,float initial){
  float m=-.38;
  float t=initial;
  for(int j=0;j<6;j++){
    m=max(m,(H(o.xz+d*t)-o.y)/t);
    t=t*1.72+.048;
  }
  return smoothstep(-.10,1.86,m);
}
float onFilm(float light){
  float v=max(0.,light);
  float c=(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14);
  return .027+.96*pow(sat(c),.5);
}

void main(){
  vec3 p=world;
  vec3 V=normalize(cameraPosition-p);
  float coc=aperture*(distanceToLens-focus)/max(.6,distanceToLens);
  float color=0.;
  float alpha=1.;
#ifdef PEARL
  coc*=.112;
  vec3 N=normalize(p-magnet);
  vec3 R=reflect(-V,N);
  float fres=pow(1.-sat(dot(V,N)),4.);
  vec2 metal=vec2(atan(N.z,N.x),asin(clamp(N.y,-1.,1.)));
  metal.y+=.018*sin(metal.x*4.+time*.31);
  float spun=.59*noise(metal*vec2(18.,720.))+.41*noise(metal*vec2(74.,313.))-.5;
  float n=hash(floor(metal*760.))-.5;
  R=normalize(R+vec3(n*.005,spun*.043,n*.006));
  float hit=0.;
  float b=0.;
  if(!dry) b=bounce(p+N*.025,R,.066,hit);
  float smoothEnv=room(R,.17);
  float fade=.5+.4*smoothstep(-.4,.42,N.y);
  float silver=mix(smoothEnv,b,.83);
  silver=mix(silver,.058,hit*.27);
  float closeUp=1.-smoothstep(.16,.42,progress);
  // A black card below the key and a long white bounce card describe the
  // curvature of the steel even before the first reflection in the liquid.
  float horizonLine=smoothstep(-.088,-.005,R.y);
  vec2 landing=p.xz-magnet.xz+R.xz*(p.y/max(.018,-R.y));
  float shadow=exp(-dot(landing,landing)/sq(radius*1.12));
  float floorLight=1.42+.4*R.x-1.22*shadow;
  floorLight*=1.-.67*smoothstep(.34,1.,R.z);
  floorLight*=1.-.76*panel(R,vec3(-1.,-.37,.25),vec2(.67,1.26),.146);
  floorLight+=panel(R,vec3(.95,-.41,.4),vec2(.18,1.17),.196)*.97;
  float ceiling=.017+.48*smoothstep(.29,1.,R.y)+.3*smoothstep(-.51,.72,-R.z);
  ceiling+=panel(R,vec3(-.79,.93,-.33),vec2(.33,1.64),.034)*11.;
  ceiling+=panel(R,vec3(-.29,.92,-.62),vec2(.018,.85),.016)*1.3;
  ceiling+=panel(R,vec3(-.43,.54,1.),vec2(.24,.89),.37)*.085;
  ceiling+=panel(R,vec3(.9,.6,.01),vec2(.104,1.81),.054)*4.2;
  ceiling+=panel(R,vec3(.26,.26,-1.),vec2(1.02,.18),.027)*3.2;
  float chrome=mix(floorLight,ceiling,horizonLine);
  float liquid=smoothstep(.09,.24,field(magnet.xz+landing).a);
  chrome=mix(chrome,b,smoothstep(.12,.95,hit)*max(liquid,smoothstep(.16,.29,progress)));
  float light=mix((.071+.18*silver+.052*N.y)*fade,
      .012+.37*chrome+.015*max(0.,N.y),closeUp);
  light+=.10*sq(sat(dot(N,normalize(vec3(-.35,1.,.31)))));
  light*=mix(1.,.32,fres);
  light=mix(light,.009+.42*chrome,closeUp*.64);
  light*=1.-.88*closeUp*pow(1.-sat(dot(V,N)),3.);
  light+=.25*closeUp*pow(1.-sat(dot(V,N)),18.);
  color=onFilm(light*(1.+.13*spun+.063*n));
  color+=(.055*spun+.022*n)*(1.-.48*closeUp);
  color+=.009*(noise(metal*62.)-.5);
#else
  vec4 s=field(p.xz);
  float wet=smoothstep(.135,.172,s.a);
  float d=length(p.xz-magnet.xz);
  float shade=.28*exp(-sq(d/(.87*magnet.y+.09)))+.39*exp(-sq(d/(.26+.2*magnet.y)));
  if(progress<.38){
    vec2 delta=p.xz-magnet.xz;
    float gap=max(.02,magnet.y-radius);
    vec2 offset=delta-vec2(.55,.29)*gap;
    float ambient=.143*exp(-sq(d/(radius*1.56+gap)));
    float keyShadow=.21*exp(-dot(offset,offset)/sq(radius*.7+gap*.92));
    float core=.44*exp(-sq(d/(radius*.21+gap*.71)))/(1.+2.7*gap);
    shade=mix(ambient+keyShadow+core,shade,smoothstep(.15,.38,progress));
  }
  if(dry){
    if(shade<.001) discard;
    gl_FragColor=vec4(.052*shade,coc,0.,shade);
    return;
  }
  if(wet<.001 && shade<.001 && s.a<.00005 && H(p.xz-vec2(.26,.17))<.0005 && H(p.xz-vec2(.12,.08))<.0005) discard;
  float a=horizon(p,vec2(-.88,-.47),.099);
  float b=horizon(p,vec2(.77,-.64),.106);
  float c=horizon(p,vec2(-.52,.855),.12);
  float e=horizon(p,vec2(.94,.341),.115);
  float occlusion=(a+b+c+e)*.25;
  float shadow=(.22*a+.085*(b+c+e))*smoothstep(.012,.14,s.a)+.29*smoothstep(.021,.18,s.a);
  vec4 lobe=field(p.xz-vec2(.26,.17));
  vec4 border=field(p.xz-vec2(.12,.08));
  float projected=.19*sat(lobe.r*3.1)*smoothstep(.02,.24,lobe.a)+.07*sat(border.r*6.)*smoothstep(.02,.20,border.a);
  alpha=sat(shadow+shade+projected);
  color=.052;
  if(wet>.0){
    // Narrow meniscus and capillary wavelets at the base of each mound.
    vec2 g=s.yz;
    float lip=(1.-smoothstep(.16,.33,s.a));
    g*=1.+lip*7.4;
    vec2 coord=p.xz;
    g+=vec2(noise(coord*21.+time*.27),noise(coord*24.-time*.23)-.5)*.003;
    vec3 N=normalize(vec3(-g.x,1.,-g.y));
    vec3 R=reflect(-V,N);
    float hit=0.;
    float reflection=bounce(p+N*.039,R,.044,hit);
    // Specular image of the moving spherical pole.
    vec3 L=magnet-p;
    float tc=dot(L,R);
    float h2=dot(L,L)-tc*tc;
    if(tc>0. && h2<radius*radius && hit<.65){
       vec3 other=normalize(R*(tc-sqrt(radius*radius-h2))-L);
       reflection=.08+.43*room(reflect(R,other),.27);
    }
    float fres=.039+.961*pow(1.-abs(dot(V,N)),4.8);
    float transmission=.0031+.0029*sq(N.y);
    float light=(transmission+fres*reflection)*(1.-.84*occlusion);
    light *= 1.-.34*a;
    float curtain=panel(R,vec3(-1.,.045,.07),vec2(.185,.9),.145)*.58+
      panel(R,vec3(.39,.21,1.),vec2(.25,.92),.27)*.11;
    light+=curtain*(1.-occlusion*.85)*(.4+.56*smoothstep(.10,.82,p.y));
    light+=.052*pow(sat(dot(normalize(vec3(-.72,.35,.72)),N)),12.)*smoothstep(.04,.66,p.y);
    light *= 1.-.48*shade;
    color=mix(color,onFilm(light),wet);
    alpha=mix(alpha,1.,wet);
  }
#endif
  gl_FragColor=vec4(color*alpha,coc,0.,alpha);
}
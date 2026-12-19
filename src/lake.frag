uniform sampler2D living,coast,boat,field;
uniform float phase,t,aspect,hold,energy,intro;
uniform vec2 cursor,resolution;
uniform vec3 wakes[6];
varying vec2 uv0;

float hash(vec2 p){
 vec3 j=fract(vec3(p.xyx)*.1031);
 j+=dot(j,j.yzx+33.33);
 return fract((j.x+j.y)*j.z);
}
float noise(vec2 p){return texture2D(field,p/256.).x;}
float wind(vec2 p){
 return .52*noise(p)+.28*noise(p*2.37)+.14*noise(p*5.7)+.06*noise(p*12.7);
}
float hills(vec2 uv,float line,float height){
 float bank=texture2D(coast,vec2(.5+(uv.x-.5)*.91+cursor.x*.012,(uv.y-line)/height)).r;
 return 1.-bank;
}
float vessel(vec2 uv,vec2 pos,float s) {
 vec2 k=(uv-pos)*vec2(aspect,1.)/s*vec2(1.,1.88);
 return texture2D(boat,k+vec2(.5,0.)).a*step(0.,k.y)*step(k.y,.996);
}

void main(){
 vec2 uv=uv0;
 vec2 sc=vec2(aspect,1.);
 float grain=hash(gl_FragCoord.xy)-.5;
 float plunge=smoothstep(.07,.74,phase);
 float dark=smoothstep(.23,.58,phase);
 float mid=sin(plunge*3.141593);
 float mobile=1.-smoothstep(.72,1.14,aspect);
 float height=mix(.89,.6,mobile);
 float line=.308-.028*mobile+plunge*1.31+cursor.y*.007;
 vec2 q=(uv-.5)*sc;
 float cloud=wind(q*vec2(3.2,5.4)-vec2(.032*t,0.));
 float gauze=wind(q*vec2(5.,29.)+vec2(-.048*t,0.));
 float sky=.884+.17*(cloud-.5)+.063*(gauze-.5)+.091*exp(-dot(q,q)*4.);
 float glow=exp(-length((uv-vec2(.57,.53))*sc)*5.);
 sky+=.065*glow;
 float mountains=hills(uv,line,height);
 float air=min(.955,sky)-mountains*(.78-.33*cloud);
 air=mix(air,.924,.37*exp(-length((uv-vec2(.18,.58))*vec2(4.,6.))));
 float fog=smoothstep(.07,1.,gauze)*exp(-abs(uv.y-line)*17.);
 air=mix(air,.905,.52*fog);
 float ripple=0.;
 vec2 center=vec2(mix(.463,.34,mobile)-.013*cursor.x,line-.074+.002*sin(t*1.4));
 float bw=mix(.088,.064,mobile);
 float distanceToBoat=length((uv-center)*vec2(aspect,3.8));
 float surface=line-uv.y;
 float depth=max(.0,surface);
 vec2 reflected=vec2(uv.x,line+depth);
 float color=air;
 if(surface>0.){
   vec2 water=vec2(q.x/(.9+depth*4.),log(.02+depth)*.31);
   float rip=noise(water*vec2(19.,252.)+vec2(.26*t,-t*.86));
   float swell=wind(water*vec2(9.,80.)+vec2(-.137*t,t*.64));
   ripple=(rip-.5)*.88+(swell-.5)*1.72;
   float ring=sin(distanceToBoat*169.-t*2.54)*exp(-distanceToBoat*13.);
   float trace=0.;
   for(int i=0;i<6;i++){
     float age=t-wakes[i].z;
     vec2 offset=(uv-wakes[i].xy*.5-.5)*vec2(aspect,3.1);
     float wave=length(offset)-.24*age;
     trace+=cos(146.*wave)*exp(-abs(wave)*25.)*(1.-smoothstep(0.,1.43,age));
   }
   ripple+=.43*ring+.8*trace;
   reflected+=vec2(.019,.062)*ripple*(.09+depth*3.9);
   float hillsBelow=hills(reflected,line,height);
   color=.842-.57*hillsBelow-.32*depth+.072*ripple+.067*swell;
   color+=.07*exp(-abs(q.x)*5.)+.092*ring+.144*trace;
   float reflection=vessel(vec2(reflected.x,reflected.y+2.*(center.y-line)),center,bw);
   color=mix(color,.1,.64*reflection);
 }
 color=mix(color,.034,vessel(uv,center,bw));
 float ray=wind(vec2(q.x/(1.36-q.y)+q.y*.06+t*.012,t*.051)*vec2(14.,1.));
 float deep=.018+.087*cloud+.34*pow(uv.y,3.)*pow(ray,1.7)+.06*glow;
 deep+=.032*gauze*energy;
 color=mix(color,deep,max(dark,.93*smoothstep(.04,.48,surface)*mid));
 color=mix(color,.023,mid*mid*.92);
 vec2 here=uv+vec2(ripple*.006,cloud*.028-.014)*mid*(1.-smoothstep(.26,.46,phase));
 vec4 life=texture2D(living,here);
 vec4 echo=texture2D(living,reflected);
 if(surface>0.){
   float wet=(1.-smoothstep(.14,.37,phase))*.41;
   float mirror=echo.r+color*(1.-echo.a);
   color=mix(color,mirror,wet);
   life*=smoothstep(.14,.32,phase);
 }
 life.r=mix(life.r,life.a*.74,smoothstep(.22,.38,phase)*(1.-smoothstep(.57,.74,phase)));
 life*=1.-(.56+.36*hold)*smoothstep(.856,.965,uv.y);
 color=life.r+color*(1.-life.a);
 float blur=0.;
 for(int i=0;i<8;i++){
   float a=2.4*float(i)+grain;
   vec2 delta=vec2(cos(a),sin(a))*(.003+.003*float(i))/sc;
   blur+=texture2D(living,here+delta).r*.125;
 }
 color+=dark*blur*.36;
 // Suspended plankton, with parallax between the light shafts.
 for(int i=1;i<=3;i++){
   float z=float(i);
   vec2 motes=(q+cursor*.014*z)*31./z+vec2(.72*sin(t*.17+z),-.27*t);
   float star=hash(floor(motes));
   float r=length(fract(motes)-.5);
   color+=dark*smoothstep(.85,1.,star)*(.13+.10*sin(t+star*91.))*(1.-smoothstep(0.,.062*z,r));
 }
 color-=smoothstep(.86,1.46,color)*.13;
 color+=mid*.035*gauze;
 color=mix(color,.81,(1.-smoothstep(.15,.26,phase))*.67*(1.-smoothstep(.0,.143,uv.y)));
 color-=.101*dot(q,q)/(1.+dot(q,q));
 color+=.042*grain;
 gl_FragColor=vec4(vec3(color),1.);
}

uniform sampler2D randomField;
uniform float time,wind,opening;
uniform vec3 source;
varying vec3 p,n;
varying float lightLevel;
varying float packedSnow;

vec3 grain(vec2 q){
 return texture2D(randomField,q/256.).rgb-.5;
}
void main(){
 vec2 uv=p.xz+vec2(.31,-.23)*p.y;
 vec3 a=grain(uv*1.9);
 vec3 b=grain(uv*7.+a.xy);
 vec3 c=grain(uv*26.+b.xy*1.7);
 vec3 d=grain(uv*114.);
 float vein=smoothstep(.03,.46,.13-n.y*.26+.36*a.z+.34*b.z+.28*c.z+abs(n.z)*.59);
 float ice=vein*.72+.14;
 vec3 N=normalize(n+(a*.26+b*.5+c*.77+d*.92)*ice);
 float light=dot(N,normalize(vec3(1.,.352,.04)));
 vec3 eye=normalize(cameraPosition-p);
 float fresnel=pow(1.-clamp(dot(N,eye),0.,1.),4.);
 float occlusion=exp(-dot(p.xz*p.xz,vec2(.122,.36)));
 float penumbra=exp(-dot((p.xz+vec2(1.3,-.6))*(p.xz+vec2(1.3,-.6)),vec2(.077,.222)));
 float cavity=clamp(.17+.86*N.y-.1*vein,0.,1.);
 vec3 col=mix(vec3(.168,.205,.28),vec3(.432,.462,.538),cavity);
 col+=vec3(.405,.41,.4)*smoothstep(.06,.91,light)*(.18+.82*lightLevel)*(1.-.86*penumbra);
 col+=.062*fresnel+.066*pow(max(0.,dot(reflect(-eye,N),source)),13.);
 col*=.96-vein*.18-.42*occlusion-.144*penumbra;
 col+=.062*c.z+.044*d.y;
 col*=1.-.18*smoothstep(3.,11.,p.z);
 col+=vec3(.37,.56,.8)*occlusion*(.14+wind*.21);
 // Spindrift sweeps across the hollows, closer to the surface than the high fog.
 float drift=grain(vec2(uv.x*.52-time*.71,uv.y*1.73)).y+.43*grain(uv*vec2(1.35,6.1)-vec2(time*1.31,0.)).z;
 col=mix(col,vec3(.864,.905,.95),(.145+.17*wind)*smoothstep(-.33,.63,drift));
 float far=max(0.,-p.z);
 float peaks=smoothstep(5.,20.,far);
 float mist=1.-exp(-far*.026);
 float valley=exp(-.61*abs(p.y+.62))*smoothstep(1.,12.,far);
 float powder=grain(vec2(uv.x*.19-.44*time,uv.y*.43)).x;
 float wisp=grain(uv*vec2(.34,1.63)-vec2(.2*time,0.)).y;
 float blowing=smoothstep(-.21,.52,powder+.42*wisp);
 float tone=dot(col,vec3(.21,.72,.07))*.41;
 float side=smoothstep(.22,.96,light)*lightLevel;
 float crags=.027+.057*cavity+.128*side+.02*c.z;
 tone=mix(tone,crags,peaks);
 tone=mix(tone,.114,.87*mist);
 tone+=.032*smoothstep(12.,44.,far)*(.42+.58*blowing);
 tone+=valley*(.036+.113*blowing)+.044*blowing*(1.-peaks);
 tone*=1.+min(0.,packedSnow)*.55;
 tone+=max(0.,packedSnow)*(.27+.49*max(0.,light));
 gl_FragColor=vec4(vec3(mix(tone,.055,.82*opening)),1.);
}

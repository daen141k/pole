// Each instance deposits one capillary peak and its analytical slope.
attribute vec4 seed;
uniform vec3 magnet;
uniform vec3 path[6];
uniform float time, bloom, progress, press, portrait, tide, speed, bridge, radius;
uniform vec3 sight;
uniform vec2 basin;
varying vec2 q, bend;
varying vec4 shape;
varying vec4 scale;
float bell(float r) { return exp(-r*r); }

void main(){
  bend=vec2(0.);
  if(seed.z < 0.){
    float angle=seed.x;
    float rad=seed.y;
    float ring=mix(.88,1.1,press);
    float r=rad;
    vec2 center=magnet.xz;
    float h=.095;
    float w=(1.-bloom)*.96;
    float pool=max(smoothstep(.005,.126,progress),press);
    w*=smoothstep(.0,.13,pool);
    r*=mix(.12,1.22,sqrt(pool))*(1.-.26*portrait);
    r*=1.-.18*smoothstep(.17,.34,progress);
    h*=mix(.4,1.25,pool);
    r*=1.+.041*sin(time*1.67)+.085*press;
    if(seed.z< -1.5){
      center=vec2(cos(angle),sin(angle))*rad;
      w*=smoothstep(.32,.54,progress);
      r=seed.w;
      h=seed.w*.42;
    }
    if(seed.z< -2.5){
      r=.712;
      float theta=angle+.072*sin(time*.45);
      center=vec2(cos(theta),sin(theta))*(ring+rad);
      center+=magnet.xz*.97;
      h=(.42+seed.w+.09*sin(3.*angle+time))*tide;
      w=tide;
    }
    if(seed.z < -3.5){
      center=magnet.xz;
      r=(.69-.12*portrait)*max(.18,pool);
      h=max(.04,magnet.y-radius-.063);
      q=position.xy;
      shape=vec4(h*bridge,0.,0.,-1.);
      scale=vec4(1.,r,.087,.29);
      gl_Position=vec4((center+q*r)/basin*2.,0.,1.);
      return;
    }
    if(w<.0001){gl_Position=vec4(-3.,-3.,0.,1.);return;}
    q = position.xy;
    shape=vec4(h*w,w,w,-1.);
    scale=vec4(1.,r,.32,(seed.z< -2.5)? .61:.033);
    gl_Position=vec4((center+q*r)/basin*2.,0.,1.);
    return;
  }
  vec2 id = seed.xy;
  float n = seed.z, m = seed.w;
  float d = length(id);
  float a = atan(id.y,id.x+0.001);
  float space = mix(0.79,0.64,bloom);
  // A small bend in the lattice breaks long mechanically straight sight lines.
  vec2 c = id * space;
  c += 0.121*vec2(sin(id.y*1.03+id.x*.52),cos(id.x*.85-id.y*.34));
  c += 0.075*vec2(sin(id.x*.5+time*.54),cos(id.y*.52-time*.46));
  c.x += 0.35*sin(.75*c.y);
  c *= mix(1.,.68,portrait);
  float unit = space*mix(1.,.72,portrait);
  vec2 s = c / mix(1.,.68,portrait);
  s.x *= 1.+.18*portrait;
  float left = length((s-vec2(-3.76,-.38))*vec2(.45,.44));
  float right = length((s-vec2(4.05,.53))*vec2(.49,.53));
  float mass = 2.61*bell(left) + 2.29*bell(right);
  mass += 1.16*bell(length((s-vec2(-6.9,1.9))*vec2(.59,.43))) + 1.00*bell(length((s-vec2(6.7,-1.62))*vec2(.61,.55)));
  mass += .94*bell(length((s-vec2(3.0,3.98))*vec2(.39,.8))) + .82*bell(length((s-vec2(-2.2,3.9))*vec2(.51,.91)));
  mass *= smoothstep(.72,2.38,abs(s.x-.28*sin(s.y*1.27)));
  // A viscous trail retains earlier positions after the magnet has passed.
  vec2 pull = magnet.xz-c;
  float l = length(pull);
  float trace=0.;
  for(int i=0;i<6;i++) {
    vec2 h = path[i].xy-c;
    trace=max(trace,path[i].z*(1.-.113*float(i))*exp(-dot(h,h)*.61));
  }
  float surge = press*bell((l-.9)*1.24) + .47*trace;
  float arms = cos(a*7.+time*.22+1.25*sin(d*.91));
  float core = length(c);
  float corona = (1.66+.56*arms)*bell((core-1.66-.41*arms)*.96)+.84*bell((core-3.1)*1.45);
  corona *= 1.-smoothstep(3.25,4.0+.43*arms,core);
  // A single spreading meniscus first breaks into a low crown. The radial
  // front outruns the taller peaks so the outer islands never pop into view.
  float openRadius=1.01+2.55*smoothstep(.155,.41,progress);
  float crown=(.92+.19*arms)*bell((l-openRadius*.81)*1.48);
  float rise=smoothstep(.145,.26,progress+.023*arms-.033*(l-1.));
  float reach=smoothstep(.215,.47,progress);
  mass=mix(crown*rise,mass,reach);
  mass=mix(mass,corona,bloom);
  mass*=smoothstep(.144,.251,progress);
  mass*=1.-(1.-reach)*smoothstep(openRadius,openRadius+.96+reach*4.,l);
  mass *= 1.-tide;
  mass += (1.13-.49*tide)*surge*smoothstep(.145,.3,progress);
  mass *= 1.+.23*speed*bell((l-1.6)*1.12);
  if(mass<.002){gl_Position=vec4(-3.,-3.,0.,1.);return;}
  float wobble=sin(time*1.36+s.x*1.2+s.y*.72+n*.89);
  float strength=mass*(.76+.41*n+.046*wobble+.04*sin(s.y*4.9+time));
  float presence=smoothstep(.09,.46,strength);
  float height=strength*mix(1.,1.15-.14*bloom,portrait);
  height*=.95+.072*cos(time*.62+s.y*1.35+s.x*.7);
  // The magnet softens the field just under its belly.
  height = min(height, max(0.,magnet.y-.87)+smoothstep(.46,1.25,l)*3.2);
  float base = smoothstep(.06,.68,mass);
  float spread = (1.19+.23*m) * unit;
  vec2 tip = (.08+.115*bloom)*(-c/(.7+core)) + .065*vec2(n-.5,m-.5);
  tip += .31*(.25+surge)*pull/(1.+l*l*.6);
  tip *= smoothstep(.02,1.09,height);
  bend = tip/(unit+4.6*length(tip));
  vec2 off = position.xy * (spread+.18*unit);
  q = off/unit;
  scale = vec4(spread/unit,unit,.093+.067*m,.68+.23*n);
  vec2 center=c+tip;
  // Limit peaks between lens and magnet to preserve the silhouette during a drag.
  vec2 offset=center-magnet.xz;
  float front=dot(offset,sight.xy);
  float side=abs(dot(offset,vec2(-sight.y,sight.x)));
  float open=smoothstep(-.28,.44,front)*(1.-smoothstep(.41,.89,side));
  float under=max(.08,magnet.y-.61+front*.20);
  float clearance=length(offset);
  height=min(height,max(0.,magnet.y-.81)+smoothstep(.55,1.23,clearance)*3.2);
  height=mix(height,min(height,under),open*sight.z*press);
  shape = vec4(height,base,presence,m);
  gl_Position=vec4((center+off)/basin*2.,0.,1.);
}
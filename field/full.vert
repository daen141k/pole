varying vec2 v;
void main(){
  v=uv;
  gl_Position=vec4(position.xy,0.,1.);
}
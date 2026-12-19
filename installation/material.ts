import * as T from 'three'
const bounds = [-1.465, -1.062, -0.735, -0.381, -0.045, 0.539, 0.928, 1.451]
export function surface(maps: T.Texture[], i: number) {
  const pulse = { value: 0 }
  const gap = { value: 0 }
  const stone = new T.MeshStandardMaterial({
    color: 0xe9e6de,
    vertexColors: true,
    roughness: 0.72,
    envMapIntensity: 0.14,
  })
  stone.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      grain: { value: maps[0] },
      relief: { value: maps[1] },
      matte: { value: maps[2] },
      limits: { value: new T.Vector2(bounds[i], bounds[i + 1]) },
      pulse,
      gap,
    })
    const io = 'varying vec3 vCast, vFace; varying mat3 vBasis;\n'
    s.vertexShader =
      io +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
   vCast=position * 1.4579888 - vec3(.004122,.0070186,-.00071156);
   vFace=normal;
   vBasis=normalMatrix;`,
      )
    s.fragmentShader =
      io +
      `uniform sampler2D grain,relief,matte;
  uniform vec2 limits;
  uniform float pulse,gap;
  ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
   vec3 W=pow(abs(normalize(vFace)),vec3(5.)); W/=dot(W,vec3(1));
   vec3 P=vCast*.56;
   float t=dot(W,vec3(texture2D(grain,P.zy).r, texture2D(grain,P.xz).r, texture2D(grain,P.xy).r));
   float edge=min(vCast.y-limits.x,limits.y-vCast.y);
   float trim=1.-smoothstep(.001,.006,edge);
   float dark=1.-smoothstep(.002,.045,edge);
   diffuseColor.rgb*=clamp(.65+(t-.83)*3.2,.15,1.)*(1.-gap*.28*dark);
   diffuseColor.rgb*=1.-.7*trim*gap;
  `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
   roughnessFactor=clamp(.72+1.6*(texture2D(matte,P.xy).r-.88)-trim*gap*.26,.16,.9);
  `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
   vec2 X=texture2D(relief,P.zy).rg-.5, Y=texture2D(relief,P.xz).rg-.5, Z=texture2D(relief,P.xy).rg-.5;
   vec3 detail=vec3(0.,X.yx)*W.x+vec3(Y.x,0.,Y.y)*W.y+vec3(Z,0.)*W.z;
   normal=normalize(normal+vBasis*detail*2.05);
  `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
   outgoingLight+=vec3(.95,.95,1.)*(pulse*.038+trim*gap*(.08+pulse*.77));
   #include <opaque_fragment>`,
        )
  }
  const silver = new T.MeshStandardMaterial({
    color: 0xc9c9c7,
    metalness: 0.93,
    roughness: 0.12,
    envMapIntensity: 1.75,
  })
  silver.onBeforeCompile = (s) => {
    s.uniforms.pulse = pulse
    s.vertexShader =
      'varying vec3 vCut;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCut=position;')
    s.fragmentShader =
      'varying vec3 vCut; uniform float pulse;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
  float r=length(vCut.xz);
  float etch=sin(260.*r)*(1.-smoothstep(.0012,.008,fwidth(r)));
  float roughnessFactor=.16+etch*.023;
  `,
        )
        .replace(
          '#include <opaque_fragment>',
          `vec3 dir=reflect(-normalize(vViewPosition),normal);
    float stripe=sin(dir.x*12.+dir.y*15.+dir.z*23.+vCut.x*2.9+vCut.y*3.2);
    float strip=pow(max(0.,stripe),12.);
    outgoingLight=outgoingLight*.21+vec3(.96,.97,1.)*(pulse*.45+.006+strip*.30*smoothstep(.12,.77,r)+etch*.002);
  #include <opaque_fragment>`,
        )
  }
  return { stone, silver, pulse, gap }
}

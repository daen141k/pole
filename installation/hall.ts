import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
// The high windows and dark drapes of the room, baked into the specular probe.
function probe() {
  const w = 384,
    h = 192,
    data = new Uint16Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x / w - 0.5) * Math.PI * 2,
        v = (y / h - 0.5) * Math.PI
      const side = Math.abs(Math.sin(u * 7.5))
      let l = v > 0 ? 0.089 : 0.032
      if (v > 0.08 && v < 0.97 && side < 0.4) l += 0.42
      if (v > 0.32 && v < 0.92 && Math.abs(u - 2.57) < 0.52) l += 5
      if (v > 0.85 && v < 1.38 && Math.cos(u * 6) > 0.3) l += 1.2
      if (Math.abs(v + 0.22) < 0.015) l += 1.7
      for (let i = 0; i < 4; i++) data[4 * (y * w + x) + i] = T.DataUtils.toHalfFloat(i === 3 ? 1 : l)
    }
  const t = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType)
  t.mapping = T.EquirectangularReflectionMapping
  t.needsUpdate = true
  return t
}
export function hall(scene: T.Scene, maps: T.Texture[], small: boolean) {
  scene.background = new T.Color(0x858585)
  scene.fog = new T.FogExp2(0x171719, 0.022)
  scene.environment = probe()
  const key = new T.DirectionalLight(0xfffdfa, 2.95)
  key.position.set(-5, 5, 1.4)
  key.castShadow = true
  key.shadow.mapSize.setScalar(small ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -3.3, right: 3.3, top: 3.3, bottom: -3.3, near: 0.1, far: 16 })
  key.shadow.normalBias = 0.007
  key.shadow.bias = -0.00015
  key.shadow.radius = 3
  const rim = new T.DirectionalLight(0xecf1ff, 5.1)
  rim.position.set(2, 1, -4)
  scene.add(key, rim, new T.HemisphereLight(0xfafafa, 0x939393, 0.08))
  const stone = new T.MeshStandardMaterial({
    color: 0x1e1e1e,
    map: maps[3],
    normalMap: maps[4],
    roughnessMap: maps[5],
    metalness: 0.63,
    roughness: 0.72,
    normalScale: new T.Vector2(0.29, 0.29),
  })
  const basalt = new T.MeshStandardMaterial({ color: 0x1e1e20, metalness: 0.48, roughness: 0.36 })
  const metal = new T.MeshStandardMaterial({ color: 0x848484, metalness: 0.94, roughness: 0.26 })
  function drum(profile: number[][], material: T.Material) {
    const geo = new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      192,
    )
    const m = new T.Mesh(geo, material)
    m.receiveShadow = true
    scene.add(m)
    return m
  }
  const ground = new T.Mesh(new T.PlaneGeometry(45, 45), stone)
  const uv = ground.geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i) * 8)
  ground.rotation.x = -Math.PI * 0.5
  ground.position.y = -2.44
  ground.receiveShadow = true
  scene.add(ground)
  for (let i = 0; i < 3; i++) {
    const r = 1.84 + i * 0.43,
      y = -2.02 - i * 0.14
    drum(
      [
        [r, y - 0.14],
        [r, y - 0.009],
        [r - 0.012, y],
        [0, y],
      ],
      i ? basalt : metal,
    )
    drum(
      [
        [r + 0.001, y - 0.041],
        [r + 0.001, y - 0.029],
      ],
      metal,
    )
  }
  drum(
    [
      [1.74, -2.02],
      [1.74, -2.009],
      [1.72, -1.991],
      [0, -1.991],
    ],
    basalt,
  )
  for (const r of [1.32, 1.37, 1.65, 2.964, 3, 4.8, 5.23]) {
    const y = r < 1.74 ? -1.988 : -2.435
    drum(
      [
        [r, y],
        [r - 0.012, y],
      ],
      metal,
    )
  }
  const base = new T.Mesh(
    new T.PlaneGeometry(4.5, 4.5),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;void main(){gl_FragColor=vec4(.008,.008,.01,.81*exp(-dot(v-.52,v-.52)*21.));}',
    }),
  )
  base.position.y = -1.98
  base.rotation.x = -Math.PI * 0.5
  scene.add(base)
  // A folded colonnade, in two staggered ranks.
  const obj = new T.Object3D()
  const concrete = stone.clone()
  concrete.color.set(0x1f1f20)
  const count = 126
  const ribs = new T.InstancedMesh(new RoundedBoxGeometry(0.416, 22, 1.62, 2, 0.026), concrete, count)
  const uv2 = ribs.geometry.attributes.uv
  for (let i = 0; i < uv2.count; i++) uv2.setXY(i, uv2.getX(i) * 0.45, uv2.getY(i) * 5)
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2
    const r = 10.6 + 0.58 * Math.cos(5 * a)
    obj.position.set(Math.sin(a) * r, 8.48, Math.cos(a) * r)
    obj.rotation.y = a + 0.24 + 0.28 * Math.sin(a * 4)
    obj.updateMatrix()
    ribs.setMatrixAt(i, obj.matrix)
    ribs.setColorAt(i, new T.Color().setScalar(0.42 + 0.51 * Math.pow(Math.sin(a * 3 + 1), 2)))
  }
  concrete.metalness = 0.04
  concrete.roughness = 1
  concrete.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 world;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `world=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
   #include <project_vertex>`,
      )
    s.fragmentShader =
      'varying vec3 world;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    float h=world.y+2.44;
    float angle=atan(world.x,world.z);
    outgoingLight=min(outgoingLight,vec3(.18));outgoingLight*=.007+.15*smoothstep(0.,6.,h);
    outgoingLight+=vec3(.04)*pow(max(0.,cos(angle*3.)),5.)*smoothstep(.0,4.,h);
    #include <opaque_fragment>`,
      )
  }
  stone.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 world;\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `world=(modelMatrix*vec4(transformed,1.)).xyz;
   #include <project_vertex>`,
      )
    s.fragmentShader =
      'varying vec3 world;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    float r=length(world.xz);
    outgoingLight*=.002+.33*(1.-smoothstep(4.,9.,r))*smoothstep(2.5,3.4,r);
    #include <opaque_fragment>`,
      )
  }
  scene.add(ribs)
  const back = new T.Mesh(
    new T.CylinderGeometry(13, 13, 28, 144, 1, true),
    new T.MeshBasicMaterial({ side: T.BackSide, color: 0x141415 }),
  )
  back.position.y = 8
  scene.add(back)
  const light = new T.SpotLight(0xfffaf5, 235, 34, 0.5, 0.92, 1.65)
  light.position.set(-1.5, 9, -3)
  light.target.position.set(-5, 2, -8)
  scene.add(light, light.target)
  return { key, rim, light }
}

import * as T from 'three'
import { rail, ease } from './motion'
import poolVertex from './pool.vert?raw'
import optics from './optics.frag?raw'
import sceneVertex from './scene.vert?raw'
import peaks from './pool.frag?raw'
import quad from './full.vert?raw'
import lens from './lens.frag?raw'

const ratio = 4 / 3
const basin = new T.Vector2(22, 22 / ratio)
const target = (width: number, height: number, depthBuffer = false) =>
  new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, depthBuffer })
function lattice() {
  const tile = new T.PlaneGeometry(2, 2)
  const mat = new T.InstancedBufferGeometry()
  mat.index = tile.index
  mat.attributes.position = tile.attributes.position
  const data: number[] = []
  let seed = 153
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let z = -20; z <= 20; z++)
    for (let x = -23; x <= 23; x++)
      data.push(
        x + 0.5 * (z & 1) + (random() - 0.5) * 0.216,
        z * 0.866 + (random() - 0.5) * 0.21,
        random(),
        random(),
      )
  data.push(0, 1.072, -1, 0, 0, 0.56, -4, 0)
  const flecks = [
    [-0.54, 1.03, 0.076],
    [-0.67, 1.21, 0.039],
    [0.66, 0.51, 0.044],
    [0.35, 1.47, 0.098],
    [0.58, 1.52, 0.027],
    [-0.35, 2.52, 0.115],
    [-0.46, 2.64, 0.059],
    [-0.49, 2.52, 0.028],
    [0.89, -1.03, 0.068],
    [1.26, -1.05, 0.034],
    [0.76, 3.54, 0.07],
  ]
  for (const [x, z, r] of flecks) data.push(Math.atan2(z, x), Math.hypot(x, z), -2, r * 1.72)
  for (let i = 0; i < 14; i++) data.push((i * Math.PI) / 7, 0.16, -3, 0.74 + random() * 0.23)
  for (let i = 0; i < 21; i++)
    data.push(((i + 0.5) * Math.PI * 2) / 21, 0.72, -3, 0.075 + random() * 0.13)
  mat.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(data), 4))
  mat.instanceCount = data.length / 4
  return mat
}
export function setUp(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, powerPreference: 'high-performance' })
  if (!renderer.extensions.has('EXT_color_buffer_float')) throw Error('Float buffers unavailable')
  renderer.setClearColor(0, 0)
  renderer.info.autoReset = false
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(33, 1, 0.1, 65)
  const small = innerWidth < 730
  const size = small ? 1408 : 2048
  const terrain = target(size, size / ratio)
  const frame = target(1, 1, true)
  const magnet = new T.Vector3(0, 1.11, 0)
  const path = Array.from({ length: 6 }, () => new T.Vector3())
  const viewport = new T.Vector2()
  const sight = new T.Vector3()
  const num = (v = 0) => ({ value: v })
  const u = {
    basin: { value: basin },
    time: num(),
    press: num(),
    speed: num(),
    progress: num(),
    dry: { value: true },
    bridge: num(),
    sight: { value: sight },
    tone: num(),
    portrait: num(),
    tide: num(),
    bloom: num(),
    aperture: num(),
    focus: num(),
    radius: num(0.563),
    viewport: { value: viewport },
    magnet: { value: magnet },
    path: { value: path },
    hills: { value: terrain.texture as T.Texture | null },
    frame: { value: frame.texture },
  }
  const profile = new T.Mesh(
    lattice(),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: poolVertex,
      fragmentShader: peaks,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
      depthTest: false,
      depthWrite: false,
    }),
  )
  profile.frustumCulled = false
  const plane = new T.Mesh(
    new T.PlaneGeometry(1, 1, small ? 640 : 1184, small ? 480 : 888),
    new T.ShaderMaterial({
      uniforms: u,
      defines: { STEPS: small ? 11 : 17 },
      vertexShader: sceneVertex,
      fragmentShader: optics,
      side: T.BackSide,
    }),
  )
  plane.frustumCulled = false
  const pearl = new T.Mesh(
    new T.SphereGeometry(1, 128, 96),
    new T.ShaderMaterial({
      uniforms: u,
      defines: { PEARL: 1, STEPS: 45 },
      vertexShader: sceneVertex,
      fragmentShader: optics,
    }),
  )
  // A flat receiver needs only two triangles until the first droplet appears.
  const floor = new T.Mesh(new T.PlaneGeometry(1, 1), plane.material)
  floor.frustumCulled = false
  scene.add(plane, floor, pearl)
  const finish = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      defines: { TAPS: small ? 12 : 22 },
      vertexShader: quad,
      fragmentShader: lens,
      depthTest: false,
      depthWrite: false,
    }),
  )
  finish.frustumCulled = false
  function resize(quality = 1) {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    const scale =
      Math.min(
        small ? 2 : 1.55,
        Math.max(1.43, devicePixelRatio),
        Math.sqrt(3350000 / innerWidth / innerHeight),
      ) * quality
    if (quality < 0.8 && terrain.width === size) {
      terrain.setSize(Math.round((size * 0.74) / 4) * 4, Math.round((size * 0.74) / 4) * 3)
      const old = plane.geometry
      plane.geometry = new T.PlaneGeometry(1, 1, small ? 368 : 768, small ? 276 : 576)
      old.dispose()
    }
    renderer.setSize(Math.round(innerWidth * scale), Math.round(innerHeight * scale), false)
    renderer.getDrawingBufferSize(viewport)
    frame.setSize(viewport.x, viewport.y)
  }
  resize()
  const screen = new T.Vector3()
  const look = new T.Vector3()
  function draw(
    p: number,
    t: number,
    dt: number,
    intro: number,
    px: number,
    py: number,
    down: number,
    speed: number,
    calm = false,
    hover = 0,
  ) {
    const f = rail(p, camera.aspect)
    const { angle, distance, yaw, high, lift, portrait, macro } = f
    u.portrait.value = portrait
    sight.set(Math.sin(yaw), Math.cos(yaw), 1 - high)
    u.tone.value = camera.aspect < 1.17 ? 1 : 1 - ease(0.3, 0.45, p) * (1 - ease(0.55, 0.65, p))
    u.time.value = t
    // The drop grows on the scroll rail. Touch can draw it up without advancing the camera.
    u.progress.value = p
    const contact = ease(0.059, 0.123, p) * (1 - ease(0.147, 0.225, p))
    u.bridge.value = Math.max(contact, hover * 0.86 * ease(0.045, 0.13, p), down) * (1 - f.bloom)
    u.press.value = down
    u.bloom.value = f.bloom
    u.speed.value = speed
    u.tide.value = ease(0.64, 0.98, p)
    const radius = 0.56 - 0.07 * portrait + (0.25 - 0.089 * portrait) * f.home
    u.radius.value = radius
    const ax =
      px *
      (0.26 -
        0.16 * portrait +
        down *
          Math.min(4.4, distance * 0.25 * camera.aspect) *
          (1 - 0.31 * portrait * macro) *
          (1 - 0.59 * lift))
    const az = py * (0.15 + down * (1.72 - 0.88 * lift))
    magnet.set(
      f.xmag + ax * Math.cos(yaw) + az * Math.sin(yaw),
      1.108 +
        0.27 * macro +
        0.88 * high -
        1.03 * lift +
        0.034 * Math.sin(t * 1.42) +
        f.home * (0.133 + 0.14 * (1 - ease(0.03, 0.96, intro))) -
        0.095 * contact -
        0.074 * hover * (1 - down) -
        (0.135 - 0.14 * portrait) * down -
        0.17 * py * down * (1 - high),
      az * Math.cos(yaw) - ax * Math.sin(yaw),
    )
    magnet.y = Math.max(radius + 0.116, magnet.y)
    pearl.position.copy(magnet)
    pearl.scale.setScalar(radius)
    look.set(f.targetX + 0.052 * px, f.targetY - 0.051 * py, 0)
    camera.position
      .setFromSphericalCoords(distance, Math.PI * 0.5 - angle, yaw + (0.022 + 0.125 * f.home) * px)
      .add(look)
    camera.lookAt(look)
    camera.updateMatrixWorld()
    for (let i = path.length - 1; i > 0; i--) path[i].lerp(path[i - 1], 1 - Math.exp(-dt * 9.5))
    path[0].set(magnet.x, magnet.z, down)
    if (calm) for (let i = 1; i < path.length; i++) path[i].copy(path[0])
    u.focus.value = distance - 0.31 - 0.46 * macro
    u.aperture.value = ((11 + 9 * macro - 9 * high) * viewport.y) / 940
    renderer.info.reset()
    const dry = p <= 0.005 && down === 0
    u.dry.value = floor.visible = dry
    plane.visible = !dry
    u.hills.value = dry ? null : terrain.texture
    if (!dry) {
      renderer.setRenderTarget(terrain)
      renderer.render(profile, camera)
    }
    renderer.setRenderTarget(frame)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(finish, camera)
    screen.copy(magnet).project(camera)
    return screen
  }
  function stats() {
    const { render, memory } = renderer.info
    return [render.triangles, render.calls, memory.geometries, memory.textures]
  }
  async function prepare() {
    await Promise.all([
      renderer.compileAsync(profile, camera),
      renderer.compileAsync(scene, camera),
      renderer.compileAsync(finish, camera),
    ])
  }
  function dispose() {
    for (const obj of [profile, plane, pearl, finish]) {
      obj.geometry.dispose()
      obj.material.dispose()
    }
    floor.geometry.dispose()
    terrain.dispose()
    frame.dispose()
    renderer.dispose()
  }
  return { resize, draw, stats, prepare, dispose }
}

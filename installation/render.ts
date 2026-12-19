import * as T from 'three'
import { atmosphere } from './air'
import { hall } from './hall'
import { portrait } from './model'
import { sample, layout, follow, ease } from './track'

const stagger = [-0.59, 0, 0.31, -0.34, 0.05, 0.48, 0.12]
const turn = [0.14, -0.6, 0.4, -0.23, -0.09, 0.29, -0.12]
export function create(canvas: HTMLCanvasElement, gltf: T.Group, maps: T.Texture[]) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const small = innerWidth < 700
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.97
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 65)
  const { key, rim, light } = hall(scene, maps, small)
  const air = atmosphere(scene)
  const { root, parts } = portrait(gltf, maps)
  scene.add(root)
  const ray = new T.Raycaster(),
    hits: T.Intersection[] = []
  const mouse = new T.Vector2()
  function pick(x: number, y: number, press = false) {
    mouse.set(x, y)
    for (let i = 0; i < (press ? 3 : 1); i++) {
      mouse.y = y + (i === 0 ? 0 : i === 1 ? 0.038 : -0.038)
      hits.length = 0
      ray.setFromCamera(mouse, camera)
      ray.intersectObject(root, true, hits)
      if (hits.length) return Number(hits[0].object.userData.layer)
    }
    return -1
  }
  let ratio = 1
  function resize() {
    camera.aspect = innerWidth / innerHeight
    const cap = Math.min(
      devicePixelRatio,
      innerWidth < 700 ? 1.9 : 1.35,
      Math.sqrt(2950000 / (innerWidth * innerHeight)),
    )
    renderer.setPixelRatio(cap * ratio)
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  let frames = 0,
    elapsed = 0
  function adapt(dt: number) {
    if (dt > 0.09) return
    elapsed += dt
    frames++
    if (elapsed < 3) return
    const hz = frames / elapsed
    const target = hz < 47 ? Math.max(0.74, ratio - 0.13) : hz > 58 ? Math.min(1, ratio + 0.065) : ratio
    if (target !== ratio) {
      ratio = target
      resize()
    }
    elapsed = frames = 0
  }
  const force = new Float32Array(7),
    slip = new Float32Array(7)

  function draw(
    dt: number,
    p: number,
    intro: number,
    time: number,
    x: number,
    y: number,
    layer: number,
    touch: number,
    drag: number,
    motion: boolean,
  ) {
    const k = sample(p),
      aspect = camera.aspect
    const end = ease(0.78, 1, p)
    const open = Math.min(1, k.open + 0.29 * intro)
    const yaw = k.yaw + x * 0.052 + 0.24 * intro
    const elevation = k.elevation + y * 0.033
    const narrow = 1 - ease(0.56, 1, aspect)
    const desired =
      k.radius * (1 + 0.092 * narrow * ease(0.315, 0.485, p) * (1 - ease(0.53, 0.64, p))) + intro * 0.94
    const d = Math.min(8.92, desired)
    camera.fov =
      (360 / Math.PI) * Math.atan((Math.tan((Math.PI * k.fov) / 360) * layout(aspect) * desired) / d)
    camera.updateProjectionMatrix()
    const at = k.y + (aspect <= 1.12 ? 0.25 : 0)
    camera.position.set(
      Math.sin(yaw) * Math.cos(elevation) * d,
      Math.sin(elevation) * d + at,
      Math.cos(yaw) * Math.cos(elevation) * d + k.z,
    )
    camera.lookAt(x * 0.034, at, k.z)
    camera.rotateZ(k.roll)
    root.position.y = Math.sin(time * 0.66) * 0.024 + 0.09 + 0.36 * open * open - 0.04 * end
    root.position.x = -0.179 * (1 - ease(0.04, 0.31, p))
    root.rotation.y = Math.sin(time * 0.25) * 0.038 - end * 0.32
    root.rotation.x = -end * 0.12
    for (let i = 0; i < 7; i++) {
      const { part, gap, pulse } = parts[i]
      const focus = i === layer ? touch : 0
      force[i] = motion ? follow(force[i], focus, dt, 12) : focus
      slip[i] = motion ? follow(slip[i], i === layer ? drag : 0, dt, 10) : i === layer ? drag : 0
      const f = force[i]
      let shift = 0
      for (let j = 0; j < 7; j++) if (i !== j) shift += (i < j ? -1 : 1) * force[j]
      part.position.y =
        (i - 3) * open * 0.268 + shift * 0.132 + open * 0.023 * Math.sin(time * 0.79 + i * 1.1)
      part.position.x = stagger[i] * open + f * 0.115 + Math.cos(yaw) * slip[i]
      part.position.z = turn[i] * open * 0.44 + f * 0.21 - Math.sin(yaw) * slip[i]
      part.rotation.y = turn[i] * open + slip[i] * 0.29 + f * 0.093
      pulse.value = f
      gap.value = Math.min(1, open * 15 + f + Math.abs(shift) * 2)
    }
    key.position.x = -5 + Math.sin(time * 0.32) * 0.27 + p * 3
    key.intensity = 2.93 - 1.48 * end - 1.65 * open * open + 0.14 * Math.sin(time * 0.5)
    rim.intensity =
      (4.2 + end * 0.36 - 3.1 * open) * (1 - 0.88 * ease(0.1, 0.31, p) * (1 - ease(0.42, 0.64, p)))
    light.intensity = 97 + open * 10 - 72 * end
    air(yaw, time, open * 0.44 + 0.23 * end)
    renderer.render(scene, camera)
  }
  function dispose() {
    scene.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.material.dispose()
        m.geometry.dispose()
        if (m instanceof T.InstancedMesh) m.dispose()
      }
    })
    maps.forEach((t) => t.dispose())
    scene.environment?.dispose()
    key.shadow.dispose()
    renderer.dispose()
  }
  return { draw, resize, renderer, scene, camera, adapt, dispose, pick }
}

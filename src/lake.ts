import {
  WebGLRenderer,
  WebGLRenderTarget,
  Mesh,
  Scene,
  OrthographicCamera,
  PerspectiveCamera,
  Vector2,
  Vector3,
  DataTexture,
  RedFormat,
  RepeatWrapping,
  LinearFilter,
  ShaderMaterial,
  Points,
  PlaneGeometry,
  MathUtils,
} from 'three'
import { life } from './life'
import { flight } from './flight'
import { shoreline, skiff } from './land'
import vertexShader from './grains.vert?raw'
import fragmentShader from './grains.frag?raw'
import water from './lake.frag?raw'

export function studio(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  const camera = new PerspectiveCamera(28, 1, 0.4, 90)
  camera.position.z = 20
  const sea = new Scene(),
    pass = new Scene()
  const screen = new OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const target = new WebGLRenderTarget(1, 1)
  renderer.setClearColor(0, 0)
  const noise = new DataTexture(
    Uint8Array.from({ length: 65536 }, () => Math.random() * 256),
    256,
    256,
    RedFormat,
  )
  noise.magFilter = noise.minFilter = LinearFilter
  noise.wrapS = noise.wrapT = RepeatWrapping
  noise.needsUpdate = true
  const wakes = Array.from({ length: 6 }, () => new Vector3(0, 0, -10))
  let nextWake = 0
  const uniforms = {
    wakes: { value: wakes },
    living: { value: target.texture },
    coast: { value: shoreline() },
    boat: { value: skiff() },
    field: { value: noise },
    t: { value: 0 },
    phase: { value: 0 },
    intro: { value: 1 },
    hold: { value: 0 },
    energy: { value: 0 },
    hover: { value: 0 },
    pixel: { value: 0 },
    aspect: { value: 1 },
    cursor: { value: new Vector2() },
    resolution: { value: new Vector2() },
  }
  const ink = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true })
  const animal = new Points(life(innerWidth < 680 ? 153000 : 267000), ink)
  animal.frustumCulled = false
  const birds = flight(uniforms)
  sea.add(animal, birds)
  pass.add(
    new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms,
        depthTest: false,
        depthWrite: false,
        fragmentShader: water,
        vertexShader: 'varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
      }),
    ),
  )
  let ratio = 1,
    w = 0,
    h = 0,
    quality = 1
  function resize(level = quality) {
    w = innerWidth
    h = innerHeight
    ratio = w / h
    quality = level
    camera.aspect = ratio
    const scale = Math.min(2, Math.max(1.46, devicePixelRatio) * quality, Math.sqrt(3600000 / (w * h)))
    const sw = Math.round(w * scale),
      sh = Math.round(h * scale)
    renderer.setSize(sw, sh, false)
    target.setSize(sw, sh)
    uniforms.resolution.value.set(sw, sh)
    uniforms.aspect.value = ratio
  }
  const frame = { cx: 0, cy: 0, radius: 0, scale: 0 }
  function draw(
    t: number,
    phase: number,
    energy: number,
    x: number,
    y: number,
    hover: number,
    hold: number,
    intro: number,
    px: number,
    py: number,
  ) {
    const f = MathUtils.smoothstep(phase, 0.12, 0.87)
    const mobile = ratio < 1.09
    const cx = (mobile ? 0.5 : 0.647) - x * 0.018
    const cy = (mobile ? 0.492 : 0.399) + y * 0.011 + intro * 0.067 + 0.095 * f
    const scale = MathUtils.lerp(
      Math.min(1.01, ratio * (mobile ? 0.84 : 0.49)),
      Math.min(0.978, ratio * (mobile ? 1.21 : 0.66)),
      f,
    )
    const plunge = MathUtils.smoothstep(phase, 0.18, 0.405) * (1 - MathUtils.smoothstep(phase, 0.57, 0.88))
    camera.setViewOffset(w, h, (0.5 - cx) * w * (1 - plunge), (0.5 - cy) * h * (1 - plunge), w, h)
    animal.scale.setScalar(scale)
    birds.scale.setScalar(scale)
    uniforms.t.value = t
    uniforms.phase.value = phase
    uniforms.hold.value = hold
    uniforms.energy.value = energy
    uniforms.hover.value = hover
    uniforms.intro.value = intro
    uniforms.cursor.value.set(px, py)
    const prev = wakes[(nextWake + 5) % 6]
    if (
      phase < 0.12 &&
      py < -0.41 &&
      t - prev.z > 0.09 &&
      Math.hypot((px - prev.x) * ratio, py - prev.y) > 0.054
    ) {
      wakes[nextWake].set(px, py, t)
      nextWake = (nextWake + 1) % 6
    }
    uniforms.pixel.value = target.height * 0.1 * scale
    ink.depthWrite = phase < 0.24
    birds.visible = phase < 0.38
    renderer.setRenderTarget(target)
    renderer.render(sea, camera)
    renderer.setRenderTarget(null)
    renderer.render(pass, screen)
    frame.cx = cx * w
    frame.cy = cy * h
    frame.scale = scale * h * 0.1
    frame.radius = frame.scale * 4.85
    return frame
  }
  return { draw, resize }
}

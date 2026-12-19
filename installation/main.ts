import './main.css'
import { byId, html, ui } from './ui'
import { input } from './input'
import { ease, follow } from './track'
import { collect } from './load'
import { create } from './render'
import { Sound } from './sound'
const canvas = byId<HTMLCanvasElement>('scene')
const load = byId('load')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const status = load.querySelector('span')!
function failed() {
  html.classList.remove('ready')
  status.textContent = 'Не удалось открыть сцену. Проверьте WebGL 2.'
  load.querySelector('a')!.hidden = false
}
async function main() {
  const { gltf, maps, tick } = await collect((f) => {
    status.textContent = Math.round(f * 100) + '%'
  })
  const app = create(canvas, gltf.scene, maps)
  const audio = new Sound(),
    view = ui(audio)
  const controls = input(canvas, app.pick, view.unlock)
  const read = () => Math.min(1, Math.max(0, scrollY / (html.scrollHeight - innerHeight)))
  let progress = read(),
    clock = 0
  const { renderer, scene, camera } = app
  await renderer.compileAsync(scene, camera)
  tick()
  app.draw(0, progress, reduced.matches ? 0 : 1, 0, 0, 0, -1, 0, 0, false)
  tick()
  const stats = renderer.info
  html.dataset.render = JSON.stringify([
    stats.render.triangles,
    stats.render.calls,
    stats.memory.geometries,
    stats.memory.textures,
  ])
  let start = 0,
    prev = 0,
    id = 0
  function frame(now: number) {
    const dt = prev ? Math.min(0.065, (now - prev) / 1000) : 1 / 60
    prev = now
    const moves = !reduced.matches
    const intro = moves ? 1 - ease(0, 1.72, (now - start) / 1000) : 0
    const to = read(),
      old = progress
    progress = moves ? old + Math.max(-1.1 * dt, Math.min(1.1 * dt, follow(old, to, dt, 6.85) - old)) : to
    if (Math.abs(to - progress) < 0.00015) progress = to
    if (moves) clock += dt
    if (view.notes.open) controls.clear()
    const hand = controls.read(dt, moves, Math.abs(old - progress) > 0.0005)
    app.draw(dt, progress, intro, clock, hand.x, hand.y, hand.layer, hand.touch, hand.drag, moves)
    audio.update(progress, hand.touch, hand.layer, hand.pan)
    view.update(progress, intro, hand.layer, hand.touch, hand.held)
    if (now - start > 2500) app.adapt(dt)
    id = requestAnimationFrame(frame)
  }
  function resize() {
    app.resize()
  }
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', () => {
    audio.freeze(document.hidden)
    if (document.hidden) {
      controls.clear()
      prev = 0
    }
  })
  window.addEventListener('pagehide', (e) => {
    if (e.persisted) return
    cancelAnimationFrame(id)
    app.dispose()
    audio.dispose()
  })
  canvas.addEventListener('webglcontextlost', failed)
  requestAnimationFrame((now) => {
    start = now
    byId('stage').inert = false
    html.classList.add('ready')
    frame(now)
  })
}
void main().catch((e) => {
  console.error(e)
  failed()
})

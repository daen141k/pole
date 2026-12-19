import './style.css'
import { setUp } from './scene'
import { ease, clamp, approach } from './motion'
import { control } from './input'

const html = document.documentElement
const get = <E extends HTMLElement>(id: string) => document.getElementById(id) as E
const canvas = get<HTMLCanvasElement>('scene')
const loading = get('load')
const progress = loading.querySelector('progress')!
const gate = get<HTMLButtonElement>('enter')
const main = document.querySelector('main')!
const next = get('next')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const listeners = new AbortController()
const { signal } = listeners
history.scrollRestoration = 'manual'
scrollTo(0, 0)

const travel = () => Math.max(1, html.scrollHeight - innerHeight)
const position = () => clamp(scrollY / travel())
let returning = false
next.addEventListener(
  'click',
  () => {
    const p = position()
    const destination = returning
      ? 0
      : ([0.13, 0.235, 0.41, 0.74, 0.9].find((at) => at > p + 0.02) ?? 1)
    scrollTo({ top: travel() * destination, behavior: reduced.matches ? 'instant' : 'smooth' })
  },
  { signal },
)
async function open() {
  let entered = false
  let lost = false
  let input: ReturnType<typeof control>
  let hover = 0
  progress.value = 2
  const app = setUp(canvas)
  let t = 0,
    last = 0,
    px = 0,
    py = 0,
    pressure = 0,
    speed = 0,
    queued = 0,
    quality = 1
  let p = position()
  let first = 0,
    elapsed = 0,
    frames = 0
  let dirty = true
  let disposed = false
  const invalidate = () => {
    dirty = true
  }
  function resize() {
    app.resize(quality)
    invalidate()
  }
  addEventListener('resize', resize, { signal })
  addEventListener('scroll', invalidate, { signal, passive: true })
  reduced.addEventListener('change', invalidate, { signal })
  for (const name of ['pointermove', 'pointerdown', 'pointerup', 'keyup', 'keydown'])
    addEventListener(name, invalidate, { signal, passive: true })
  document.addEventListener(
    'visibilitychange',
    () => {
      last = 0
      invalidate()
    },
    { signal },
  )
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault()
      lost = true
      loading.classList.remove('leaving')
      loading.inert = false
      gate.hidden = true
      loading.hidden = false
      get('status').textContent = 'Восстанавливаем поле…'
    },
    { signal },
  )
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      lost = false
      get('status').textContent = ''
      loading.hidden = entered
      gate.hidden = entered || !html.classList.contains('loaded')
      resize()
    },
    { signal },
  )

  function tick(now: number) {
    if (disposed) return
    queued = requestAnimationFrame(tick)
    const raw = last ? Math.max(0.001, (now - last) / 1000) : 1 / 60
    const dt = Math.min(0.058, raw)
    last = now
    const calm = reduced.matches
    if (document.hidden || lost) return
    if (!first) first = now
    const goal = position()
    const active = input.held || now < input.pulse ? 1 : 0
    if (calm && !dirty && pressure === active && !input.keyboard && Math.abs(goal - p) < 0.00001) {
      return
    }
    dirty = false
    if (!calm) t += dt
    const intro = calm ? 1 : clamp((now - first) / 2100)
    p = calm ? goal : approach(p, goal, 6.1, dt)
    if (Math.abs(p - goal) < 0.00004) p = goal
    if (input.keyboard) input.x = clamp(input.x + dt * 0.85 * input.keyboard, -1, 1)
    const x0 = px,
      y0 = py
    px = calm ? input.x : approach(px, input.x, active ? 11 : 4, dt)
    py = calm ? input.y : approach(py, input.y, active ? 11 : 4, dt)
    speed = approach(speed, clamp((Math.hypot(px - x0, py - y0) / dt) * 0.32), 7, dt)
    pressure = calm ? active : approach(pressure, active, active ? 9 : 5.7, dt)
    if (Math.abs(pressure - active) < 0.0005) pressure = active

    const point = app.draw(p, t, dt, intro, px, py, pressure, speed, calm, hover)
    const gap = Math.hypot(((input.x - point.x) * innerWidth) / innerHeight, input.y + point.y)
    const near = input.present && gap < 0.19 + 0.12 * (1 - ease(0.36, 0.65, p))
    canvas.classList.toggle('near', near)
    hover = calm ? 0 : approach(hover, near ? 1 : 0, near ? 4.7 : 7.6, dt)

    html.dataset.progress = p.toFixed(5)
    html.dataset.touch = pressure.toFixed(4)
    if (returning !== p > 0.971) {
      returning = !returning
      next.classList.toggle('back', returning)
      next.setAttribute('aria-label', returning ? 'В начало' : 'Следующий ракурс')
    }

    if (!calm && intro >= 1) {
      elapsed += Math.min(0.22, raw)
      frames++
      if (elapsed > 1.8) {
        if (frames / elapsed < 48 && quality > 0.64) {
          quality = Math.max(0.64, quality * 0.84)
          resize()
        }
        elapsed = frames = 0
      }
    }
  }
  function close() {
    disposed = true
    listeners.abort()
    cancelAnimationFrame(queued)
    app.dispose()
  }
  addEventListener(
    'pagehide',
    (e) => {
      if (!e.persisted) close()
    },
    { signal },
  )
  if (import.meta.hot) import.meta.hot.dispose(close)
  progress.value = 3
  await Promise.all([document.fonts.load('420 14px Onest', 'Нажмите'), app.prepare()])
  if (disposed) return
  app.draw(p, 0, 0, reduced.matches ? 1 : 0, 0, 0, 0, 0)
  html.dataset.render = JSON.stringify(app.stats())
  progress.value = 4
  progress.hidden = true
  gate.hidden = lost
  html.classList.add('loaded')
  gate.focus({ preventScroll: true })
  loading.addEventListener(
    'click',
    (event) => {
      if (lost || entered) return
      entered = true

      loading.inert = true
      main.inert = false
      input = control(canvas, signal)
      loading.classList.add('leaving')
      html.classList.add('ready')
      if (event.detail === 0) canvas.focus({ preventScroll: true })
      tick(performance.now())
      setTimeout(
        () => {
          if (!lost) loading.hidden = true
        },
        reduced.matches ? 0 : 480,
      )
    },
    { signal },
  )
}
open().catch((error) => {
  progress.hidden = true
  get('status').textContent =
    'Для просмотра нужен WebGL 2 с аппаратным ускорением. Проверьте настройки браузера и обновите страницу.'
  console.error(error)
})

import { byId, html } from './ui'
import { follow } from './track'
export function input(
  canvas: HTMLCanvasElement,
  pick: (x: number, y: number, press?: boolean) => number,
  unlock: () => void,
) {
  let x = 0,
    y = 0,
    ax = 0,
    ay = 0,
    inside = false,
    changed = false,
    held = false,
    layer = -1,
    origin = 0,
    drag = 0,
    touch = 0,
    lastDown = -1000
  let captured = -1,
    key = '',
    lastLayer = -1
  const cursor = byId('pointer')
  function point(e: PointerEvent) {
    x = (2 * e.clientX) / innerWidth - 1
    y = 1 - (2 * e.clientY) / innerHeight
    inside = true
    changed = true
    if (captured !== -1) drag = Math.min(0.77, Math.max(-0.77, (x - origin) * 1.24))
    cursor.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)'
  }
  function leave() {
    if (!held) {
      inside = false
      layer = -1
      x = y = 0
    }
  }
  canvas.onpointermove = (e) => {
    if (e.isPrimary) point(e)
  }
  canvas.onpointerleave = leave
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || key) return
    point(e)
    unlock()
    layer = pick(x, y, true)
    if (layer < 0) return
    held = true
    captured = e.pointerId
    canvas.setPointerCapture(captured)
    origin = x
    drag = 0
    lastDown = performance.now()
    lastLayer = layer
  }
  function release(e: PointerEvent) {
    if (!e.isPrimary) return
    if (captured === e.pointerId) {
      held = false
      drag = 0
      captured = -1
      changed = true
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    }
    if (e.pointerType !== 'mouse' || e.type === 'pointercancel') leave()
  }
  canvas.onpointercancel = canvas.onpointerup = release
  window.addEventListener('keydown', (e) => {
    if (
      document.querySelector('dialog[open]') ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      !html.classList.contains('ready')
    )
      return
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'End', 'Home'].includes(e.code)) unlock()
    if (captured !== -1 || key || e.repeat) return
    if (/^[1-7]$/.test(e.key) || (e.code === 'Space' && document.activeElement === canvas)) {
      e.preventDefault()
      key = e.code
      held = true
      unlock()
      layer = key === 'Space' ? 3 : Number(e.key) - 1
      lastDown = performance.now()
      lastLayer = layer
    }
  })
  window.addEventListener('keyup', (e) => {
    if (key === e.code) {
      key = ''
      held = false
      leave()
    }
  })
  const clear = () => {
    held = false
    key = ''
    drag = 0
    captured = -1
    lastDown = -1000
    leave()
  }
  window.addEventListener('blur', clear)
  function read(dt: number, motion: boolean, scrolling: boolean) {
    if (changed && !held && inside) layer = pick(x, y)
    else if (scrolling && !held) layer = -1
    changed = false
    const fresh = performance.now() - lastDown < 215
    const pressure = held || fresh ? 1 : layer !== -1 ? 0.22 : 0
    touch = motion ? follow(touch, pressure, dt, pressure > touch ? 18 : 9) : pressure
    ax = motion ? follow(ax, x, dt, 3.8) : 0
    ay = motion ? follow(ay, y, dt, 3.8) : 0
    html.classList.toggle('key', !!key)
    return { x: ax, y: ay, layer: fresh ? lastLayer : layer, touch, drag, held, pan: x }
  }
  return { read, clear }
}

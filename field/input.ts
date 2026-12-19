import { clamp } from './motion'

export function control(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const input = { x: 0, y: 0, present: false, held: false, pulse: 0, keyboard: 0 }
  let pointer: number | null = null
  const keys = new Set<string>()
  const options = { signal }
  const locate = (e: PointerEvent) => {
    input.present = true
    input.x = clamp((2 * e.clientX) / innerWidth - 1, -1, 1)
    input.y = clamp((2 * e.clientY) / innerHeight - 1, -1, 1)
  }
  function hold() {
    input.held = true
    input.pulse = performance.now() + 155
    document.documentElement.classList.add('held')
  }
  function release() {
    pointer = null
    keys.clear()
    input.held = false
    input.keyboard = 0
    document.documentElement.classList.remove('held')
  }
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (e.isPrimary) locate(e)
    },
    options,
  )
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      locate(e)
      hold()
    },
    options,
  )
  for (const event of ['pointerup', 'lostpointercapture', 'pointercancel'] as const)
    canvas.addEventListener(
      event,
      (e) => {
        if (e.pointerId === pointer) {
          pointer = null
          if (!keys.size) release()
        }
      },
      options,
    )
  canvas.addEventListener(
    'pointerleave',
    () => {
      input.present = false
      if (!input.held) input.x = input.y = 0
    },
    options,
  )
  addEventListener('blur', release, options)
  addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target instanceof HTMLButtonElement && ['Space', 'Enter'].includes(e.code)) return
      if (!['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) return
      e.preventDefault()
      keys.add(e.code)
      if (!input.held) hold()
      if (e.code !== 'Space') input.keyboard = e.code === 'ArrowLeft' ? -1 : 1
    },
    options,
  )
  addEventListener(
    'keyup',
    (e) => {
      if (!keys.delete(e.code)) return
      input.keyboard = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))
      if (!keys.size && pointer === null) release()
    },
    options,
  )
  return input
}

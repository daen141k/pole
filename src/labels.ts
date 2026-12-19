import { MathUtils } from 'three'
const { smoothstep: s } = MathUtils
type Frame = { cx: number; cy: number; scale: number }

export function instruments(canvas: HTMLCanvasElement, type: () => void) {
  const g = canvas.getContext('2d')!
  let w = 0,
    h = 0
  function resize() {
    w = innerWidth
    h = innerHeight
    const d = Math.min(2, Math.max(1.5, devicePixelRatio))
    canvas.width = w * d
    canvas.height = h * d
    g.setTransform(d, 0, 0, d, 0, 0)
  }
  resize()
  window.addEventListener('resize', resize)
  let last = ''
  const title = document.createElement('canvas')
  title.width = 1390
  title.height = 450
  const c = title.getContext('2d')!
  function drawTitle() {
    c.clearRect(0, 0, 1390, 450)
    c.font = '510 520px "Manrope Variable", Arial'
    c.letterSpacing = '-39px'
    c.fillStyle = '#111'
    c.fillText('17:83', 0, 407, 1370)
  }
  drawTitle()
  document.fonts.load('510 520px "Manrope Variable"', '17:83').then(drawTitle)
  return function draw(
    { cx, cy, scale }: Frame,
    p: number,
    t: number,
    hover: number,
    hold: number,
    x: number,
    y: number,
    intro: number,
  ) {
    const mobile = w / h < 1.09
    const font = Math.max(10, Math.min(w * 0.0093, 16))
    const deep = s(p, 0.235, 0.275)
    const night = p > 0.5
    const show = (night ? s(p, 0.6, 0.95) : 1 - s(p, 0.055, 0.32)) * (1 - s(intro, 0, 0.66))
    const col = night ? '#f4f4f4' : '#141414'
    document.documentElement.style.setProperty('--deep', String(deep))
    g.clearRect(0, 0, w, h)
    g.font = font + 'px "IBM Plex Mono",monospace'
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.lineWidth = 0.9
    g.fillStyle = g.strokeStyle = col
    const left = (mobile ? 0.075 : 0.072) * w - x * 3
    const top = (mobile ? Math.max(94, h * 0.168) : h * 0.342) - y * 3
    const width = mobile ? Math.min(0.57 * w, 0.25 * h) : Math.min(0.285 * w, h * 0.54)
    g.globalAlpha = show
    const caption = night ? '02   /   ПОД ВОДОЙ' : '01   /   НАД ВОДОЙ'
    const cap = caption.slice(0, Math.ceil(show * caption.length))
    if (last !== cap && cap.length > last.length) type()
    last = cap
    g.fillRect(left + 3, top - font * 1.14, 5, 5)
    g.fillText(cap, left + 18, top - font * 1.14 + 2.5)
    const tw = width * 1.11,
      th = (tw * 450) / 1390
    if (!night) {
      for (let i = 0; i < 50; i++) {
        const off =
          (1 - show) * Math.sin(i * 0.27 + t) * width * 0.045 +
          hold * Math.sin(i * 0.23 + t * 3) * width * 0.008
        g.drawImage(title, 0, i * 9, 1390, 9, left + off, top + (i * th) / 50, tw, th / 50 + 0.37)
      }
    } else {
      g.save()
      g.font = '430 ' + width * 0.265 + 'px "Manrope Variable", sans-serif'
      g.letterSpacing = -width * 0.019 + 'px'
      g.fillText('−83 м', left, top + th * 0.52)
      g.restore()
    }
    const hint = top + th + font * 1.45
    g.beginPath()
    g.arc(left + 10, hint, 7, 0, Math.PI * 2)
    g.stroke()
    g.beginPath()
    g.arc(left + 10, hint, 2 + hold * 3, 0, Math.PI * 2)
    g.fill()
    g.fillText(
      hold > 0.5
        ? 'ОТПУСТИТЕ, ЧТОБЫ СОБРАТЬ'
        : night
          ? 'УДЕРЖИВАЙТЕ, ЧТОБЫ РАССЕЯТЬ'
          : 'УДЕРЖИВАЙТЕ, ЧТОБЫ РАЗОГНАТЬ СТАЮ',
      left + 29,
      hint,
    )
    const focus = hover * (1 - hold) * show
    if (focus > 0.04) {
      g.globalAlpha = focus
      const a = cx - scale * (night ? 1.82 : 2.58),
        b = cy + scale * (night ? -1.6 : 0.18)
      const dy = scale * (night ? 1.14 : -2.24)
      g.beginPath()
      g.arc(a, b, 3.8, 0, 6.284)
      g.stroke()
      g.beginPath()
      g.moveTo(a, b)
      g.lineTo(a + scale * 0.72 * hover, b + dy * hover)
      g.lineTo(a + scale * 1.08 * hover, b + dy * hover)
      g.stroke()
      g.fillText(
        (night ? 'AURELIA' : 'MEGAPTERA  /  +17 М').slice(0, Math.ceil(20 * focus)),
        a + scale * 1.08 + 6,
        b + dy,
      )
    }
    g.globalAlpha = 1
  }
}

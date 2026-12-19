import { CanvasTexture, LinearFilter } from 'three'

// Paint successive mountain ranges with separate treelines on the banks.
export function shoreline() {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!
  const w = (c.width = 3072),
    h = (c.height = 1024)
  let seed = 8317
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const field = Array.from({ length: 4096 }, rnd)
  function fb(x: number) {
    const n = Math.floor(x),
      u = x - n
    return field[n & 4095] + (field[(n + 1) & 4095] - field[n & 4095]) * u * u * (3 - 2 * u)
  }
  g.fillStyle = 'white'
  g.fillRect(0, 0, w, h)
  for (let k = 0; k < 8; k++) {
    const ridge = []
    const depth = [168, 136, 102, 77, 55, 40, 28, 18][k]
    for (let i = 0; i < w; i++) {
      const u = i / w
      let f = 0
      for (let j = 0; j < 10; j++) f += (fb(7 * 2.09 ** j * u + k * 113 + j * 87) - 0.5) * 0.57 ** j
      const edge = Math.abs(u - 0.53) * 2
      const flank = k % 2 ? u : 1 - u
      const amp = k < 3 ? 0.36 + 0.9 * edge : Math.max(0, (flank - 0.41) * 2.1) ** 1.64
      const summit = (k < 3 ? depth - 53 + 115 * f : depth - 31) + amp * (295 - 17 * k + 167 * f)
      const hh = Math.max(0, summit)
      ridge.push(hh)
    }
    const gray = [224, 208, 184, 158, 124, 91, 60, 37][k]
    const grad = g.createLinearGradient(0, h - 210, 0, h)
    grad.addColorStop(0, 'rgb(' + [gray, gray, gray] + ')')
    const low = gray + (249 - gray) * (k < 5 ? 0.88 : 0.26)
    grad.addColorStop(1, 'rgb(' + [low, low, low] + ')')
    g.fillStyle = grad
    g.beginPath()
    g.moveTo(0, h)
    for (let i = 0; i < w; i++) g.lineTo(i, h - ridge[i])
    g.lineTo(w, h)
    g.fill()
    if (k < 3) continue
    for (let i = 0; i < w; i += 0.8 + rnd() * 2.2) {
      const base = h - ridge[Math.floor(i)]
      if (base > h - 3) continue
      const tall = (2 + powRand() * (k - 1) ** 1.64) * Math.min(1, (h - base) / 65)
      const lean = (rnd() - 0.5) * tall * 0.13
      g.globalAlpha = 0.55 + 0.45 * rnd()
      g.beginPath()
      for (const sign of [-1, 1]) {
        g.moveTo(i + lean, base - tall)
        for (let j = 1; j <= 9; j++) {
          g.lineTo(
            i + lean * (1 - j / 9) + sign * j * tall * (0.007 + 0.018 * rnd()),
            base - tall + j * tall * 0.108,
          )
          g.lineTo(i + lean * (1 - j / 9) + sign * j * tall * 0.006, base - tall + j * tall * 0.09)
        }
        g.lineTo(i, base + 3)
      }
      g.fill()
    }
    function powRand() {
      return rnd() ** 2
    }
    g.globalAlpha = 1
  }
  const tex = new CanvasTexture(c)
  tex.magFilter = LinearFilter
  return tex
}

export function skiff() {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!
  c.width = 640
  c.height = 340
  g.fillStyle = '#111'
  g.fill(new Path2D('M26 262 Q121 290 356 288 Q501 286 614 248 L563 315 Q464 334 98 324 Z'))
  g.fill(
    new Path2D(
      'M345 291 L340 246 327 177 316 186 294 175 290 125 311 81 336 63 Q317 29 346 22 Q367 20 372 42 L368 59 388 79 401 140 393 159 380 155 385 206 370 204 368 290 357 290 350 211 353 290 Z',
    ),
  )
  g.strokeStyle = '#191919'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(271, 72)
  g.lineTo(425, 339)
  g.stroke()
  g.strokeStyle = '#b9b9b9'
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(82, 286)
  g.quadraticCurveTo(300, 314, 559, 278)
  g.stroke()
  return new CanvasTexture(c)
}

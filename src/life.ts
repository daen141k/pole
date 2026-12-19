// Both organisms share one set of samples. Each grain keeps its identity on the dive.
import { BufferGeometry, Float32BufferAttribute, MathUtils } from 'three'
const { sin, cos, PI, abs, pow, max } = Math
const tau = 2 * PI
const smooth = MathUtils.smoothstep
function profile(a: number[], u: number) {
  const x = u * (a.length - 1)
  const i = Math.floor(x),
    f = x - i
  const get = (k: number) => a[Math.max(0, Math.min(i + k, a.length - 1))]
  const b = get(0),
    c = get(1),
    m = (c - get(-1)) / 2,
    n = (get(2) - b) / 2
  return b + f * (m + f * (3 * (c - b) - 2 * m - n + f * (2 * (b - c) + m + n)))
}
const top = [0.52, 1.02, 1.21, 1.18, 1.09, 0.92, 0.72, 0.56, 0.47, 0.6, 0.96]
const bottom = [0.52, -0.53, -0.81, -1, -1.03, -0.92, -0.65, -0.31, -0.035, 0.33, 0.79]
const width = [0, 0.79, 1, 1.06, 1.01, 0.87, 0.61, 0.41, 0.26, 0.139, 0.11]

export function life(count: number) {
  let seed = 78317
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const geom = new BufferGeometry()
  const whale = new Float32Array(count * 3),
    jelly = new Float32Array(count * 3)
  const info = new Float32Array(count * 4),
    scatter = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const kind = rand(),
      a = tau * rand(),
      u = rand(),
      v = rand(),
      side = rand() < 0.5 ? -1 : 1
    let x, y, z, tone
    if (kind < 0.779) {
      const f = 1 - pow(1 - u, 1.28)
      const upper = profile(top, f),
        lower = profile(bottom, f)
      const d = cos(a),
        s = sin(a)
      const grooves = smooth(f, 0.012, 0.08) * (1 - smooth(f, 0.34, 0.63))
      const pleat = pow(0.5 + 0.5 * cos(a * 54 + f * 2.7), 3) * grooves
      const belly = 1 - smooth(d, -0.48 + f * 0.42, -0.39 + f * 0.42)
      const r = 1 - 0.012 * pleat * belly
      x =
        -4.32 +
        8.65 * f -
        0.35 * sin(PI * Math.min(1, f / 0.23)) +
        0.09 * (1 - Math.abs(s)) * smooth(f, 0.9, 1)
      y = lower + (upper - lower) * (0.5 + 0.5 * d * r)
      z = s * profile(width, f) * r
      const jaw = 0.52 - 2.91 * f + 0.33 * sin(f * 11.7)
      const line = y - jaw
      const seam = (1 - smooth(f, 0.247, 0.303)) * Math.exp(-abs(line) * 31)
      tone = 0.027 + 0.24 * max(0, d) + (0.57 - 0.42 * pleat) * belly * grooves
      if (f < 0.25 && line > 0) tone *= 0.72
      tone *= 1 - 0.96 * seam
      const eye = Math.hypot((f - 0.246) * 8.94, (y + 0.177) * 1.5)
      if (eye < 0.11) tone = eye < 0.061 ? 0.005 : 0.56
      if (f < 0.25 && d > 0.2 && sin(f * 187) * cos(14 * a) > 0.87) {
        y += 0.044
        tone += 0.49
      }
    } else if (kind < 0.87) {
      // Long, swept, scalloped pectorals.
      const bend = sin(u * PI)
      const w = (0.19 + 0.23 * sin(PI * pow(u, 0.66))) * (1 - pow(u, side > 0 ? 3 : 1.65))
      const knuckle = 0.028 * cos(55 * u) * max(0, -cos(a))
      x = -1.52 + u * (side > 0 ? 2.54 : 1.75) - (side > 0 ? 0.33 : 0.34) * bend + w * cos(a) - knuckle
      y = -0.35 - u * (side > 0 ? 2.46 : 1.76) - 0.23 * bend + 0.45 * w * cos(a)
      z = side * (0.66 + u * 2.05 + 0.19 * bend + w * 0.32 * sin(a))
      tone = 0.053 + 0.26 * max(0, sin(a)) + 0.24 * pow(u, 2) + 0.18 * max(0, -cos(a)) + 0.14 * max(0, -side)
    } else if (kind < 0.974) {
      // Two swept flukes with a central notch, rolled toward the viewer.
      const w = pow(1 - u, 0.65) * (0.14 + 0.59 * sin(PI * pow(u, 0.5)))
      const q = w * cos(a)
      x = 4.195 + 0.79 * pow(u, 2.45) + q - 0.33 * sin(u * PI) + 0.035 * side * u
      y = 0.895 - side * 2.08 * u + 0.13 * u * u + 0.31 * q + 0.045 * sin(a)
      z = side * 1.49 * u + q * 0.5 + 0.09 * sin(a)
      tone = 0.11 + 0.29 * max(0, sin(a)) + 0.19 * max(0, cos(a))
    } else {
      x = 0.57 + u * 1.21
      y = 0.65 - 0.19 * u + v * (0.5 * pow(sin(PI * u), 3) + 0.135)
      x += v * 0.65
      z = side * 0.16 * (1 - v)
      tone = 0.12 + 0.22 * v
    }
    const fleck = rand()
    const spread = pow(rand(), 37) * (0.17 + 0.86 * smooth(x, -2, 5))
    const grain = 0.015 * rand() + spread
    whale.set([x + grain * (rand() - 0.32), y + grain * (rand() - 0.52), z + grain * (rand() - 0.5)], i * 3)
    tone += 0.055 * sin(x * 14 + sin(y * 23) + sin(z * 16)) + 0.105 * (rand() - 0.5)
    if (fleck > 0.976) tone += 0.45
    // Bell ribs, folded oral arms and fine, individually seeded tentacles.
    const k = rand(),
      l = rand()
    let b = rand() * tau,
      jx,
      jy,
      jz,
      glow
    if (k < 0.51) {
      const h = l * 1.73
      const rib = pow(0.5 + 0.5 * cos(32 * b), 7)
      const r = 2.49 * sin(h) * (1 + 0.017 * rib + 0.033 * sin(b * 8))
      jx = r * cos(b)
      jz = r * sin(b)
      jy = 1.38 + 2.18 * cos(h) + pow(l, 6) * (0.11 * sin(b * 16) + 0.077 * sin(b * 32))
      glow = 0.055 + 0.68 * rib + 0.65 * pow(l, 15) + 0.15 * pow(cos(8 * b), 4)
    } else if (k < 0.73) {
      const j = Math.floor(rand() * 8)
      b = (j * PI) / 4 + 1.4 * sin(5 * l) + rand() * 0.45
      const r = 0.51 + 0.44 * sin(7 * l + j) + 0.21 * cos(65 * l + b * 6)
      jx = cos(b) * r
      jz = sin(b) * r
      jy = 1.62 - (3.6 + sin(j) * 0.73) * l + 0.14 * cos(b * 14)
      glow = 0.12 + 0.31 * rand()
    } else {
      const j = Math.floor(rand() * 103)
      b = (j * tau) / 103
      const r = 2.45 - 0.8 * l + 0.27 * sin(l * 9 + b * 8)
      jx = r * cos(b) + 0.25 * sin(l * 9 + b * 5) * l
      jz = r * sin(b)
      jy = 1.04 - (4.8 + 1.91 * cos(j * 71)) * l + 0.105 * sin(b * 16) + 0.077 * sin(b * 32)
      glow = (0.56 + 0.42 * cos(j * 33)) * (1 - l * 0.77)
    }
    jelly.set([jx, jy, jz], i * 3)
    info.set([tone, glow, rand(), rand()], i * 4)
    scatter.set([(rand() - 0.5) * 12, (rand() - 0.5) * 6, (rand() - 0.5) * 8], i * 3)
  }
  for (const [name, array, size] of [
    ['position', whale, 3],
    ['deep', jelly, 3],
    ['ink', info, 4],
    ['drift', scatter, 3],
  ] as const)
    geom.setAttribute(name, new Float32BufferAttribute(array, size))
  return geom
}

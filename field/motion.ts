export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(n, max))
export function ease(a: number, b: number, x: number) {
  const s = clamp((x - a) / (b - a))
  return s * s * (3 - 2 * s)
}
export function approach(n: number, t: number, rate: number, dt: number) {
  return t + (n - t) * Math.exp(-rate * dt)
}
export function rail(p: number, aspect: number) {
  const macro = ease(0.095, 0.35, p) * (1 - ease(0.39, 0.75, p))
  const high = ease(0.36, 0.935, p)
  const lift = ease(0.71, 1, p)
  const home = 1 - ease(0.095, 0.35, p)
  const portrait = 1 - ease(0.63, 1.43, aspect)
  const width = 1 / Math.min(1, aspect / 0.79)
  const yaw = 0.56 * ease(0.06, 0.38, p) + 0.98 * ease(0.38, 0.93, p)
  const angle = 0.305 - 0.115 * macro + 1.23 * high + 0.066 * home
  const distance =
    (11.38 -
      1.46 * home -
      (5.4 - portrait * 0.48) * macro +
      3.14 * high -
      5.56 * lift +
      0.86 * Math.sin(Math.PI * lift)) *
    (1 + (width - 1) * 0.14 + lift * (width - 1) * 0.82)
  const targetX = (-1.38 + 0.16 * portrait) * macro
  const targetY = (0.986 + 0.02 * portrait) * home + 0.98 * macro + 0.63 * high
  const bloom = ease(0.22, 0.68, p)
  const xmag = -1.18 * macro
  return { distance, yaw, angle, portrait, macro, high, lift, home, targetX, targetY, xmag, bloom }
}

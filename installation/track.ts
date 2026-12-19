export function follow(x: number, y: number, dt: number, speed: number) {
  return y + (x - y) * Math.exp(-dt * speed)
}
export function layout(aspect: number) {
  return Math.max(1, Math.min(2.08, 0.84 / aspect), 1.54 - 0.48 * aspect)
}
export function chapter(p: number) {
  return p < 0.3 ? 0.34 : p < 0.635 ? 0.68 : p < 0.956 ? 1 : 0
}
export function ease(a: number, b: number, x: number) {
  const f = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return f * f * (3 - 2 * f)
}
// progress, distance, yaw, elevation, gaze Y, gaze Z, fov, gap, roll
const keys = [
  [0, 9.0, 0.76, 0.01, -0.05, 0, 30, 0.245, 0],
  [0.12, 7, 0.55, 0.062, 0.04, 0.14, 29, 0.12, -0.018],
  [0.34, 3.54, 0.12, 0.038, 0.045, 0.58, 27, 0.032, -0.059],
  [0.46, 5.24, -0.24, 0.245, 0.17, 0.42, 30, 0.32, -0.035],
  [0.68, 8.84, -0.86, 0.395, 0.415, 0.04, 38, 1, 0.057],
  [0.81, 8.36, -1.1, 0.19, 0.15, 0, 35, 0.57, 0.018],
  [1, 9.68, -0.56, -0.017, -0.12, 0, 30, 0, 0],
]
export function sample(p: number) {
  let j = 0
  while (j < keys.length - 2 && p > keys[j + 1][0]) j++
  const a = keys[j],
    b = keys[j + 1],
    m = keys[Math.max(0, j - 1)],
    n = keys[Math.min(keys.length - 1, j + 2)]
  const h = b[0] - a[0],
    t = (p - a[0]) / h
  function read(i: number) {
    const u = j === 0 ? 0 : ((b[i] - m[i]) * h) / (b[0] - m[0])
    const v = j === keys.length - 2 ? 0 : ((n[i] - a[i]) * h) / (n[0] - a[0])
    return a[i] + t * (u + t * (3 * (b[i] - a[i]) - 2 * u - v + t * (u + v - 2 * (b[i] - a[i]))))
  }
  return {
    radius: read(1),
    yaw: read(2),
    elevation: read(3),
    y: read(4),
    z: read(5),
    fov: read(6),
    open: a[7] + (b[7] - a[7]) * ease(0, 1, t),
    roll: read(8),
  }
}

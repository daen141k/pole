import test from 'node:test'
import assert from 'node:assert/strict'
import { rail, ease, clamp, approach } from '../field/motion.ts'

test('Camera remains above the surface and continuous across all aspect ratios', () => {
  for (const a of [0.4, 0.46, 0.56, 1, 1.3, 1.6, 1.78, 2.4]) {
    let f = rail(0, a)
    for (let i = 1; i <= 360; i++) {
      const next = rail(i / 360, a)
      for (const k in f) assert.ok(Number.isFinite(next[k]) && Math.abs(f[k] - next[k]) < 0.17, k)
      assert.ok(next.distance > 5 && next.angle > 0.1 && next.angle < Math.PI / 2)
      assert.deepEqual(next, rail(i / 360, a))
      f = next
    }
    assert.ok(rail(0.35, a).distance < 0.7 * rail(0, a).distance)
    assert.equal(rail(1, a).lift, 1)
    assert.equal(rail(0, a).bloom, 0)
  }
})
test('Eased segments clamp exactly at both endpoints', () => {
  assert.equal(ease(0.22, 0.68, -2), 0)
  assert.equal(ease(0.22, 0.68, 2), 1)
  assert.equal(ease(0, 1, 0.5), 0.5)
  assert.equal(clamp(-4, -1, 1), -1)
})
test('Release time is independent of frame rate', () => {
  for (const rate of [24, 30, 60, 90, 120, 180]) {
    let value = 1
    for (let i = 0; i < rate; i++) value = approach(value, 0, 5.7, 1 / rate)
    assert.ok(Math.abs(value - Math.exp(-5.7)) < 0.000001)
  }
})

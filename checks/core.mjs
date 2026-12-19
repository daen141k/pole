import test from 'node:test'
import assert from 'node:assert/strict'
import { sample, follow, chapter, layout } from '../installation/track.ts'
test('seven-part composition fits and can be approached and retraced', () => {
  for (let aspect of [320 / 568, 390 / 844, 1, 1.77, 2.4]) {
    const frame = layout(aspect)
    assert.ok(frame >= 1 && frame < 2.1)
    let prev = sample(0)
    for (let i = 1; i <= 2000; i++) {
      const pose = sample(i / 2000)
      for (const k in pose) assert.ok(Math.abs(prev[k] - pose[k]) < 0.06, k)
      assert.ok(pose.radius > 2.2 && pose.open >= 0 && pose.open <= 1)
      prev = pose
    }
    assert.ok(sample(0).open < sample(0.65).open)
    assert.ok(sample(1).open < 0.02)
  }
})
test('chapter navigation reaches last frame and rewinds', () => {
  assert.equal(chapter(0), 0.34)
  assert.equal(chapter(0.34), 0.68)
  assert.equal(chapter(0.68), 1)
  assert.equal(chapter(1), 0)
})
test('damping is time based', () => {
  let a = 0
  for (let i = 0; i < 60; i++) a = follow(a, 1, 1 / 60, 6)
  assert.ok(Math.abs(a - follow(0, 1, 1, 6)) < 1e-5)
  assert.ok(a > 0.99 && a <= 1)
})

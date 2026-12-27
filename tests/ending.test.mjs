import test from 'node:test'
import assert from 'node:assert/strict'
import { timing } from '../src/story.ts'
import { lastLook } from '../src/ending.ts'

test('终幕先收眼神，吸气后泪痕向下延伸，字幕出现前定格', () => {
  const { sob, caption } = timing
  assert.deepEqual(lastLook(0), { eye: 1, tear: 0 })
  assert.ok(lastLook(sob).eye < 1)
  assert.equal(lastLook(sob).tear, 0)
  for (const fps of [24, 30, 60, 120]) {
    let prev = lastLook(0)
    for (let i = 1; i / fps < caption; i++) {
      const next = lastLook(i / fps)
      assert.ok(next.eye <= prev.eye && next.tear >= prev.tear)
      prev = next
    }
    assert.deepEqual(prev, { eye: 0, tear: 1 })
  }
})

test('最后一句只留声音，整句播放和等待重来时面部保持静止', () => {
  for (let i = 0; i <= 320; i++) {
    assert.deepEqual(lastLook(timing.caption + i / 60), { eye: 0, tear: 1 })
  }
  assert.deepEqual(lastLook(timing.home + 30), { eye: 0, tear: 1 })
})

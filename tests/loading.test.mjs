import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chapters } from '../src/story.ts'
import { inserts } from '../src/race.ts'

test('封面不取剧情图，重滑复用进行中的解码，分批备齐各幕和叠化图层', async (t) => {
  // Resolve the actual WebP imports with the same loader as the game.
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }
  })
  t.after(() => vite.close())
  const { gallery } = await vite.ssrLoadModule('/src/images.ts')
  const urls = []
  globalThis.Image = class {
    dataset = {}
    async decode() {
      urls.push(this.src)
      this.naturalWidth = 1
    }
  }
  t.after(() => delete globalThis.Image)
  const still = [],
    cutin = [],
    answer = []
  const layer = (keys) => ({ append: (img) => keys.push(img.dataset.art), style: { setProperty() {} } })
  const slides = gallery(layer(still), layer(cutin), layer(answer))
  assert.deepEqual(urls, [])

  for (const page of chapters) {
    const task = slides.prepare(page)
    assert.equal(slides.prepare(page), task)
    await task
    assert.equal(slides.prepare(page), 'ready')
    if (page === 'promise') {
      assert.deepEqual(still, ['promise'])
      assert.equal(urls.length, 1)
    }
    if (page === 'elder') await slides.prepare('chase')
    if (page === 'stunned') {
      assert.deepEqual(cutin, [
        'strain',
        'eyes',
        'slip_hand',
        ...inserts.map((shot) => shot.art),
        'sprint_blue',
        'sprint_orange'
      ])
      assert.equal(answer.length, 0)
    }
    assert.ok(still.includes(page), page)
  }
  assert.deepEqual(answer, ['finish'])
  assert.deepEqual(still.slice(-2), ['finish_wait', 'silence'])
  assert.ok(still.includes('again'))
  assert.ok(urls.every((url) => url.endsWith('.webp')))
  assert.equal(slides.frames.eyes.src, slides.frames.resolve.src)
})

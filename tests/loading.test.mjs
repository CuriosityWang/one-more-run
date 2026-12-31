import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chapters, dialogueShots } from '../src/story.ts'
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
      assert.deepEqual(still, ['promise_pout', 'promise'])
      assert.equal(urls.length, 2)
    }
    if (page === 'elder') await slides.prepare('chase')
    if (page === 'stunned') {
      assert.deepEqual(still.slice(-2), ['stunned', 'again'])
      assert.ok(!still.includes('recognition'))
      assert.deepEqual(cutin, ['strain', 'eyes', 'slip_hand', ...inserts.map((shot) => shot.art)])
      assert.equal(answer.length, 0)
    }
    for (const { art } of dialogueShots[page === 'stunned' ? 'again' : page])
      assert.ok(still.includes(art), art)
  }
  assert.deepEqual(answer, ['finish'])
  assert.deepEqual(still.slice(-2), ['silence_before', 'silence'])
  assert.ok(!still.includes('silence_speak'))
  assert.deepEqual(
    still.filter((key) => ['empty_seat', 'mourners', 'breath'].includes(key)),
    ['empty_seat', 'mourners', 'breath']
  )
  assert.ok(urls.every((url) => url.endsWith('.webp')))
  assert.equal(slides.frames.eyes.src, slides.frames.resolve.src)
})

test('雪原等待动作声解码，再试只取失败的那一份，不重复加载已备好的声音', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }
  })
  t.after(() => vite.close())
  const { Score } = await vite.ssrLoadModule('/src/sound.ts')
  const music = new Score()
  music.ac = { decodeAudioData: async (bytes) => bytes }
  const requests = new Map()
  const previous = globalThis.fetch
  t.after(() => {
    globalThis.fetch = previous
  })
  globalThis.fetch = async (url) => {
    const count = requests.get(url) || 0
    requests.set(url, count + 1)
    return new Response('sample', { status: url.includes('snow_glove') && !count ? 503 : 200 })
  }
  const first = music.prepareField()
  const second = music.prepareField()
  await assert.rejects(first, /snow_glove/)
  await assert.rejects(second, /snow_glove/)
  await music.prepareField()
  for (const key of ['nylon50', 'nylon57', 'nylon64', 'flute62', 'flute69', 'flute76'])
    assert.ok(music.samples.has(key), key)
  assert.ok(![...requests.keys()].some((url) => /\/(soft|horn|cello)\d+/.test(url)))
  for (const [url, count] of requests) assert.equal(count, url.includes('snow_glove') ? 2 : 1)
})

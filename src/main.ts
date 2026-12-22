import './style.css'
import { Run, type Change } from './race'
import { clamp, smooth, random } from './course'
import { slope } from './descent'
import { funeral, funeralShot, departure, departureShot } from './funeral'
import { Score } from './sound'
import { chapters, story, taunts, timing, canAnswer, type Page } from './story'
import { preload, type Frame } from './images'

const el = (id: string) => document.getElementById(id)!
const app = el('app'),
  play = el('slope') as HTMLCanvasElement
const still = el('still'),
  answer = el('answer'),
  insertLayer = el('cutin'),
  curtain = el('curtain')
const button = el('continue'),
  tuck = el('tuck'),
  words = el('words')
const touch = matchMedia('(pointer:coarse)').matches
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const music = new Score()
const keys = new Set<string>()
let world: Awaited<ReturnType<typeof slope>>
let frames: Awaited<ReturnType<typeof preload>>
let mode: 'title' | 'race' | 'story' = 'title',
  paused = false
let run: Run,
  photo: Page = 'promise',
  photoTime = 0
let lastFrame = 0,
  retryTime = 0,
  passedAt = 0
let launchAge = -1
let pressing = false,
  starting = false
let drag: { id: number; start: number; origin: number; target: number } | undefined
let transition:
  | { age: number; duration: number; effect: 'fog' | 'dim' | 'start'; changed: boolean; swap: () => void }
  | undefined
let activeStill: Frame | undefined, activeInsert: Frame | undefined
const keyHeld = () => pressing || keys.has('Space')

const loading = Promise.all([slope(play), preload(still, insertLayer, answer), document.fonts.ready]).then(
  ([scene, images]) => {
    world = scene
    frames = images
    app.classList.add('loaded')
  },
  (err) => {
    el('error').hidden = false
    el('error').textContent = '雪场加载失败。请使用支持 WebGL 2 的浏览器打开完整的离线文件。'
    console.error(err)
  }
)

function useFrame(layer: HTMLElement, key: Frame | undefined) {
  const last = layer === still ? activeStill : activeInsert
  if (key === last) return
  if (last) frames[last].hidden = true
  if (key) {
    frames[key].hidden = false
    layer.style.setProperty('--frame', 'url("' + frames[key].src + '")')
  }
  if (layer === still) activeStill = key
  else {
    activeInsert = key
    layer.hidden = !key
  }
}
function showMode(next: typeof mode, scene: string) {
  app.dataset.mode = mode = next
  app.dataset.scene = scene
  delete app.dataset.shot
  drag = undefined
  useFrame(insertLayer, undefined)
}
function resetCurtain() {
  curtain.className = ''
  curtain.style.opacity = '0'
  curtain.style.transform = ''
}
function wipe(u: number) {
  if (u <= 0 || u >= 1) {
    resetCurtain()
    return
  }
  curtain.className = reduced ? '' : 'fog'
  curtain.style.opacity = reduced ? String(1 - Math.abs(2 * u - 1)) : '1'
  if (!reduced) curtain.style.transform = 'translateX(' + (-100 + 148 * u) + '%)'
}
function cut(swap: () => void, effect: 'fog' | 'dim' | 'start' = 'fog', duration = 0.2) {
  transition = { age: 0, duration, effect, changed: false, swap }
}
function dissolve(dt: number) {
  const tr = transition!
  tr.age += dt
  const u = clamp(tr.age / tr.duration, 0, 1)
  if (u >= 0.5 && !tr.changed) {
    tr.changed = true
    tr.swap()
  }
  if (tr.effect === 'fog') wipe(u)
  else {
    curtain.className = tr.effect
    curtain.style.opacity = String(1 - smooth(Math.abs(0.5 - u), 0, 0.5))
  }
  if (u >= 1) {
    transition = undefined
    resetCurtain()
  }
}

function refreshAudio() {
  const button = el('sound')
  button.setAttribute('aria-label', music.enabled ? '关闭声音' : '开启声音')
  button.setAttribute('aria-pressed', String(music.enabled))
  button.querySelector('use')!.setAttribute('href', music.enabled ? '#volume' : '#muted')
}
function sound() {
  music.mute()
  refreshAudio()
}
function clearInput() {
  keys.clear()
  drag = undefined
  pressing = false
  tuck.classList.remove('held')
}
function title() {
  clearInput()
  showMode('title', 'cover')
  music.play('cover')
}
async function start() {
  if (mode !== 'title' || transition || starting) return
  starting = true
  await loading
  starting = false
  if (!world) return
  cut(() => begin(0), 'start', 0.35)
}
function begin(index: number) {
  run = new Run(index)
  retryTime = 0
  passedAt = 0
  showMode('race', run.chase ? 'chase' : run.last ? 'memories' : 'sport')
  world.begin(run)
  music.play(run.chase ? 'chase' : run.last ? 'return' : 'slope', index)
  updateHUD()
  world.draw(run, 0, false)
}
function scene(page: Page) {
  showMode('story', page)
  photo = page
  photoTime = 0
  launchAge = -1
  // Leave the previous pose underneath the raised hand. The background
  // can then change to the empty slope while the hand is fully opaque.
  if (page !== 'finish') useFrame(still, page === 'funeral' ? 'gold' : page)
  if (page === 'funeral') app.dataset.shot = 'gold'
  still.style.setProperty('--zoom', '1')
  still.style.setProperty('--jitter', '0px')
  const beat = story[page]
  words.style.removeProperty('opacity')
  words.replaceChildren()
  button.textContent = beat.button
  button.hidden = true
  el('home-end').hidden = true
  if (page === 'silence') {
    el('story').style.setProperty('--winter', '0')
    music.hardCut()
    for (const letter of beat.line) {
      const part = document.createElement('span')
      part.style.opacity = '0'
      part.textContent = letter
      words.append(part)
    }
  } else {
    if (page !== 'again') words.textContent = beat.line
    if (page === 'finish') {
      answer.hidden = false
      answer.style.opacity = words.style.opacity = '0'
      music.burst()
    } else {
      music.play(
        page === 'funeral'
          ? 'snow'
          : page === 'again'
            ? 'vision'
            : page === 'finish_wait'
              ? 'victory'
              : 'win',
        run.index
      )
    }
  }
}
function accept() {
  if (mode !== 'story' || transition || paused) return
  if (photo === 'silence') {
    if (!el('home-end').hidden) cut(title, 'dim', 1.05)
    return
  }
  if (launchAge >= 0 || !canAnswer(photo, photoTime)) return
  if (photo === 'funeral') {
    button.hidden = true
    launchAge = 0
    funeralFrame()
    music.skiDrop()
    return
  }
  const next = story[photo].next
  if (next === 'finish') scene(next)
  else if (next === 'funeral') {
    scene(next)
  } else if (typeof next === 'number') cut(() => begin(next))
}
function funeralFrame() {
  const t = photoTime
  const shot = launchAge >= 0 ? departureShot(launchAge) : funeralShot(t)
  app.dataset.shot = shot
  if (shot === 'tow' || shot === 'split' || shot === 'hitch') {
    useFrame(still, shot === 'hitch' ? undefined : 'witnesses')
    world.memorial(t)
    return
  }
  useFrame(still, shot)
  if (reduced) return
  let zoom = 1,
    pan = 0
  switch (shot) {
    case 'gold':
      zoom = 1.065 - 0.055 * smooth(t, 0, 0.89)
      break
    case 'mourners':
      zoom = 1 + 0.035 * smooth(t, 0.89, 2.48)
      break
    case 'breath':
      zoom = 1.036
      break
    case 'silver':
      if (t < funeral.tow) zoom = 1 + 0.051 * smooth(t, 2.48, 3.94)
      else {
        zoom = 1.1
        pan = -0.045 * smooth(t, funeral.glance, funeral.skis)
      }
      break
    case 'skis': {
      const settle = 1 - smooth(t, funeral.skis, funeral.skis + 0.43)
      pan = 0.048 * settle
      zoom = 1.011 + 0.105 * settle
      break
    }
    case 'alarm':
      zoom = 1.062 - 0.062 * smooth(t, funeral.crowd, funeral.crowd + 0.31)
      break
    case 'turn':
      zoom = 1 + 0.036 * smooth(t, funeral.turn, funeral.glance)
      break
    case 'resolve':
      zoom = 1 + 0.056 * smooth(t, funeral.resolve, funeral.prompt)
      break
    case 'grab_skis':
      zoom = 1 + 0.08 * smooth(launchAge, 0, departure.buckle)
      break
    case 'buckle':
      zoom = 1 + 0.06 * smooth(launchAge, departure.buckle, departure.push)
      break
    case 'push_off':
      zoom = 1 + 0.13 * smooth(launchAge, departure.push, departure.chase)
      break
  }
  still.style.setProperty('--zoom', String(zoom))
  still.style.setProperty('--jitter', pan * 100 + '%')
}

function memorialTick(old: number, dt: number) {
  if (launchAge >= 0) {
    const before = launchAge
    launchAge += dt
    if (before < departure.buckle && launchAge >= departure.buckle) music.buckle()
    if (before < departure.push && launchAge >= departure.push) music.pushOff()
    if (launchAge >= departure.chase - 0.1) {
      cut(() => begin(3))
      return
    }
  } else {
    music.procession(old, photoTime)
    if (canAnswer('funeral', photoTime)) button.hidden = false
  }
  funeralFrame()
}

function storyTick(dt: number) {
  const old = photoTime
  photoTime += dt
  if (photo === 'finish') {
    answer.style.opacity = String(smooth(photoTime, 0, timing.raise))
    words.style.opacity = String(
      smooth(photoTime, 0.04, 0.23) * (1 - smooth(photoTime, timing.hand - 0.17, timing.hand))
    )
    if (photoTime >= timing.hand) scene('silence')
    return
  }
  if (photo === 'silence') {
    if (!answer.hidden) {
      // Let the snow take Xiaoman's side first, in the silence before the wind.
      const winter = smooth(photoTime, 0, timing.silence)
      el('story').style.setProperty('--winter', String(winter))
      if (reduced) answer.style.opacity = String(1 - winter)
      answer.hidden = winter === 1
    }
    for (let j = 0; j < words.children.length; j++) {
      const letter = words.children[j] as HTMLElement
      letter.style.opacity = String(
        smooth(photoTime - timing.letter * j, timing.caption, timing.caption + 0.97)
      )
    }
    if (photoTime >= timing.home) el('home-end').hidden = false
    return
  }
  if (photo === 'funeral') {
    memorialTick(old, dt)
    return
  } else if (photo === 'again') {
    if (old < timing.cheer && photoTime >= timing.cheer) {
      words.textContent = story.again.line
      music.taunt()
    }
    // The race begins at the centre of the snow wipe, not after it.
    const wipeDuration = 0.2
    if (photoTime >= story.again.offerAt - wipeDuration / 2) cut(() => begin(4), 'fog', wipeDuration)
  } else if (photo === 'finish_wait') {
    if (old < timing.laugh && photoTime >= timing.laugh) words.textContent = ''
  } else if (!reduced) still.style.setProperty('--zoom', String(1 + 0.032 * smooth(photoTime, 0, 4.6)))
  if (canAnswer(photo, photoTime)) button.hidden = false
}
function message(id: string, text: string) {
  const tag = el(id)
  if (tag.textContent !== text) tag.textContent = text
  tag.style.opacity = text ? '1' : '0'
}
function updateHUD() {
  const t = run.time
  let call = '',
    hint = '',
    grab = false,
    blue = false
  if (run.racing) {
    if (run.retry)
      call =
        run.blue.tuck > 0.15
          ? ['弯里有冰！再来！', '有本事上跳台！', '跟紧我，出弯再超！'][run.index]
          : taunts[run.index]
    else if (run.index === 0 && t < 4.9)
      hint = touch ? '横向拖动转向　按住「俯身」加速' : '← → 转向　按住空格俯身加速'
    else if (run.index === 1 && t < 2.4) call = '这回赢定你了！'
    else if (run.index === 2 && run.fraction > 0.58 && run.fraction < 0.82) call = '老东西，腰还行不行啊！'
    else if (
      passedAt &&
      t - passedAt >= (run.index === 0 ? 0.18 : 0) &&
      t - passedAt < 2.11 &&
      run.index !== 2
    ) {
      call = run.index === 0 ? '喂！等等我！' : '想得美！'
      blue = run.index === 1
    }
  }
  if (run.chase) {
    grab = run.chasePhase === 'grabbing' || run.chasePhase === 'grab_ready'
    if (t < 3.08) hint = touch ? '按住「俯身」追上去' : '按住空格追上去'
    if (run.chasePhase === 'grab_ready' || (grab && run.grabTime < 0.42))
      hint = touch ? '按住，抓住！' : '按住空格抓住'
  }
  message('callout', call)
  message('hint', hint)
  el('callout').classList.toggle('blue', blue)
  el('hint').classList.toggle('ring', grab)
  tuck.hidden = !touch || run.done || run.chasePhase === 'released' || run.chasePhase === 'mist'
  tuck.classList.toggle('held', keyHeld())
  tuck.classList.toggle('reach', run.chasePhase === 'grab_ready')
  tuck.classList.toggle('grab', grab)
  tuck.style.setProperty('--pressure', 3 + run.tension * 6 + 'px')
  const label = grab ? '抓住' : '俯身'
  if (tuck.querySelector('strong')!.textContent !== label) {
    tuck.querySelector('strong')!.textContent = label
    tuck.setAttribute('aria-label', '按住' + label)
  }
}
function event(e: Change) {
  music.action(e)
  if (e === 'pass') passedAt = run.time
  if (e === 'grabbing') music.grip()
  if (e === 'release' || e === 'torn') music.tearAway(e === 'torn')
  if (e.startsWith('cutin_')) music.insert(e)
  if (e === 'line') cut(() => scene(chapters[run.index]))
  if (e === 'memory') cut(() => scene('again'), 'start', 0.6)
  if (e === 'retry_taunt') music.brake()
}
function raceTick(dt: number) {
  if (run.retry) {
    run.brake(dt)
    world.draw(run, dt, false)
    retryTime += dt
    if (retryTime >= timing.retry - 0.1) cut(() => begin(run.index))
    return
  }
  const input = {
    target: drag?.target,
    steer: clamp(
      Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
      -1,
      1
    ),
    tuck: keyHeld()
  }
  let left = dt
  while (left > 1e-7 && !run.done) {
    const part = Math.min(1 / 90, left)
    run.tick(part, input, event)
    left -= part
  }
  const shot = run.cutin
  if (shot) {
    const entry = run.cutTime,
      exit = shot.duration - entry
    if (entry >= 0.09 && exit > 0.09) {
      useFrame(insertLayer, shot.art)
      if (!reduced) insertLayer.style.setProperty('--zoom', String(1.02 + (0.06 * entry) / shot.duration))
    } else useFrame(insertLayer, undefined)
    wipe(entry < 0.18 ? entry / 0.18 : exit < 0.18 ? 1 - exit / 0.18 : 0)
    if (activeInsert) return
  } else {
    useFrame(insertLayer, undefined)
    resetCurtain()
  }
  updateHUD()
  world.draw(run, dt, keys.has('KeyR'))
}
function dialog(open: boolean) {
  paused = open
  clearInput()
  el('veil').hidden = !open
  el('tools').inert = el('hud').inert = open
  music.pause(open)
  if (open) {
    el('info').textContent = run.last ? '白桦坡' : run.stage.name
    el('resume').focus({ preventScroll: true })
  }
}
function togglePause() {
  if (mode === 'race' && !transition) dialog(!paused)
}
function fullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else if (document.fullscreenEnabled) void app.requestFullscreen()
}
function frame(now: number) {
  const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, 0.12) : 0
  lastFrame = now
  if (!paused && !document.hidden) {
    if (transition) {
      if (
        transition.changed &&
        mode === 'story' &&
        (photo === 'finish_wait' || photo === 'again' || photo === 'funeral')
      )
        storyTick(dt)
      dissolve(dt)
    } else if (mode === 'race') raceTick(dt)
    else if (mode === 'story') storyTick(dt)
    music.tick(mode === 'race' && !transition ? run : undefined)
    snow(dt)
  }
  requestAnimationFrame(frame)
}
const particles = el('snow') as HTMLCanvasElement,
  ctx = particles.getContext('2d')!
const rnd = random(106)
const flakes = Array.from({ length: 245 }, () => ({
  x: rnd(),
  y: rnd(),
  phase: rnd() * Math.PI * 2,
  r: rnd() ** 2 * 3.5 + 0.47
}))
function resize() {
  particles.width = innerWidth
  particles.height = innerHeight
  if (world) {
    world.resize()
    if (mode === 'race') world.draw(run, 0, keys.has('KeyR'))
    if (mode === 'story' && photo === 'funeral') funeralFrame()
  }
}
let snowT = 0
function snow(dt: number) {
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  if (reduced) return
  const quiet = mode === 'story' && photo === 'funeral' && launchAge < 0
  const returning = mode === 'story' && photo === 'silence'
  const blizzard = returning || (mode === 'story' && photo === 'again') || (mode === 'race' && run.chase)
  const storm = returning ? smooth(photoTime, 0, timing.silence) : Number(blizzard)
  const count = quiet
    ? app.dataset.shot === 'hitch'
      ? 0
      : 24
    : blizzard
      ? 242
      : mode === 'race'
        ? run.cutin
          ? 194
          : run.last
            ? 31 + 139 * (1 - run.closeness)
            : 27
        : 122
  const speed = quiet ? 0.22 : activeInsert ? 1.46 : 0.54 + 1.25 * storm
  snowT += dt
  ctx.fillStyle = '#fff'
  for (let j = 0; j < count; j++) {
    const f = flakes[j]
    f.y += dt * speed * (0.029 + 0.021 * f.r)
    f.x -= dt * speed * (0.009 + 0.033 * storm) * f.r
    if (f.y > 1.01) {
      f.y = -0.01
      f.x = rnd()
    }
    if (f.x < -0.02) f.x = 1.02
    ctx.globalAlpha =
      (0.25 + 0.46 * Math.abs(Math.sin(f.phase + snowT * 0.697))) *
      (mode === 'race' ? 0.62 : 0.92) *
      (returning && j >= 122 ? storm : 1)
    ctx.beginPath()
    ctx.ellipse(
      f.x * innerWidth + Math.sin(f.phase + snowT) * 6,
      f.y * innerHeight,
      f.r * 0.74,
      f.r * (1 + 0.44 * storm),
      0.5,
      0,
      2 * Math.PI
    )
    ctx.fill()
  }
}
function boot() {
  app.toggleAttribute('data-touch', touch)
  el('start').onclick = () => void start()
  el('sound').onclick = sound
  el('pause').onclick = togglePause
  el('close').onclick = el('resume').onclick = () => dialog(false)
  el('restart').onclick = () => {
    dialog(false)
    cut(() => begin(run.index))
  }
  el('menu').onclick = () => {
    dialog(false)
    cut(title, 'dim', 0.61)
  }
  // Pointer down is the decisive gesture, never a later synthesized click.
  button.onpointerdown = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    accept()
  }
  button.onclick = (e) => {
    if (e.detail === 0) accept()
  }
  el('home-end').onclick = accept
  tuck.onpointerdown = (e) => {
    if (paused || mode !== 'race') return
    tuck.setPointerCapture(e.pointerId)
    pressing = true
  }
  tuck.onlostpointercapture = () => {
    pressing = false
  }
  play.onpointerdown = (e) => {
    if (mode !== 'race' || paused || drag || e.button !== 0) return
    play.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, start: e.clientX, origin: run.blue.x, target: run.blue.x }
  }
  play.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return
    drag.target = clamp(
      drag.origin + ((e.clientX - drag.start) * 24) / Math.min(innerWidth, 730),
      -8.75,
      8.75
    )
  }
  play.onlostpointercapture = () => {
    drag = undefined
  }
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const k = e.code
    if (k === 'Escape' || k === 'KeyP') {
      if (!e.repeat) togglePause()
      return
    }
    if (paused) return
    if (k === 'KeyM') {
      if (!e.repeat) sound()
      return
    }
    if (k === 'KeyF') {
      if (!e.repeat) fullscreen()
      return
    }
    if (k === 'Enter' && document.activeElement instanceof HTMLButtonElement) return
    if (k === 'Space' || k === 'Enter' || k.startsWith('Arrow')) e.preventDefault()
    if (e.repeat || keys.has(k)) return
    keys.add(k)
    if (k === 'Space' || k === 'Enter') {
      if (mode === 'title') void start()
      else if (mode === 'story') accept()
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => {
    if (mode === 'race' && !transition && !paused) dialog(true)
    else clearInput()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (mode === 'race' && !transition && !paused) dialog(true)
      else music.pause(true)
    } else if (!paused) music.pause(false)
  })
  play.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    if (mode === 'race') dialog(true)
    el('error').hidden = false
    el('error').textContent = '正在恢复画面…'
  })
  play.addEventListener('webglcontextrestored', () => {
    el('error').hidden = true
    requestAnimationFrame(resize)
  })
  window.addEventListener('resize', resize)
  resize()
  title()
  refreshAudio()
  // Some browsers keep the title music suspended until the first gesture.
  music.unlock()
  if (document.hidden) music.pause(true)
  window.addEventListener('click', () => music.unlock(), { once: true })
  window.addEventListener('keydown', () => music.unlock(), { once: true })
  requestAnimationFrame(frame)
}
boot()

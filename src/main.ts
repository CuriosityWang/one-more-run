import './style.css'
import type { Leg } from './snowfield'
import { activeInput, fieldControls, tuckHeld } from './fieldControls'
import { album, Film, printCard, download } from './album'
import { newMemories, Recorder, type GhostTape, encodeTape, isFieldStage } from './memories'
import { winterFace } from './ending'
import { gripFrames as g } from './grip'
import { Run, paceScale, type Change } from './race'
import { clamp, smooth, random } from './course'
import { RaceDialogue, flightCall, retryLine } from './dialogue'
import type { Vocal } from './voices'
import { slope } from './descent'
import { funeral, funeralShot, departure, departureShot } from './funeral'
import { Score } from './sound'
import { chapters, story, timing, shotAt, canAnswer, canRespond, type Page } from './story'
import { chapterFor, chapterOpacity, meets, type Chapter } from './timeline'
import { gallery, type Batch, type Frame } from './images'

const el = (id: string) => document.getElementById(id)!
const snowStart = document.documentElement.hasAttribute('data-snow-start')
const app = el('app'),
  play = el('slope') as HTMLCanvasElement
const settings = el('settings') as HTMLDetailsElement
const audioSwitch = el('sound') as HTMLInputElement
const screenSwitch = el('fullscreen') as HTMLInputElement
const remember = el('habits') as HTMLInputElement
const coopHud = el('coop-hud'),
  valleyBanner = el('valley-banner'),
  partner = el('partner') as HTMLDialogElement,
  coopFinish = el('coop-finish'),
  beaconBlue = el('beacon-blue'),
  beaconOrange = el('beacon-orange')
const still = el('still'),
  answer = el('answer'),
  insertLayer = el('cutin'),
  curtain = el('curtain'),
  chapter = el('chapter')
const button = el('continue'),
  tuck = el('tuck'),
  grip = el('grip'),
  flurry = el('flurry-action') as HTMLButtonElement,
  winterView = el('winter-view'),
  viewIcon = winterView.querySelector('use')!,
  words = el('words')
const touch = matchMedia('(pointer:coarse)').matches
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const music = new Score()
const slides = gallery(still, insertLayer, answer)
const { frames } = slides
let drawFace: ReturnType<typeof winterFace>
const startButton = el('start') as HTMLButtonElement
const keys = new Set<string>()
let world: Awaited<ReturnType<typeof slope>>
let mode: 'title' | 'race' | 'story' | 'album' = 'title',
  paused = false
let run: Run,
  photo: Page = 'promise',
  photoTime = 0
let lastFrame = 0,
  retryTime = 0
let dialogue: RaceDialogue
const spoken = new Set<Vocal>()
let memories = newMemories()
let recorder: Recorder
let film: Film
let playSnow = false
let field: ReturnType<Awaited<ReturnType<typeof slope>>['clearing']> | undefined
let fieldFrom: 'title' | 'album'
let landscapeSeed = 0
let nextSection = 0
let awakeUntil = 0
let shownControls = false
const book = album(playAsFriend, showAlbum, (exposure) => world.photograph(exposure))
let glimpse: Run
let launchAge = -1
let gripping = false
// Preserve quick taps and lip releases between animation frames.
let tuckDown = false,
  tuckUp = false
const fieldPads = fieldControls()
let letterPreview = 0
let pressing = false,
  buffering = false
let tuckFinger: number | undefined
let pendingField: symbol | undefined
type FieldModule = typeof import('./snowfield')
let outing: FieldModule
let fieldCode: Promise<FieldModule> | undefined
let drag: { id: number; lastX: number; target: number } | undefined
type Effect = 'fog' | 'dim' | Chapter['effect']
let cue: Chapter | undefined
let transition:
  { age: number; duration: number; effect: Effect; changed: boolean; swap: () => void } | undefined
let activeStill: Frame | undefined, activeInsert: Frame | undefined
const keyHeld = () => pressing || tuckHeld(keys)

void Promise.all([
  slope(play),
  document.fonts.load('380 32px Pines'),
  document.fonts.load('780 150px Pines', meets.map((meet) => meet.banner).join('')),
  document.fonts.load('32px Ink')
]).then(
  ([scene]) => {
    world = scene
    startButton.querySelector('span')!.textContent = snowStart ? '一起滑雪' : '开始故事'
    startButton.disabled = false
    app.classList.add('loaded')
    music.preload('piano', 'laugh_tease', 'timpani')
    const incoming = () => {
      if (mode !== 'title') return
      if (location.hash.startsWith('#ski=')) book.invitation(location.hash.slice(5))
      if (location.hash.startsWith('#starlight=')) book.invitation(location.hash.slice(11), true)
    }
    incoming()
    window.addEventListener('hashchange', incoming)
  },
  (err) => {
    el('error').hidden = false
    el('error').textContent = '雪场加载失败。请检查网络或离线文件，并使用支持 WebGL 2 的浏览器重新打开。'
    console.error(err)
  }
)

// A race normally gives the following cut several seconds of headroom.
// On a slow connection hold the last frame, never start a timed shot without its art.
function whenReady(batch: Batch, next: () => void) {
  const task = slides.prepare(batch)
  if (task === 'ready') return next()
  // Keep a held tuck across the wait for the chase. Keyup still runs while buffering.
  buffering = true
  el('buffering').hidden = false
  void task.then(
    () => {
      el('buffering').hidden = true
      buffering = false
      next()
    },
    () => {
      el('buffering').hidden = true
      const retry = el('retry')
      retry.hidden = false
      retry.focus({ preventScroll: true })
      retry.onclick = () => {
        retry.hidden = true
        slides.reset(batch)
        whenReady(batch, next)
      }
    }
  )
}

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
  settings.open = false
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
function cut(swap: () => void, effect: Effect = 'fog', duration = 0.2) {
  cue = undefined
  chapter.hidden = true
  transition = { age: 0, duration, effect, changed: false, swap }
}
function enter(destination: number | 'funeral', replay = false) {
  const next = chapterFor(destination, replay)
  cut(() => (destination === 'funeral' ? scene('funeral') : begin(destination)), next?.effect, next?.duration)
  if (!next) return
  cue = next
  chapter.className = cue.effect
  el('year').textContent = cue.title
  el('category').textContent = cue.category
}
function updateChapter() {
  if (!cue) return
  const t = transition ? transition.age - transition.duration : mode === 'race' ? run.time : photoTime
  chapter.hidden = t <= cue.start || t >= cue.end
  if (!chapter.hidden) chapter.style.opacity = String(chapterOpacity(cue, t))
  if (t >= cue.end) cue = undefined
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
    const crossYear = tr.effect === 'sunset' || tr.effect === 'dusk' || tr.effect === 'mourning'
    if (tr.effect === 'dusk') curtain.style.setProperty('--blue', String(smooth(u, 0.07, 0.47)))
    curtain.style.opacity = String(
      crossYear ? smooth(u, 0, 0.39) * (1 - smooth(u, 0.6, 1)) : 1 - smooth(Math.abs(0.5 - u), 0, 0.5)
    )
  }
  if (u >= 1) {
    transition = undefined
    resetCurtain()
  }
}

function refreshAudio() {
  audioSwitch.checked = music.enabled
  el('audio-icon').setAttribute('href', music.enabled ? '#volume' : '#muted')
}
function sound() {
  music.mute()
  refreshAudio()
}
function clearInput() {
  keys.clear()
  drag = undefined
  field?.resetControls()
  tuckFinger = undefined
  pressing = false
  tuckDown = tuckUp = false
  fieldPads.reset()
  gripping = playSnow = false
  tuck.classList.remove('held')
}
function respond() {
  if (mode !== 'story' || transition || !canRespond(photo, photoTime)) return
  begin(story.again.next, 0, glimpse)
  music.kickOff()
}
function title() {
  clearInput()
  showMode('title', 'cover')
  music.play('cover')
}
function start() {
  if (mode !== 'title' || transition || buffering || startButton.disabled) return
  memories = newMemories()
  memories.skipHabits = !remember.checked
  if (snowStart) choosePartner()
  else enter(0)
}

function showAlbum() {
  clearInput()
  useFrame(still, undefined)
  showMode('album', 'album')
  music.stopSpeech()
  music.play('cover')
  el('album').scrollTop = 0
  el('post-race').focus({ preventScroll: true })
}
function playAsFriend(tape: GhostTape) {
  if (transition) return
  if (isFieldStage(tape.stage)) {
    // A recorded partner already supplies all of their own movements.
    enterField(false, tape)
    return
  }
  clearInput()
  cut(
    () => {
      music.preload(
        'piano',
        'ski_landing',
        'ski_air',
        'snow_fan',
        'snow_edge',
        'cello',
        'bow',
        'bass',
        'laugh_warm'
      )
      begin(tape.stage, 0, new Run(tape.stage, 0, newMemories(), tape))
    },
    'dim',
    0.48
  )
}

function closeLoading() {
  pendingField = undefined
  buffering = false
  el('load-field').hidden = true
  clearInput()
}

function choosePartner() {
  if (transition || buffering) return
  partner.showModal()
  music.play('partners')
  el('solo-select').focus({ preventScroll: true })
}
function cancelField() {
  partner.close()
  closeLoading()
  music.play('cover')
}
function enterField(solo: boolean, tape?: GhostTape) {
  if (transition || paused || field || buffering) return
  clearInput()
  partner.close()
  const screen = el('load-field'),
    text = screen.querySelector('output')!,
    retry = el('retry-field')
  buffering = true
  screen.hidden = text.hidden = false
  retry.hidden = true
  el('cancel-field').onclick = cancelField
  const request = Symbol()
  fieldCode ??= import('./snowfield').catch((error) => {
    fieldCode = undefined
    throw error
  })
  pendingField = request
  const ready = fieldCode.then(async (scenes) => {
    await scenes.prepareSummit()
    return scenes
  })
  void Promise.all([ready, music.prepareField()]).then(
    ([scenes]) => {
      if (pendingField !== request) return
      closeLoading()
      if (tape && location.hash.startsWith('#starlight='))
        history.replaceState(null, '', location.href.split('#')[0])
      fieldFrom = mode === 'album' ? 'album' : 'title'
      outing = scenes
      landscapeSeed = Math.floor(Math.random() * 0x100000000)
      nextSection = 0
      if (tape) startField({ kind: 'starlight', solo, tape })
      else glide(solo)
    },
    (error) => {
      if (pendingField !== request) return
      console.error('雪原加载失败', error)
      text.hidden = true
      retry.hidden = false
      retry.onclick = () => {
        closeLoading()
        enterField(solo, tape)
      }
    }
  )
}

function glide(solo: boolean) {
  startField({ kind: 'zen', solo, seed: landscapeSeed, section: nextSection })
}
function startField(leg: Leg) {
  cut(
    () => {
      disposeField()
      clearInput()
      field = world.clearing(outing.snowfield, (e, r, pan, weight) => music.meadow(e, r, pan, weight), leg)
      const zen = field.kind === 'zen'
      if (field.kind === 'starlight') {
        field.photos.paper.setAttribute('aria-label', '一起滑雪四格明信片')
        el('four-prints').replaceChildren(field.photos.paper)
        const ghost = field.model.replay
        letterPreview = ghost ? 3 : 0
        if (ghost) app.dataset.fromTrail = ghost.tape.orange ? '35' : '36'
        el('camp-invite').textContent = ghost ? '两趟雪迹，留在同一张相片里。' : '小满：还早呢，再滑一会儿？'
        el('coop-again').textContent = ghost ? '重滑这趟' : '再滑一会儿'
      }
      app.toggleAttribute('data-winter', zen)
      const who = app.dataset.fromTrail === '36' ? '小满' : '阿川'
      el('pad-blue')
        .querySelector('.field-throw')!
        .setAttribute('aria-label', who + '扔雪球')
      el('pad-blue')
        .querySelector('.field-tuck')!
        .setAttribute('aria-label', who + '俯身')
      showMode('race', 'meadow')
      music.stopSpeech()
      music.enterField(leg.kind === 'starlight' ? 'downhill' : leg.section === 0 ? 'dawn' : 'zen')
      drawField()
    },
    'sunset',
    0.78
  )
}

function disposeField() {
  if (!field) return
  app.removeAttribute('data-winter')
  app.removeAttribute('data-quiet')
  app.removeAttribute('data-lift')
  app.removeAttribute('data-dawn')
  awakeUntil = letterPreview = 0
  ;(el('souvenir') as HTMLDetailsElement).open = false
  delete app.dataset.fromTrail
  // The finish panel also controls tool visibility outside its own parent.
  // Leaving directly from the print must restore the settings on the cover.
  coopHud.hidden = coopFinish.hidden = true
  el('four-prints').replaceChildren()
  field.dispose()
  field = undefined
  music.leaveField()
  clearInput()
}
function leaveField(home = false) {
  if (!field || paused || transition) return
  cut(
    () => {
      disposeField()
      if (home || fieldFrom === 'title') title()
      else showAlbum()
    },
    'sunset',
    0.6
  )
}

function depart() {
  if (field?.kind !== 'zen' || !field.model.atFoot || paused || transition) return
  field.model.depart()
  wakeView()
  music.play('zen')
}

function toggleView() {
  if (field?.kind !== 'zen' || field.model.riding || paused || transition || buffering) return
  if (field.model.atFoot) return depart()
  fieldPads.reset()
  field.model.toggleView()
  wakeView()
  winterView.blur()
}

function wakeView() {
  if (field?.kind !== 'zen') return
  awakeUntil = field.model.morningTime + 2.5
  app.removeAttribute('data-quiet')
}
function takePhoto() {
  if (!field || paused || transition) return
  field.draw(play.width / play.height, reduced)
  if (field.kind === 'zen') {
    const today = new Date()
    const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
      .map((v) => String(v).padStart(2, '0'))
      .join('.')
    printCard(play, date + ' · ' + field.nearby)
  } else printCard(play, '一起滑雪 · ' + field.nearby)
  if (!reduced) el('field-photo').animate([{ opacity: 0.3 }, { opacity: 1 }], 350)
}

function placeBeacon(
  node: HTMLElement,
  b: { visible: boolean; x: number; y: number; angle: number },
  right: boolean,
  full: boolean
) {
  node.hidden = !b.visible
  if (!b.visible) return
  node.style.left = (right ? 50 : 0) + b.x * (full ? 100 : 50) + '%'
  node.style.top = b.y * 100 + '%'
  node.style.transform = 'translate(-50%,-50%) rotate(' + b.angle + 'rad)'
}
function canChangePartner(active: NonNullable<typeof field>) {
  return active.kind === 'zen' ? !active.model.riding : !active.finished && !active.model.replay
}
function changePartner() {
  if (!field || !canChangePartner(field)) return
  clearInput()
  field.toggleSoloAssist()
  wakeView()
  if (paused) dialog(false)
  ;(document.activeElement as HTMLElement)?.blur()
}
function rerunField() {
  if (!field || transition) return
  clearInput()
  if (field.kind === 'zen') {
    nextSection = 0
    glide(field.model.soloAssist)
  } else {
    field.restart()
    letterPreview = 0
    coopFinish.hidden = true
    ;(el('souvenir') as HTMLDetailsElement).open = false
  }
}
function setupTrail(tape: GhostTape | undefined, reply: boolean) {
  const group = el('send-trail')
  group.hidden = !tape
  const status = el('trail-status')
  const manual = el('trail-copy') as HTMLInputElement
  const link = el('trail-link')
  const file = el('trail-file')
  status.textContent = ''
  manual.hidden = true
  if (!tape) return
  const code = encodeTape(tape)
  const name = tape.orange ? '35' : '36'
  file.textContent = reply ? '回寄我的雪迹' : '寄出这趟雪迹'
  file.onclick = () => {
    download('data:text/plain;charset=utf-8,' + code, '一起滑雪·' + name + '号.snow')
    status.textContent = '请朋友在封面设置里打开这份雪迹。'
  }
  link.hidden = !/^https?:$/.test(location.protocol)
  link.onclick = async () => {
    const url = location.href.split('#')[0] + '#starlight=' + code
    try {
      await navigator.clipboard.writeText(url)
      status.textContent = '已复制合拍链接，只含雪迹。'
    } catch {
      manual.hidden = false
      manual.value = url
      manual.select()
      status.textContent = '请手动复制选中的链接。'
    }
  }
}

function drawField() {
  const active = field!
  active.draw(play.width / play.height, reduced)
  const solo = onePlayer(active)
  const t = active.run.time
  const winter = active.kind === 'zen'
  const done = !winter && active.photos.ready
  coopHud.hidden = false
  coopHud.classList.toggle('merged', (!winter && active.finished) || solo)
  coopHud.classList.toggle(
    'shared-view',
    winter ? active.model.atFoot || active.model.riding : active.model.mergedView
  )
  coopHud.classList.toggle('finishing', !winter && active.finished)
  const replay = !winter && active.model.replay
  message('hint', '')
  message('callout', '')
  grip.hidden = flurry.hidden = tuck.hidden = true
  const identity = replay && (letterPreview || t < 2.3)
  const banner = winter
    ? active.model.banner
    : identity
      ? replay.tape.orange
        ? '你穿蓝衣 36 号，接住回信'
        : '你穿橙衣 35 号，跟上朋友'
      : active.banner
  valleyBanner.classList.toggle('lesson', !winter && !identity)
  if (valleyBanner.textContent !== banner) valleyBanner.textContent = banner
  valleyBanner.style.opacity = banner ? '1' : '0'
  if (done && coopFinish.hidden) {
    setupTrail(active.model.postcardTape, !!replay)
    coopFinish.hidden = false
    el('coop-again').focus({ preventScroll: true })
  }
  const intro = !shownControls && !replay && t < 3.6
  if (t >= 3.6 && !replay) shownControls = true
  const blue = touch ? '左边横拖转向' : 'A / D 转向　空格俯身　Q 雪球'
  const orange = touch ? '右边横拖转向' : '← → 转向　↑ 俯身　/ 雪球'
  if (winter) {
    const { viewing, stopped, riding, atFoot, morningTime } = active.model
    app.toggleAttribute('data-dawn', atFoot)
    if (winterView.getAttribute('aria-pressed') !== String(viewing)) {
      const label = viewing ? '继续滑' : '观景'
      viewIcon.setAttribute('href', viewing ? '#play' : '#vista')
      winterView.setAttribute('aria-pressed', String(viewing))
      winterView.setAttribute('aria-label', label)
      winterView.title = label + '（V）'
    }
    if (!stopped) awakeUntil = morningTime + 2.5
    app.toggleAttribute('data-quiet', active.model.quietView && morningTime >= awakeUntil)
    message(
      'hint-blue',
      viewing && !stopped
        ? '到平缓处，一起停下'
        : intro && !atFoot && !viewing && !riding
          ? solo
            ? touch
              ? '横拖转向'
              : 'A / D 转向　Q 雪球　V 观景'
            : blue
          : ''
    )
    message('hint-orange', intro && !atFoot && !solo && !viewing && !riding ? orange : '')
    beaconBlue.hidden = beaconOrange.hidden = true
    return
  }
  const trouble = (f: typeof active.model.player, mate: typeof f) => {
    if (f.state === 'snowball') return '左右摇，撞开雪球'
    if (f.state === 'snowman') return '俯身冲出来！'
    if (mate.state === 'snowball') return '侧撞救他，背后推他！'
    return ''
  }
  message(
    'hint-blue',
    trouble(active.model.player, active.model.companion) ||
      (intro ? (touch && solo ? '横拖转向　松开俯身跳' : blue) : '')
  )
  message('hint-orange', trouble(active.model.xiao, active.model.chuan) || (intro ? orange : ''))
  placeBeacon(beaconBlue, active.beacons.blue, false, solo)
  placeBeacon(beaconOrange, active.beacons.orange, true, false)
}
function begin(index: number, retries = 0, prepared?: Run) {
  if (index < 3 && !retries) {
    recorder = new Recorder()
    film = new Film(play.width < play.height)
  }
  run = prepared ?? new Run(index, retries, memories)
  if (retries) recorder.rewind(run.finalBend)
  tuckDown = tuckUp = false
  retryTime = 0
  if (index === 0 && !retries && !run.mirror) memories.childhood = undefined
  dialogue = new RaceDialogue(run.remember ? memories.childhood : undefined)
  spoken.clear()
  showMode('race', run.mirror ? 'challenge' : run.chase ? 'chase' : run.last ? 'memories' : 'sport')
  if (!run.mirror) slides.prepare(chapters[index])
  if (index === 0) {
    music.preload('ski_air', 'ski_landing', 'snow_edge', 'snow_fan', 'snow_glove')
    music.preload('en_youth', 'cello', 'bow', 'horn', 'laugh_warm')
  }
  if (index === 1) music.preload('en_older', 'bass', 'bow', 'breath')
  if (index === 2) music.preload('en_final', 'trem', 'crowd_gasp', 'hitch_jolt', 'hitch_pin')
  if (run.chase) music.preload('horn')
  // Only the whiteout preview is already drawn on this same track.
  if (run !== glimpse) world.begin(run)
  if (!retries) {
    music.play(run.chase ? 'chase' : run.last ? 'return' : 'slope', index)
    if (index === 0) music.nudge()
  }
  updateHUD()
  world.draw(run, 0, false)
}
function dialogueFrame(page: 'promise' | 'youth' | 'elder' | 'again' | 'finish_wait') {
  const shot = shotAt(page, photoTime)
  if (activeStill === shot.art) return
  app.dataset.shot = shot.art
  useFrame(still, shot.art)
  words.textContent = 'text' in shot ? shot.text : ''
  if ('voice' in shot) music.speak(shot.voice)
  if (shot.art === 'finish_wait') music.smile()
}

function glimpseFrame() {
  app.dataset.shot = 'glimpse'
  world.reunion(glimpse, photoTime)
  curtain.className = 'white-cut'
  curtain.style.opacity = String(1 - smooth(photoTime, 0, 0.36))
}

function scene(page: Page) {
  showMode('story', page)
  flurry.hidden = true
  photo = page
  photoTime = 0
  launchAge = -1
  if (page === 'again') {
    message('hint', '')
    message('callout', '')
    grip.hidden = tuck.hidden = true
  }
  still.style.setProperty('--zoom', '1')
  still.style.setProperty('--jitter', '0px')
  el('print-year').textContent =
    run.racing && page === chapters[run.index] ? String(meets[run.index].year) : ''
  const beat = story[page]
  words.style.removeProperty('opacity')
  words.replaceChildren()
  button.textContent = beat.button
  button.hidden = true
  el('home-end').hidden = true
  if (page === 'silence') {
    music.hardCut()
    useFrame(still, 'silence')
    drawFace ??= winterFace(still, frames)
    drawFace(0)
    el('story').style.setProperty('--winter', '0')
    for (const letter of beat.line) {
      const part = document.createElement('span')
      part.style.opacity = '0'
      part.textContent = letter
      words.append(part)
    }
  } else if (page === 'finish') {
    words.textContent = beat.line
    answer.hidden = false
    answer.style.opacity = words.style.opacity = '0'
    music.burst()
    music.speak('ac11_finish')
  } else if (page === 'funeral') {
    slides.prepare('chase')
    music.preload('soft', 'creak_grip', 'snap_rope', 'brass_grab', 'wood_flex')
    music.play('snow')
    funeralFrame()
  } else if (page === 'stunned') {
    useFrame(still, undefined)
    glimpse = new Run(4, 0, memories)
    world.begin(glimpse)
    glimpseFrame()
  } else {
    music.play(page === 'again' ? 'vision' : page === 'finish_wait' ? 'victory' : 'win', run.index)
    dialogueFrame(page)
  }
}
function accept() {
  if (mode !== 'story' || transition || paused || buffering) return
  if (photo === 'silence') {
    if (!el('home-end').hidden) cut(() => book.page(), 'dim', 1.05)
    return
  }
  if (launchAge >= 0 || !canAnswer(photo, photoTime)) return
  if (photo === 'funeral') {
    button.hidden = true
    whenReady('chase', () => {
      launchAge = 0
      funeralFrame()
      music.skiDrop()
    })
    return
  }
  const next = story[photo].next
  if (typeof next === 'number' || next === 'funeral') {
    button.hidden = true
    music.speak(next === 'funeral' ? 'ac61_year' : next === 1 ? 'ac11_on' : 'ac24_anytime')
    enter(next)
  } else if (next) scene(next)
}
function funeralFrame() {
  const t = photoTime
  const shot = launchAge >= 0 ? departureShot(launchAge) : funeralShot(t)
  app.dataset.shot = shot
  // One plate holds the chairs and the crowd. Only Chuan's side changes.
  const seated = shot === 'mourners' || shot === 'empty_seat' || shot === 'breath'
  frames.mourners.hidden = shot !== 'mourners'
  frames.breath.hidden = shot !== 'breath'
  if (shot === 'tow' || shot === 'split' || shot === 'hitch') {
    useFrame(still, shot === 'hitch' ? undefined : 'witnesses')
    world.memorial(t)
    return
  }
  useFrame(still, seated ? 'empty_seat' : shot)
  if (reduced) return
  let zoom = 1,
    pan = 0
  switch (shot) {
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
    if (photoTime + 1e-8 >= timing.hand) scene('silence')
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
    // Let the tear settle before the final line.
    if (old < timing.sob && photoTime >= timing.sob) music.breath()
    if (old < timing.caption && photoTime >= timing.caption) music.speak('ac74_silence')
    drawFace(photoTime)
    for (let j = 0; j < words.children.length; j++) {
      const letter = words.children[j] as HTMLElement
      letter.style.opacity = String(
        smooth(photoTime - timing.letter * j, timing.caption, timing.caption + 0.32)
      )
    }
    if (old < timing.home && photoTime >= timing.home) {
      book.save()
      el('home-end').hidden = false
    }
    return
  }
  if (photo === 'funeral') {
    memorialTick(old, dt)
    return
  } else if (photo === 'stunned') {
    if (photoTime + 1e-8 < timing.glimpse) glimpseFrame()
    else if (old < timing.glimpse - 1e-8) {
      resetCurtain()
      app.dataset.shot = 'stunned'
      useFrame(still, 'stunned')
      music.play('stunned')
    }
    if (photoTime + 1e-8 >= story.stunned.offerAt) scene(story.stunned.next)
    return
  } else if (photo === 'again') {
    // Hold Xiaoman's invitation until the player answers with a new tuck.
    if (canRespond(photo, photoTime)) {
      message(
        'hint',
        touch ? '按住「俯身」应战' : keys.has('Space') ? '松开空格，再按住俯身应战' : '按住 空格 俯身应战'
      )
      tuck.hidden = !touch
    }
    return
  }
  dialogueFrame(photo)
  if (!reduced && photo !== 'finish_wait')
    still.style.setProperty('--zoom', String(1 + 0.021 * smooth(photoTime, 0, story[photo].offerAt)))
  if (canAnswer(photo, photoTime)) button.hidden = false
}
function message(id: string, text: string) {
  const tag = el(id)
  if (tag.textContent !== text) tag.textContent = text
  tag.style.opacity = text ? '1' : '0'
}
function updateHUD() {
  const t = run.time
  const lamps = run.last && run.remember && memories.waited && run.blue.s > 99 && run.blue.s < 147
  const line = run.mirror
    ? undefined
    : lamps
      ? { text: '“我看路灯呢。”', blue: true, voice: 'ac61_lamps' as const }
      : run.retry
        ? retryLine(run)
        : dialogue.current(run)
  const call = line?.text ?? ''
  // Let the spoken button reply finish during the year change. A call can
  // briefly disappear behind a jump or a cut-in without being a new utterance.
  const reaction = line || run.mirror ? undefined : flightCall(run)
  const voice = line?.voice ?? reaction?.voice
  if (voice && !transition && !spoken.has(voice)) {
    spoken.add(voice)
    music.speak(voice, lamps ? -0.42 : reaction?.pan)
  }
  let hint = '',
    grab = false
  if (run.mirror) {
    if (t < 3.5) hint = touch ? '你是橙衣 35 号　横拖转向，按住俯身' : '你是橙衣 35 号　← → 转向，空格俯身'
    else if (run.slingshot > 0.1) hint = '借风超车！'
    else if (t < 6.5) hint = '跟住蓝色雪痕，俯身借风'
    const move = run.recording?.move
    if (move) {
      const age = run.elapsed - move.time
      if (age >= -1.36 && age < 0) {
        const dir = move.side > 0 ? '向右' : '向左'
        hint =
          move.kind === 'spray'
            ? '他要' + dir + '扬雪了'
            : move.kind === 'carve'
              ? '一起' + dir + '压弯'
              : move.kind === 'jump'
                ? '跟他一起飞！'
                : '他在等你'
      } else if (age >= 0 && age < 1.48) {
        hint =
          run.answer === 'dodge'
            ? '躲过了！'
            : run.answer === 'hit'
              ? '又被你扬了一身！'
              : run.answer === 'together'
                ? '好默契！'
                : ''
      }
    }
  } else if (run.racing && !run.retry) {
    if (run.retries && t < 2.7) {
      if (run.assisted) hint = touch ? '转向辅助已开启　按住「俯身」' : '转向辅助已开启　按住空格加速'
      else if (run.index === 0) hint = '跟着蓝冰，出弯加速'
      else if (run.index === 1) hint = '左边蓝冰，落地往右'
      else hint = '穿过中间的浅水加速'
    } else if (!call && !run.retries && run.index === 0 && t < 4.9) {
      if (t < 2.9)
        hint = touch ? '蓝衣 36 号　横拖转向　按住「俯身」加速' : '蓝衣 36 号　← → 转向　按住空格加速'
      else hint = '沿蓝冰压弯　雪痕变金后回正加速'
    }
  }
  if (run.chase) {
    grab = run.chasePhase === 'grabbing' || run.chasePhase === 'grab_ready'
    if (t < 3.08) hint = touch ? '按住「俯身」追上去' : '按住空格追上去'
  }
  if (!run.mirror && !run.chase && !run.retry) {
    const move = run.rememberedMove
    const echoed = run.last && run.blue.s >= 659 && run.blue.s < 705 && Math.abs(run.gap) < 8
    if (!call && !run.prank.manual && move && (t - run.learnedAt < 1.42 || echoed)) {
      const name = { carve: '压弯', jump: '弹射', draft: '跟滑' }[move]
      hint = run.last ? '小满用上了你的' + name + '！' : '小满记住了你的' + name
    }
    if (run.canWait) hint = '松开俯身，等等他'
    if (!call && !hint) hint = (run.prank.manual ? '' : run.relay.hint) || run.prank.hint(run)
  }
  if (run.chase && run.chasePhase === 'grabbing' && run.grabTime > 0.38 && run.grabTime < 2.2)
    hint = touch ? '横拖雪板，试着刹住' : '按住方向键，试着刹住'
  flurry.disabled = false
  flurry.hidden = !run.prank.available(run)
  message('callout', call)
  message('hint', (call && !run.canWait) || run.cutin ? '' : hint)
  el('callout').classList.toggle('blue', line?.blue ?? false)
  el('callout').classList.toggle('above', run.canWait || (run.index === 0 && run.time - run.canopyAt < 2.1))
  tuck.hidden = !touch || run.done || (run.chase && run.chasePhase !== 'approach')
  tuck.classList.toggle('held', keyHeld())
  grip.hidden = !grab
  if (grab) {
    const caught = run.chasePhase === 'grabbing'
    grip.classList.toggle('latched', caught)
    grip.classList.toggle('held', gripping || keys.has('KeyE'))
    grip.style.setProperty('--pressure', 3 + run.tension * 5 + 'px')
    const verb = grip.querySelector('strong')!
    const label = caught ? (touch ? '抓紧' : '放手') : '抓住'
    if (verb.textContent !== label) {
      verb.textContent = label
      grip.querySelector('.grip-verb')!.textContent = caught ? (touch ? '继续按住' : '松开') : '按住'
    }
    grip.setAttribute(
      'aria-label',
      caught ? (touch ? '继续按住抓紧' : '松开 E 放手') : touch ? '按住抓住铜把手' : '按住 E 抓住铜把手'
    )
  }
}
function event(e: Change) {
  if (e === 'spray' && run.index === 0 && !run.prank.manual && run.remember)
    memories.childhood = run.prank.result
  music.action(e, run)
  if (e === 'grabbing') music.reach()
  if (e.startsWith('cutin_')) music.insert(e)
  if (e === 'line') {
    if (run.racing) {
      book.record(recorder.finish(run), run, run.mirror ? '' : film.jpeg())
      if (run.mirror) {
        cut(() => book.finish(run), 'dim', 0.44)
        return
      }
    }
    const page = chapters[run.index]
    whenReady(page, () => cut(() => scene(page)))
  }
  if (e === 'white') music.play('white')
  if (e === 'memory') whenReady('stunned', () => scene('stunned'))
  if (e === 'retry_taunt') music.brake()
}
function raceTick(dt: number) {
  if (field) {
    if (field.kind === 'starlight' && field.photos.ready) return
    const input = fieldPads.read(onePlayer(field))
    if (
      field.kind === 'zen' &&
      field.model.atFoot &&
      (activeInput(input.blue) || activeInput(input.orange))
    ) {
      depart()
      // A short press to set off must not also launch a snowball.
      return
    }
    if (letterPreview && !activeInput(input.blue) && !activeInput(input.orange)) {
      letterPreview = Math.max(0, letterPreview - dt)
    } else {
      letterPreview = 0
      field.tick(dt, input)
    }
    drawField()
    if (field.kind === 'zen') {
      const { model } = field
      if (model.boarding) {
        nextSection = field.nextSection
        cut(
          () => {
            clearInput()
            model.liftTime = 0
            app.setAttribute('data-lift', '')
            music.play('lift')
            drawField()
          },
          'sunset',
          0.72
        )
      } else if (model.disembark) startField({ kind: 'starlight', solo: model.soloAssist })
    }
    return
  }
  if (run.retry) {
    run.brake(dt)
    world.draw(run, dt, false)
    retryTime += dt
    if (retryTime >= timing.retry - 0.1) cut(() => begin(run.index, run.retries + 1))
    return
  }
  const input = {
    target: drag?.target,
    steer: clamp(
      Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
      -1,
      1
    ),
    tuck: keyHeld(),
    pressed: tuckDown,
    released: tuckUp,
    grab: gripping || keys.has('KeyE'),
    prank: playSnow
  }
  playSnow = false
  let left =
    dt *
    (1 - 0.48 * run.lampPause) *
    (run.racing && run.playing ? paceScale : 1) *
    (reduced ? 1 : 1 - 0.4 * run.flightHold)
  while (left > 1e-7 && !run.done) {
    const part = Math.min(1 / 90, left)
    run.tick(part, input, event)
    if (run.racing && !run.done) recorder.record(run)
    input.prank = input.pressed = input.released = tuckDown = tuckUp = false
    left -= part
  }
  if (run.chase) {
    if (run.done) return
    const shot = run.shot
    if (app.dataset.shot !== shot) app.dataset.shot = shot
    updateHUD()
    const closeup = shot === 'strain' || shot === 'eyes' || shot === 'slip_hand'
    useFrame(insertLayer, closeup ? shot : undefined)
    if (closeup) {
      const u =
        shot === 'strain'
          ? smooth(run.gripFrame, g.pull, g.pine)
          : shot === 'eyes'
            ? smooth(run.gripFrame, g.eyes, g.return)
            : smooth(run.gripFrame, g.empty, g.fork)
      insertLayer.style.setProperty(
        '--zoom',
        String(
          reduced
            ? 1
            : shot === 'eyes'
              ? 1.62 + 0.12 * u
              : shot === 'slip_hand'
                ? 1.06 - 0.06 * u
                : 1 + 0.055 * u
        )
      )
      return
    }
    if (shot === 'white') {
      curtain.className = 'white-cut'
      curtain.style.opacity = String(run.whiteout)
    }
    if (run.whiteout < 1) world.draw(run, dt, false)
    return
  }
  const shot = run.cutin
  if (shot && run.closeup) {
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
  if (run.racing && !run.retries && !run.mirror) film.expose(play, run)
}
function dialog(open: boolean) {
  settings.open = false
  paused = open
  clearInput()
  el('veil').hidden = !open
  el('tools').inert = el('hud').inert = open
  music.pause(open)
  const adjust = el('adjust') as HTMLDetailsElement
  if (open) adjust.insertBefore(el('options'), el('outings'))
  else settings.append(el('options'))
  if (open) {
    adjust.open = false
    el('sheet').scrollTop = 0
    el('info').textContent = field ? field.nearby : run.mirror ? run.stage.name + ' · 35 号' : run.stage.name
    const switchable = !!field && canChangePartner(field)
    el('toggle-solo').hidden = el('partner-help').hidden = !switchable
    el('pair-help').hidden = !field
    el('story-help').hidden = !!field
    if (field) {
      el('toggle-solo').textContent = field.model.soloAssist ? '换成和朋友滑' : '换成和小满滑'
      el('walk-help').hidden = field.kind !== 'zen'
      el('descent-help').hidden = field.kind !== 'starlight'
      el('controls-alone').hidden = !onePlayer(field)
      el('controls-blue').hidden = el('controls-orange').hidden = onePlayer(field)
    }
    el('resume').focus({ preventScroll: true })
  }
}
function togglePause() {
  if (mode === 'race' && !transition && !buffering && coopFinish.hidden) dialog(!paused)
}
function refreshFullscreen(error = '') {
  // Browser controls and Esc can change this independently of the switch.
  const active = document.fullscreenElement === app
  screenSwitch.checked = active
  screenSwitch.disabled = !active && !document.fullscreenEnabled
  const note = el('screen-note')
  note.textContent = screenSwitch.disabled ? '当前浏览器不支持全屏' : error
  note.hidden = !note.textContent
}
async function fullscreen() {
  if (screenSwitch.disabled) return
  screenSwitch.disabled = true
  try {
    if (document.fullscreenElement === app) await document.exitFullscreen()
    else await app.requestFullscreen()
    refreshFullscreen()
  } catch {
    refreshFullscreen('浏览器未允许切换全屏')
  }
}
function frame(now: number) {
  const dt = lastFrame ? clamp((now - lastFrame) / 1000, 0, 0.12) : 0
  lastFrame = now
  if (!paused && !buffering && !document.hidden) {
    if (transition) {
      if (transition.changed && mode === 'story' && (photo === 'finish_wait' || photo === 'youth'))
        storyTick(dt)
      dissolve(dt)
    } else if (mode === 'race') raceTick(dt)
    else if (mode === 'story') storyTick(dt)
    updateChapter()
    music.tick(
      mode === 'race' && !transition ? (field?.run ?? run) : undefined,
      mode === 'story' && photo === 'silence' ? photoTime : 0,
      field?.kind === 'starlight' ? field.model.player.pose : undefined
    )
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
    if (field) drawField()
    else if (mode === 'race') world.draw(run, 0, keys.has('KeyR'))
    if (mode === 'story' && photo === 'funeral') funeralFrame()
    if (app.dataset.shot === 'glimpse') glimpseFrame()
  }
}
let snowT = 0
function snow(dt: number) {
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  if (
    reduced ||
    field ||
    mode === 'album' ||
    app.dataset.shot === 'glimpse' ||
    (mode === 'race' && run.shot === 'white') ||
    (mode === 'story' && photo === 'again')
  )
    return
  const quiet = mode === 'story' && photo === 'funeral' && launchAge < 0
  const returning = mode === 'story' && photo === 'silence'
  const blizzard = returning || (mode === 'race' && run.chase)
  const storm = returning ? smooth(photoTime, 0, timing.silence) : Number(blizzard)
  const closeup = mode === 'race' && run.chase && run.shot !== 'approach' && run.shot !== 'fork'
  const count = closeup
    ? 32
    : quiet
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
function onePlayer(f: NonNullable<typeof field>) {
  return f.kind === 'zen' ? f.model.soloAssist : f.model.fullView
}
function boot() {
  app.toggleAttribute('data-touch', touch)
  startButton.onclick = start
  el('field-photo').onclick = takePhoto
  winterView.onclick = toggleView
  el('set-off').onclick = depart
  el('post-back').onclick = () => cut(title, 'dim', 0.42)
  el('post-plain').onclick = choosePartner
  flurry.onpointerdown = (e) => {
    if (e.button === 0 && !transition && !paused && !buffering && !flurry.disabled) {
      e.preventDefault()
      playSnow = true
    }
  }
  flurry.onclick = (e) => {
    if (!e.detail && !transition && !paused && !buffering) playSnow = true
  }
  audioSwitch.onchange = sound
  el('coop-again').onclick = () => {
    if (field?.kind !== 'starlight' || transition) return
    if (field.model.replay) rerunField()
    else glide(field.model.soloAssist)
  }
  el('coop-snap').onclick = () => {
    if (field?.kind === 'starlight') field.save()
  }
  el('coop-home').onclick = () => leaveField(true)
  el('starlight').onclick = choosePartner
  partner.oncancel = cancelField
  el('partner-back').onclick = cancelField
  el('split-select').onclick = () => enterField(false)
  el('solo-select').onclick = () => enterField(true)
  el('toggle-solo').onclick = changePartner
  remember.onchange = () => {
    memories.skipHabits = !remember.checked
  }
  screenSwitch.onchange = fullscreen
  document.addEventListener('fullscreenchange', () => refreshFullscreen())
  // A mouse click on the summary should leave Space available for skiing.
  settings.querySelector('summary')!.onmousedown = (e) => e.preventDefault()
  function dismissSettings(e: Event) {
    if (settings.open && !settings.contains(e.target as Node)) settings.open = false
  }
  document.addEventListener('pointerdown', dismissSettings)
  document.addEventListener('focusin', dismissSettings)
  el('pause').onclick = togglePause
  el('close').onclick = el('resume').onclick = () => dialog(false)
  el('restart').onclick = () => {
    music.stopSpeech()
    dialog(false)
    if (field) rerunField()
    else if (run.recording) playAsFriend(run.recording)
    else enter(run.index, true)
  }
  el('menu').onclick = () => {
    music.stopSpeech()
    dialog(false)
    cut(
      () => {
        disposeField()
        title()
      },
      'dim',
      0.61
    )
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
  grip.onpointerdown = (e) => {
    if (paused || mode !== 'race' || e.button !== 0) return
    grip.setPointerCapture(e.pointerId)
    gripping = true
    e.preventDefault()
  }
  grip.onlostpointercapture = () => {
    gripping = false
  }
  tuck.onpointerdown = (e) => {
    if (
      paused ||
      buffering ||
      transition ||
      pressing ||
      e.button !== 0 ||
      (mode !== 'race' && !(mode === 'story' && canRespond(photo, photoTime)))
    )
      return
    tuck.setPointerCapture(e.pointerId)
    tuckFinger = e.pointerId
    if (!keyHeld()) tuckDown = true
    pressing = true
    respond()
  }
  tuck.onpointerup = (e) => {
    if (e.pointerId !== tuckFinger) return
    if (pressing && !tuckHeld(keys)) tuckUp = true
    tuckFinger = undefined
    pressing = false
  }
  tuck.onpointercancel = tuck.onlostpointercapture = (e) => {
    if (e.pointerId !== tuckFinger) return
    tuckFinger = undefined
    pressing = tuckUp = tuckDown = false
    field?.resetControls()
  }
  play.onpointerdown = (e) => {
    if (mode !== 'race' || paused || transition || buffering || drag || e.button !== 0) return
    if (field) {
      if (field.kind === 'zen' && field.model.stopped) {
        wakeView()
        return
      }
      fieldPads.down(e, onePlayer(field))
      return
    }
    play.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, lastX: e.clientX, target: run.blue.x }
  }
  play.onpointermove = (e) => {
    if (field?.kind === 'zen' && field.model.atFoot && e.pointerType === 'mouse') wakeView()
    if (field) return fieldPads.move(e)
    if (drag?.id !== e.pointerId) return
    // Discard excess drag at the snowbank so reversing a finger immediately
    // moves the target back onto the piste, including the narrow night run.
    const dx = e.clientX - drag.lastX
    const delta = (dx * 24) / Math.min(innerWidth, 730)
    const limit = run.steeringLimit
    drag.target = clamp(clamp(drag.target, -limit, limit) + delta, -limit, limit)
    drag.lastX = e.clientX
  }
  play.onlostpointercapture = (e) => {
    if (field) fieldPads.up(e)
    if (drag?.id === e.pointerId) drag = undefined
  }
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const k = e.code
    if (partner.open) return
    if (pendingField) {
      if (k === 'Escape' || (k === 'KeyG' && !e.repeat)) cancelField()
      return
    }
    if (!coopFinish.hidden && !paused) {
      if (k === 'KeyG') leaveField()
      return
    }
    if (mode === 'album' && k !== 'KeyM' && k !== 'KeyF') {
      if (k === 'Escape' && !transition) title()
      return
    }
    if (k === 'Escape' || k === 'KeyP') {
      if (e.repeat) return
      if (k === 'Escape' && (document.fullscreenElement === app || settings.open)) {
        settings.open = false
        if (document.fullscreenElement === app) void fullscreen()
      } else togglePause()
      return
    }
    if (k === 'KeyF') {
      if (!e.repeat) void fullscreen()
      return
    }
    if (paused || buffering || (transition && (field || (mode === 'race' && run?.last)))) return
    if (mode === 'race' && !e.repeat && !transition) {
      if (!field && k === 'KeyQ') playSnow = true
      if (k === 'KeyC') takePhoto()
      if (k === 'KeyV') toggleView()
      if (k === 'KeyG' && field) leaveField()
    }
    if (k === 'KeyM') {
      if (!e.repeat) sound()
      return
    }
    if ((k === 'Enter' || k === 'Space') && settings.contains(document.activeElement)) return
    if (
      k === 'Enter' &&
      document.activeElement instanceof HTMLButtonElement &&
      document.activeElement.offsetParent
    )
      return
    if (k === 'Space' || k === 'Enter' || k === 'Slash' || (field && k === 'Tab') || k.startsWith('Arrow'))
      e.preventDefault()
    if (e.repeat || keys.has(k)) return
    if (field && mode === 'race') {
      if (field.kind === 'zen' && field.model.atFoot && (k === 'Enter' || k === 'Space')) {
        depart()
        return
      }
      if (k === 'Tab') {
        changePartner()
        return
      }
      if (k === 'KeyR') {
        rerunField()
        return
      }
      if (
        field.kind === 'zen' &&
        field.model.atFoot &&
        ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(k)
      )
        depart()
      fieldPads.key(k, true, onePlayer(field), field.run.time)
      return
    }
    const held = keyHeld()
    keys.add(k)
    if (!held && keyHeld()) tuckDown = true
    if (k === 'Space' || k === 'Enter') {
      if (mode === 'title') start()
      else if (mode === 'story' && photo === 'again') {
        if (k === 'Space') respond()
      } else if (mode === 'story') accept()
    }
  })
  window.addEventListener('keyup', (e) => {
    const k = e.code
    if (field) fieldPads.key(k, false, onePlayer(field), field.run.time)
    const held = keyHeld()
    keys.delete(k)
    if (held && !keyHeld()) tuckUp = true
  })
  window.addEventListener('blur', () => {
    if (mode === 'race' && !transition && !paused && !buffering && coopFinish.hidden) dialog(true)
    else clearInput()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (mode === 'race' && !transition && !paused && !buffering && coopFinish.hidden) dialog(true)
      else music.pause(true)
    } else if (!paused) music.pause(false)
  })
  play.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    // Only release the field's GPU bindings. Its clock, trace and photos
    // stay in memory and are redrawn by resize() when the context returns.
    field?.dispose()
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
  refreshFullscreen()
  // Some browsers keep the title music suspended until the first gesture.
  music.unlock()
  if (document.hidden) music.pause(true)
  window.addEventListener('click', () => music.unlock(), { once: true })
  window.addEventListener('keydown', () => music.unlock(), { once: true })
  requestAnimationFrame(frame)
}
boot()

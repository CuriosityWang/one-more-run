import {
  decodeTape,
  encodeTape,
  maxTapeLength,
  isFieldStage,
  moves,
  sharedMoment,
  type GhostTape,
  type TrailMove
} from './memories'
import type { Exposure } from './postcard'
import { runs, type Run } from './race'
import { meets } from './timeline'

const stamps = [
  ['canopy11', 0, '“那年树梢上的风，比雪道还快。”', 'M12 4 5 13h3l-4 5h16l-4-5h3z M12 18v3'],
  ['airTrick11', 0, '“这招空中转体，你学了一辈子。”', 'M18 6a8 8 0 1 0 2 9 M18 2v5h-5 M6 13l12-3'],
  ['sameFork24', 1, '“分岔口，咱俩还是选了同一边。”', 'M5 4c0 9 7 5 7 12v5 M19 4c0 9-7 5-7 12'],
  [
    'trainMist24',
    1,
    '“趁火车鸣笛，一起钻进了金雾里。”',
    'M4 16h16v-5H9V6H4z M15 11V7h3v4 M7 16a2 2 0 1 0 .1 0 M16 16a2 2 0 1 0 .1 0 M16 4Q14 1 11 3'
  ],
  [
    'waterSync61',
    2,
    '“六十一岁了，照样踩水溅一身。”',
    'M4 13q4-4 8 0t8 0M4 18q4-4 8 0t8 0M12 8V3 M7 7 5 5 M17 7l2-2'
  ]
] as const
type Print = { code: string; photo: string; note: string; marks?: string[] }
const lengths = runs.map((r) => r.length)
const key = 'one-more-run/prints'
const el = (id: string) => document.getElementById(id)!
const seconds = (n: number) => n.toFixed(2) + ' 秒'
const notes = ['那年，我们一起飞过小溪。', '山谷里，列车刚好经过。', '还记得那盏路灯吗？']

// Capture before the WebGL drawing buffer is cleared. Portrait races get
// a three-exposure contact print instead of cropping out the other skier.
const spots = [
  [159, 303, 480],
  [157, 480, 815],
  [107, 393, 438]
]
export class Film {
  private readonly photo = document.createElement('canvas')
  private readonly columns: number
  private shot = 0

  constructor(portrait: boolean) {
    this.columns = portrait ? 3 : 1
    this.photo.width = 1152
    this.photo.height = portrait ? 790 : 680
  }

  expose(canvas: HTMLCanvasElement, run: Run) {
    if (this.shot === this.columns || run.blue.s < spots[run.index][this.shot + 3 - this.columns]) return
    const width = this.photo.width / this.columns,
      height = this.photo.height
    const scale = Math.max(width / canvas.width, height / canvas.height)
    const w = width / scale,
      h = height / scale
    const pen = this.photo.getContext('2d')!
    const x = width * this.shot
    pen.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, x, 0, width, height)
    if (this.shot > 0) {
      pen.fillStyle = '#fffdf6'
      pen.fillRect(x - 4, 0, 8, height)
    }
    this.shot++
  }

  jpeg() {
    return this.photo.toDataURL('image/jpeg', 0.89)
  }
}

export function download(href: string, name: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = href
  link.click()
}

export function printCard(photo: HTMLCanvasElement | HTMLImageElement, label: string, numbers = '35 & 36') {
  const canvas = document.createElement('canvas')
  const w = photo instanceof HTMLImageElement ? photo.naturalWidth : photo.width
  const h = photo instanceof HTMLImageElement ? photo.naturalHeight : photo.height
  const wide = w > h
  canvas.width = wide ? 1440 : 820
  const width = canvas.width - 84
  const height = Math.round((width * h) / w)
  canvas.height = height + 194
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#fff9e8'
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.drawImage(photo, 42, 42, width, height)
  pen.fillStyle = '#133552'
  pen.font = '48px Ink, serif'
  pen.fillText('再来一次', 44, height + 136)
  pen.fillStyle = '#b04c2c'
  pen.font = '30px Pines, serif'
  pen.textAlign = 'right'
  pen.fillText(label + '   ·   ' + numbers, canvas.width - 44, height + 132, width - 240)
  download(canvas.toDataURL('image/jpeg', 0.94), '再来一次·' + label.replace(' / ', '-') + '.jpg')
}

const moveName = (move: TrailMove) => {
  const side = move.side < 0 ? '向左' : '向右'
  return move.kind === 'spray'
    ? side + '扬雪'
    : move.kind === 'carve'
      ? side + '压弯'
      : move.kind === 'wait'
        ? '回头等你'
        : '腾空'
}
const preview = (t: GhostTape) => ({
  blue: t,
  time: Math.min(t.finish, t.move!.time + (t.move!.kind === 'spray' ? 0.31 : 0)),
  preview: true
})
export function album(play: (t: GhostTape) => void, show: () => void, shoot: (shot: Exposure) => string) {
  const open = el('book') as HTMLButtonElement
  const message = el('post-status')
  const photo = el('post-photo') as HTMLImageElement
  const chapters = Array.from(document.querySelectorAll<HTMLButtonElement>('#post-years button'))
  const file = el('letter') as HTMLInputElement
  let saved: Print[] = []
  let warning = ''
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      const rows = JSON.parse(raw)
      if (
        Array.isArray(rows) &&
        rows.length === 3 &&
        rows.every(
          (item, i) =>
            typeof item?.code === 'string' &&
            decodeTape(item.code, lengths)?.stage === i &&
            typeof item.photo === 'string' &&
            item.photo.startsWith('data:image/jpeg;base64,') &&
            (item.marks === undefined ||
              (Array.isArray(item.marks) &&
                item.marks.length <= 2 &&
                item.marks.every((key: unknown) =>
                  stamps.some(([name, stage]) => name === key && stage === i)
                ))) &&
            typeof item.note === 'string'
        )
      )
        saved = rows
      else warning = '上一次的雪迹已损坏，请重新滑一趟。'
    }
  } catch (e) {
    console.warn('读取本地雪迹失败', e)
    warning = '本机无法读取雪迹，本次记录仅在当前页面可用。'
  }
  open.hidden = !saved.length
  let reel: Print[] = []
  let selected: GhostTape
  let guest: GhostTape | undefined
  let result: GhostTape | undefined
  let draft = ''
  let marked = false
  const picker = el('pick-move')
  const choices = el('post-tricks')
  const flip = el('flip-photo')
  const savePhoto = el('post-print') as HTMLButtonElement
  let prints: { photo: string; note: string; numbers: string }[] = []
  let face = 0
  const challenges = new Map<number, string>()
  function showPrint() {
    const print = prints[face]
    savePhoto.hidden = photo.hidden = !print
    savePhoto.disabled = true
    if (print) {
      photo.alt = print.note
      photo.onload = () => {
        savePhoto.disabled = false
      }
      photo.src = print.photo
      savePhoto.textContent = print.numbers === '35 & 36' ? '存合影' : '存照片'
    } else photo.removeAttribute('src')
    el('post-note').textContent = print?.note ?? '老朋友寄来了一条雪迹。'
    el('keepsake').hidden = !print || !result
    flip.hidden = prints.length < 2
    flip.textContent = face === 0 ? '看蓝衣 36 号' : '看橙衣 35 号'
    el('dismiss-photo').textContent = prints.length === 2 ? '放弃照片' : '放弃合影'
  }
  flip.onclick = () => {
    face = 1 - face
    showPrint()
  }
  el('dismiss-photo').onclick = () => {
    prints = []
    showPrint()
    el('post-note').textContent = '这一次，记在心里。'
    message.textContent = '照片已放弃，雪迹不含照片。'
  }
  function pick(t: GhostTape, move?: TrailMove) {
    marked = !!move
    const sample = { ...t, move }
    draft = encodeTape(sample)
    if (!result) selected = sample
    picker.textContent = move ? moveName(move) + '　·　换一招' : '给他留一招'
    for (const node of choices.querySelectorAll('button'))
      node.setAttribute('aria-pressed', String(node.dataset.pick === (move?.kind ?? '')))
    el('post-copy').hidden = true
    if (!move) {
      showPrint()
      message.textContent = '已选普通雪迹，旧版也能打开。'
      return
    }
    if (!challenges.has(move.frame)) challenges.set(move.frame, shoot(preview(sample)))
    photo.hidden = false
    photo.alt = moveName(move)
    photo.src = challenges.get(move.frame)!
    el('post-note').textContent = seconds(move.time) + '　' + Math.round(move.s) + ' 米　' + moveName(move)
    el('keepsake').hidden = savePhoto.hidden = true
    message.textContent = '预览中。下载或复制时只带雪迹和这一招。'
  }
  function setupPicker(t: GhostTape | undefined) {
    marked = false
    challenges.clear()
    choices.hidden = true
    choices.replaceChildren()
    picker.setAttribute('aria-expanded', 'false')
    picker.textContent = result ? '回敬一招' : '给他留一招'
    const list = t ? moves(t) : []
    el('bookmark').hidden = !list.length
    if (!t || !list.length) return
    for (const move of [...list, undefined]) {
      const option = document.createElement('button')
      option.textContent = move ? moveName(move) : '普通雪迹'
      option.dataset.pick = move?.kind ?? ''
      option.setAttribute('aria-pressed', String(!move))
      option.onclick = () => pick(t, move)
      choices.append(option)
    }
    picker.onclick = () => {
      choices.hidden = !choices.hidden
      picker.setAttribute('aria-expanded', String(!choices.hidden))
      if (choices.hidden) {
        showPrint()
        message.textContent = marked ? '已留招，下载或复制就能分享。' : ''
      }
    }
  }

  function record(tape: GhostTape, run: Run, photo: string) {
    const note =
      run.index === 2 && !run.memories.skipHabits && run.memories.waited
        ? '“我看路灯呢。”'
        : run.index === 1 && run.relay.flight
          ? '我们借着彼此的风，飞过了列车。'
          : run.index === 0 && !run.memories.skipHabits && run.memories.prankSide
            ? '“还记得灌我那一脖子雪吗？”'
            : run.index === 0 && !run.memories.skipHabits && run.memories.childhood === 'dodge'
              ? '你一回头，我就知道。'
              : notes[run.index]
    const marks = run.memories.skipHabits
      ? []
      : stamps.filter(([name, stage]) => stage === run.index && run.memories[name]).map(([name]) => name)
    const print = { code: encodeTape(tape), photo, note, marks }
    if (run.mirror) result = tape
    else reel[tape.stage] = print
  }

  function save() {
    saved = reel
    reel = []
    open.hidden = false
    try {
      localStorage.setItem(key, JSON.stringify(saved))
      warning = ''
    } catch (e) {
      console.warn('保存本地雪迹失败', e)
      warning = '浏览器未能保存雪迹，离开前可下载。'
    }
  }

  const seals = el('mementos')
  function showStamps(localPrint: boolean) {
    seals.replaceChildren()
    if (localPrint && (el('habits') as HTMLInputElement).checked) {
      for (const [name, stage, note, path] of stamps) {
        if (!saved[stage].marks?.includes(name)) continue
        const button = document.createElement('button')
        button.setAttribute('aria-label', note)
        button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>'
        const reveal = () => {
          el('post-note').textContent = note
        }
        const restore = () => {
          el('post-note').textContent = prints[face].note
        }
        button.onpointerenter = button.onfocus = button.onclick = reveal
        button.onpointerleave = (e) => {
          if (e.pointerType === 'mouse') restore()
        }
        button.onblur = restore
        seals.append(button)
      }
    }
    seals.hidden = !seals.childElementCount
  }

  function display(tape: GhostTape, delta?: number, answer?: Run['answer']) {
    selected = tape
    const i = tape.stage
    const row = result || guest === tape ? undefined : saved[i]
    showStamps(!!row)
    const isResult = delta !== undefined
    const exact = isResult && Math.abs(delta) < 0.005
    el('post-name').textContent = runs[i].name
    el('post-year').textContent = String(meets[i].year)
    el('post-number').textContent = isResult ? '35  /  36' : '36  /  35'
    face = 0
    prints = []
    if (result) {
      const time = sharedMoment(tape, result)
      if (time !== undefined) {
        prints.push({
          photo: shoot({ blue: tape, orange: result, time }),
          note: '同一刻的我们　·　' + seconds(time),
          numbers: '35 & 36'
        })
      } else {
        for (const friend of [false, true]) {
          const route = friend ? tape : result
          const time = route.finish * 0.84
          const numbers = friend ? '36' : '35'
          prints.push({
            photo: shoot(friend ? { blue: tape, time } : { orange: result, time }),
            note: numbers + ' 号的瞬间　·　' + seconds(time),
            numbers
          })
        }
      }
    } else if (row) prints.push({ ...row, numbers: '35 & 36' })
    else if (tape.move)
      prints.push({
        photo: shoot(preview(tape)),
        note: seconds(tape.move.time) + '　' + moveName(tape.move),
        numbers: '36'
      })
    showPrint()
    el('post-title').textContent = isResult
      ? exact
        ? '一起到了！'
        : delta > 0
          ? '这次，小满赢了！'
          : '还差 ' + seconds(-delta)
      : guest
        ? '朋友等你接招'
        : '这次，你穿 35 号'
    el('post-story').textContent = isResult
      ? '橙衣 · 你  ' + seconds(tape.finish - delta) + '　 蓝衣 · ' + seconds(tape.finish)
      : (guest ? '穿上橙衣，追上蓝衣朋友留下的雪迹。' : '蓝衣阿川会照着你当时的走法再滑一次。') +
        '目标 ' +
        seconds(tape.finish) +
        '。'
    if (isResult && answer) {
      const reply = {
        hit: '你扬的雪，我可记住了！',
        dodge: '这回躲过去了！',
        far: '这一把雪，隔得有点远。',
        together: '这一招，咱俩想到一块去了。',
        apart: '下次再试试这一招。'
      }
      el('post-story').textContent += '　' + reply[answer]
    }
    el('post-race').textContent = isResult ? '再比一次' : '出发'
    el('post-years').hidden = !saved.length
    chapters.forEach((b, j) => b.setAttribute('aria-pressed', String(!guest && i === j)))
    el('post-plain').hidden = !saved.length
    el('post-file').hidden = !row && !result
    el('post-link').hidden = (!row && !result) || !/^https?:$/.test(location.protocol)
    el('post-copy').hidden = true
    message.textContent = warning
    draft = result ? encodeTape(result) : (row?.code ?? '')
    setupPicker(result ?? (row ? tape : undefined))
  }

  function selectYear(index: number) {
    result = guest = undefined
    display(decodeTape(saved[index].code, lengths)!)
  }
  function page() {
    selectYear(0)
    show()
  }
  function finish(r: Run) {
    display(r.recording!, r.delta, r.answer)
    show()
  }
  function invitation(code: string, starlight = false) {
    const tape = decodeTape(code, lengths)
    if (!tape || (starlight && !isFieldStage(tape.stage))) {
      const settings = el('settings') as HTMLDetailsElement
      settings.open = true
      el('mail-error').textContent = code.includes('.')
        ? '无法读出留招，请让朋友重发或选择普通雪迹。'
        : '雪迹不完整或版本不符，请选择游戏导出的 .snow 文件。'
      el('mail-error').hidden = false
      return
    }
    el('mail-error').hidden = true
    if (isFieldStage(tape.stage)) {
      ;(el('settings') as HTMLDetailsElement).open = false
      play(tape)
      return
    }
    result = undefined
    guest = tape
    display(tape)
    show()
  }
  file.onchange = async () => {
    const entry = file.files?.[0]
    if (!entry) return
    file.value = ''
    invitation(entry.size <= maxTapeLength ? (await entry.text()).trim() : '')
  }
  open.onclick = page
  chapters.forEach((b, i) => {
    b.onclick = () => selectYear(i)
  })
  el('post-race').onclick = () => play(selected)
  el('post-print').onclick = () => {
    printCard(photo, meets[selected.stage].year + ' / ' + runs[selected.stage].name, prints[face].numbers)
  }
  el('post-file').onclick = () => {
    download('data:text/plain;charset=utf-8,' + draft, runs[selected.stage].name + '.snow')
    message.textContent = '把文件交给朋友，在封面设置里打开雪迹即可。'
  }
  el('post-link').onclick = async () => {
    const url = location.href.split('#')[0] + '#ski=' + draft
    try {
      await navigator.clipboard.writeText(url)
      message.textContent = '已复制。打开同一版本的链接就能和你比赛。'
    } catch {
      const copy = el('post-copy') as HTMLInputElement
      copy.hidden = false
      copy.value = url
      copy.select()
      message.textContent = '浏览器不允许自动复制，请手动复制选中的链接。'
    }
  }

  return { record, save, page, invitation, finish }
}

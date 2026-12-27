import { decodeTape, encodeTape, type GhostTape } from './memories'
import { runs, type Run } from './race'
import { meets } from './timeline'

type Print = { code: string; photo: string; note: string }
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

function download(href: string, name: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = href
  link.click()
}

export function printCard(photo: HTMLCanvasElement | HTMLImageElement, label: string) {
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
  pen.fillText(label + '   ·   35 & 36', canvas.width - 44, height + 132)
  download(canvas.toDataURL('image/jpeg', 0.94), '再来一次·' + label.replace(' / ', '-') + '.jpg')
}

export function album(play: (t: GhostTape) => void, show: () => void) {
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
  let result: Print | undefined
  let draft = ''

  function record(tape: GhostTape, run: Run, photo: string) {
    const note =
      run.index === 2 && run.memories.waited
        ? '“我看路灯呢。”'
        : run.index === 1 && run.relay.flight
          ? '我们借着彼此的风，飞过了列车。'
          : run.index === 0 && run.memories.childhood === 'dodge'
            ? '你一回头，我就知道。'
            : notes[run.index]
    const print = { code: encodeTape(tape), photo, note }
    if (run.mirror) result = print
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

  function display(tape: GhostTape, delta?: number) {
    selected = tape
    const i = tape.stage
    const row = result ?? (guest === tape ? undefined : saved[i])
    const isResult = delta !== undefined
    const exact = isResult && Math.abs(delta) < 0.005
    el('post-name').textContent = runs[i].name
    el('post-year').textContent = String(meets[i].year)
    el('post-number').textContent = isResult ? '35  /  36' : '36  /  35'
    photo.hidden = !row
    if (row) {
      const print = el('post-print') as HTMLButtonElement
      print.disabled = true
      photo.onload = () => {
        print.disabled = false
      }
      photo.src = row.photo
    }
    el('post-note').textContent = isResult
      ? '和你一起滑过的那一年。'
      : (row?.note ?? '老朋友寄来了一条雪迹。')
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
    el('post-race').textContent = isResult ? '再比一次' : '出发'
    el('post-years').hidden = !saved.length
    chapters.forEach((b, j) => b.setAttribute('aria-pressed', String(!guest && i === j)))
    el('post-plain').hidden = !saved.length
    el('post-print').hidden = !row
    el('post-file').hidden = !row
    el('post-link').hidden = !row || !/^https?:$/.test(location.protocol)
    el('post-copy').hidden = true
    message.textContent = warning
    draft = row?.code ?? ''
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
    display(r.recording!, r.delta)
    show()
  }
  function invitation(code: string) {
    const tape = decodeTape(code, lengths)
    if (!tape) {
      const settings = el('settings') as HTMLDetailsElement
      settings.open = true
      el('mail-error').hidden = false
      return
    }
    el('mail-error').hidden = true
    result = undefined
    guest = tape
    display(tape)
    show()
  }
  file.onchange = async () => {
    const entry = file.files?.[0]
    if (!entry) return
    file.value = ''
    invitation(entry.size <= 8100 ? (await entry.text()).trim() : '')
  }
  open.onclick = page
  chapters.forEach((b, i) => {
    b.onclick = () => selectYear(i)
  })
  el('post-race').onclick = () => play(selected)
  el('post-print').onclick = () => {
    printCard(photo, meets[selected.stage].year + ' / ' + runs[selected.stage].name)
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

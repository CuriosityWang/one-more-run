import { clamp, cliffs, random, smooth } from './course'
import type { MeadowCue } from './meadowPlay'
import type { Change, Run, Skier } from './race'

import { gripFrames as g } from './grip'
import { timing } from './story'
import { vocals, type Vocal } from './voices'
import { funeral } from './funeral'
import { snowSong } from './snowSong'

const snowInstruments = ['nylon', 'flute'] as const
type SnowCue = 'partners' | 'zen' | 'downhill'
type Cue =
  | 'cover'
  | SnowCue
  | 'dawn'
  | 'lift'
  | 'slope'
  | 'win'
  | 'snow'
  | 'loose'
  | 'resolve'
  | 'chase'
  | 'white'
  | 'stunned'
  | 'vision'
  | 'return'
  | 'victory'
  | 'burst'
  | 'hush'
const files = import.meta.glob<string>('./audio/*.mp3', { eager: true, query: '?url', import: 'default' })
const frequency = (key: number) => 440 * 2 ** ((key - 69) / 12)

// The challenge and answer share a lilting six-beat phrase in D.
// bass, fifth, third and the four notes of the right hand.
const theme = [
  [38, 45, 54, 66, 69, 71, 74],
  [37, 45, 52, 73, 71, 69, 64],
  [35, 42, 50, 66, 69, 71, 78],
  [31, 38, 47, 74, 71, 67, 66],
  [30, 38, 45, 69, 74, 78, 81],
  [31, 38, 47, 79, 78, 74, 71],
  [28, 35, 43, 76, 74, 71, 67],
  [33, 40, 49, 69, 71, 73, 76]
]
// D minor. Bass pedal, cello, viola register, upper voice. The major
// third of the children's challenge is withheld until the reunion.
const processionChords = [
  [26, 38, 53, 57],
  [24, 41, 52, 57],
  [34, 41, 50, 53],
  [33, 40, 49, 52]
]
const pursuitChords = [
  [26, 38, 45, 53],
  [34, 41, 50, 57],
  [31, 43, 46, 53],
  [33, 40, 49, 55],
  [26, 38, 45, 53],
  [29, 41, 48, 57],
  [34, 41, 50, 53],
  [33, 40, 49, 52]
]
// The same upward question now in D major, with the upper strings answering the horn.
const flightChords = [
  [38, 45, 54, 66, 69, 74],
  [33, 40, 52, 73, 71, 69],
  [35, 42, 50, 71, 74, 78],
  [31, 43, 50, 76, 74, 71],
  [30, 42, 50, 69, 74, 78],
  [31, 43, 47, 79, 78, 74],
  [28, 40, 50, 76, 74, 71],
  [33, 40, 49, 73, 76, 81],
  [38, 45, 54, 78, 76, 74],
  [37, 45, 52, 81, 78, 76],
  [35, 42, 50, 78, 74, 71],
  [31, 38, 47, 79, 81, 83],
  [30, 42, 50, 81, 78, 74],
  [31, 43, 50, 83, 81, 79],
  [33, 45, 50, 81, 79, 76],
  [33, 40, 49, 73, 76, 81]
]
const coda = [
  [0, 66, 0.17],
  [1.24, 69, 0.144],
  [2.81, 71, 0.134],
  [5.35, 62, 0.107]
]
type Part = 'felt' | 'bow' | 'tine'
type Instrument =
  | 'piano'
  | 'soft'
  | 'cello'
  | 'bow'
  | 'pluck'
  | 'horn'
  | 'spic'
  | 'bass'
  | 'trem'
  | (typeof snowInstruments)[number]
export class Score {
  enabled = true
  private ac?: AudioContext
  private out!: GainNode
  private backing!: GainNode
  private underSpeech!: GainNode
  private speaking?: AudioBufferSourceNode
  private fieldSources?: Set<AudioScheduledSourceNode>
  private song!: GainNode
  private acoustic!: GainNode
  private duetReady = false
  private hall!: ConvolverNode
  private noise!: AudioBuffer
  private air!: GainNode
  private carve!: GainNode
  private snowContact!: GainNode
  private sides!: StereoPannerNode
  private edge!: BiquadFilterNode
  private rumble!: BiquadFilterNode
  private stringBank = new Map<string, AudioBuffer>()
  private beat = 0
  private next = 0
  private cue: Cue = 'cover'
  private age = 11
  private started = 0
  private paused = false
  private rnd = random(215)
  private master!: GainNode
  private ensemble!: GainNode
  private samples = new Map<string, AudioBuffer>()
  private requested = new Map<string, Promise<void>>()
  private nextBeat = 0
  private nextWood = 0
  private woodIndex = 0
  private nextRasp = 0
  private nextIce = 0
  private nextBreath = 0
  private breathIndex = 0
  private get live() {
    return !!this.ac && this.enabled
  }
  preload(...families: string[]) {
    void this.load(families).catch((error) => console.error('声音加载或解码失败', error))
  }
  prepareField() {
    const sounds = [
      ...snowInstruments,
      'pluck',
      'bow',
      'bass',
      'ski_air',
      'ski_landing',
      'snow_fan',
      'snow_edge',
      'snow_glove',
      'laugh_tease',
      'laugh_warm',
      'laugh_kid'
    ]
    if (!this.enabled) return this.preload(...sounds)
    return this.load(sounds)
  }
  private load(families: readonly string[]) {
    const tasks: Promise<void>[] = []
    for (const [path, url] of Object.entries(files)) {
      const name = path.slice(path.lastIndexOf('/') + 1, -4)
      if (!families.includes(name.replace(/\d+$/, ''))) continue
      let task = this.requested.get(name)
      if (!task) {
        task = fetch(url, { priority: 'low' })
          .then((response) => {
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            return response.arrayBuffer()
          })
          .then((bytes) => this.ac!.decodeAudioData(bytes))
          .then((buffer) => {
            this.samples.set(name, buffer)
          })
          .catch((cause) => {
            this.requested.delete(name)
            throw new Error(name + '.mp3', { cause })
          })
        this.requested.set(name, task)
      }
      tasks.push(task)
    }
    return Promise.all(tasks)
  }
  unlock() {
    if (!this.enabled) return
    if (this.ac) {
      if (!this.paused && this.ac.state === 'suspended') void this.ac.resume()
      return
    }
    const ac = (this.ac = new AudioContext())
    const compressor = ac.createDynamicsCompressor()
    const body = ac.createBiquadFilter()
    body.type = 'lowshelf'
    body.frequency.value = 140
    body.gain.value = 2.7
    compressor.threshold.value = -13
    compressor.knee.value = 14
    compressor.ratio.value = 5
    compressor.attack.value = 0.004
    compressor.release.value = 0.18
    const makeUp = ac.createGain()
    makeUp.gain.value = 1.11
    this.out = ac.createGain()
    this.out.gain.value = 0.76
    this.master = ac.createGain()
    this.out.connect(body).connect(compressor).connect(makeUp).connect(this.master).connect(ac.destination)
    // Give the two early pranks space without turning down the snow fan or laugh.
    this.backing = ac.createGain()
    this.underSpeech = ac.createGain()
    this.backing.connect(this.underSpeech).connect(this.out)
    this.song = ac.createGain()
    this.song.connect(this.backing)
    this.ensemble = ac.createGain()
    this.ensemble.connect(this.song)
    // The launch laugh and strings can fire immediately on the first click.
    this.preload('en_kids', 'en_air', 'laugh_kid', 'spic', 'pluck')
    const stereo = ac.createBuffer(2, Math.floor(ac.sampleRate * 2.7), ac.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const samples = stereo.getChannelData(ch)
      let s = 0
      for (let i = 0; i < samples.length; i++) {
        s = 0.64 * s + 0.36 * (this.rnd() - 0.5)
        samples[i] = s * Math.exp(-i / (ac.sampleRate * 0.464)) * (i > ac.sampleRate * 0.022 ? 1 : 0)
      }
    }
    this.hall = ac.createConvolver()
    this.hall.buffer = stereo
    const depth = ac.createGain()
    depth.gain.value = 0.295
    this.hall.connect(depth).connect(this.song)
    this.noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate)
    const a = this.noise.getChannelData(0)
    for (let i = 0; i < a.length; i++) a[i] = this.rnd() * 2 - 1
    const layer = (hz: number, type: BiquadFilterType) => {
      const s = ac.createBufferSource(),
        g = ac.createGain(),
        f = ac.createBiquadFilter()
      f.type = type
      f.frequency.value = hz
      f.Q.value = 0.54
      g.gain.value = 0
      s.buffer = this.noise
      s.loop = true
      s.connect(f).connect(g).connect(this.backing)
      s.start(0, this.rnd() * 2)
      return { g, f }
    }
    const wind = layer(280, 'lowpass'),
      ice = layer(1450, 'bandpass')
    this.sides = ac.createStereoPanner()
    this.snowContact = ac.createGain()
    this.snowContact.connect(this.backing)
    ice.g.disconnect()
    ice.g.connect(this.sides).connect(this.snowContact)
    this.air = wind.g
    this.carve = ice.g
    this.rumble = wind.f
    this.edge = ice.f
    this.play(this.cue, this.age)
  }
  private key(pitch: number, part: Part) {
    const id = part + pitch
    const known = this.stringBank.get(id)
    if (known) return known
    const sr = 24000,
      span = part === 'bow' ? 3.9 : part === 'tine' ? 2.9 : 4.32
    const sample = this.ac!.createBuffer(1, Math.floor(sr * span), sr)
    const data = sample.getChannelData(0)
    const w = frequency(pitch) * Math.PI * 2
    if (part === 'bow') {
      for (let i = 0; i < data.length; i++) {
        const t = i / sr,
          q = t * w + 0.069 * Math.sin(t * 33) * Math.min(1, t * 2.4)
        data[i] =
          (0.39 * Math.sin(q) +
            0.22 * Math.sin(q * 1.998) +
            0.16 * Math.sin(q * 1.004) +
            0.12 * Math.sin(q * 3.001) +
            0.078 * Math.cos(q * 4.006) +
            0.041 * Math.sin(q * 5.002) +
            0.017 * Math.sin(q * 7.006)) *
          (1 - Math.exp(-t * 2.34)) *
          Math.min(1, (span - t) * 0.96) *
          0.83
      }
    } else {
      const bell = part === 'tine'
      for (let i = 0; i < data.length; i++) {
        const t = i / sr,
          q = w * t
        let v
        if (bell)
          v =
            0.68 * Math.sin(q) +
            0.2 * Math.sin(q * 2.764) * Math.exp(-4 * t) +
            0.12 * Math.sin(q * 4.094) * Math.exp(-8 * t)
        else {
          const harmonic = Math.exp(-1.33 * t)
          // The two upper strings detune slightly as the hammer releases.
          const strike = 0.093 * (1 - Math.exp(-t * 38))
          v =
            0.368 * Math.sin(q) +
            0.196 * Math.sin(q * 1.0031 + strike) +
            0.113 * Math.sin(q * 0.9984 - strike) +
            (0.204 * Math.sin(2.001 * q) + 0.098 * Math.sin(2.005 * q)) * harmonic +
            0.174 * Math.sin(3.004 * q) * harmonic ** 1.45 +
            0.092 * Math.sin(4.012 * q) * harmonic ** 2.47 +
            (0.052 * Math.cos(q * 5.023) + 0.031 * Math.cos(q * 6.032) + 0.033 * Math.sin(q * 8.145)) *
              Math.exp(-7.24 * t) +
            (0.049 * Math.cos(q * 7.19) + 0.091 * (this.rnd() - 0.5)) * Math.exp(-64 * t)
        }
        const attack = 1 - Math.exp(-t * (bell ? 590 : 278))
        data[i] =
          v * attack * Math.exp(-t * (bell ? 2.79 : 0.663 + pitch * 0.00949)) * Math.min(1, (span - t) * 16)
      }
    }
    this.stringBank.set(id, sample)
    return sample
  }
  private note(key: number, volume: number, delay = 0, part: Instrument = 'piano', pan = 0, length?: number) {
    if (!this.live) return
    const ac = this.ac!,
      s = ac.createBufferSource(),
      v = ac.createGain(),
      p = ac.createStereoPanner()
    const start = ac.currentTime + delay
    let closest = 100,
      recorded: AudioBuffer | undefined
    for (const [name, buffer] of this.samples) {
      if (!name.startsWith(part)) continue
      const diff = key - Number(name.slice(part.length))
      if (Math.abs(diff) < Math.abs(closest)) {
        recorded = buffer
        closest = diff
      }
    }
    const sustained =
      part === 'cello' ||
      part === 'bow' ||
      part === 'bass' ||
      part === 'horn' ||
      part === 'trem' ||
      part === 'flute'
    if (recorded) {
      s.buffer = recorded
      s.playbackRate.value = 2 ** (closest / 12)
      const span = Math.min(length ?? (sustained ? 1.98 : Infinity), s.buffer.duration / s.playbackRate.value)
      const velocity = volume * (0.95 + 0.095 * this.rnd())
      const attack = sustained ? Math.min(0.12, span * 0.21) : 0.002
      v.gain.setValueAtTime(0, start)
      v.gain.linearRampToValueAtTime(velocity, start + attack)
      v.gain.linearRampToValueAtTime(velocity * (sustained ? 1.09 : 0.91), start + span * 0.63)
      v.gain.linearRampToValueAtTime(0, start + span)
    } else {
      s.buffer = this.key(key, sustained ? 'bow' : part === 'pluck' ? 'tine' : 'felt')
      v.gain.value = volume * 0.79
    }
    p.pan.value = pan
    s.connect(v).connect(p)
    if (this.cue === 'cover' || part === 'nylon' || part === 'flute') {
      p.connect(this.acoustic)
    } else {
      p.connect(sustained ? this.ensemble : this.song)
      p.connect(this.hall)
    }
    s.start(start)
    if (length) s.stop(start + length + 0.01)
  }
  private sound(
    name: string,
    volume: number,
    rate = 1,
    delay = 0,
    offset = 0,
    duration?: number,
    pan?: number | { from: number; to: number; seconds: number }
  ) {
    if (!this.live) return
    const sample = this.samples.get(name)
    if (!sample) return
    const ac = this.ac!,
      source = ac.createBufferSource(),
      g = ac.createGain()
    source.buffer = sample
    source.playbackRate.value = rate
    g.gain.value = volume
    source.connect(g)
    if (pan !== undefined) {
      const placement = ac.createStereoPanner()
      const start = ac.currentTime + delay
      if (typeof pan === 'number') placement.pan.value = pan
      else {
        placement.pan.setValueAtTime(pan.from, start)
        placement.pan.linearRampToValueAtTime(pan.to, start + pan.seconds)
      }
      // The short close-up laugh starts in the middle of a longer take.
      g.gain.setValueAtTime(0, start)
      g.gain.linearRampToValueAtTime(volume, start + 0.012)
      g.connect(placement).connect(this.out)
    } else g.connect(name === 'timpani' ? this.song : this.out)
    this.trackEffect(source)
    source.start(ac.currentTime + delay, offset, duration)
  }
  stopSpeech() {
    if (!this.speaking) return
    const t = this.ac!.currentTime
    this.speaking.stop(t)
    this.speaking = undefined
    this.underSpeech.gain.cancelScheduledValues(t)
    this.underSpeech.gain.setTargetAtTime(1, t, 0.03)
  }
  speak(id: Vocal, pan?: number) {
    if (!this.live) return
    const [bank, offset, length] = vocals[id]
    const buffer = this.samples.get(bank)
    if (!buffer) return
    this.stopSpeech()
    const ac = this.ac!
    const t = ac.currentTime
    const source = ac.createBufferSource()
    source.buffer = buffer
    this.speaking = source
    source.onended = () => {
      if (this.speaking === source) this.speaking = undefined
    }
    const bed = this.underSpeech.gain
    bed.cancelScheduledValues(t)
    bed.setTargetAtTime(pan === undefined ? 0.36 : 0.6, t, 0.022)
    bed.setTargetAtTime(1, t + length, 0.12)
    if (pan === undefined) source.connect(this.out)
    else {
      const position = ac.createStereoPanner()
      position.pan.value = pan
      source.connect(position).connect(this.out)
    }
    source.start(t, offset, length)
  }
  smile() {
    this.sound('laugh_kid', 0.147, 1.05, 0, 0, 1.02)
  }
  breath() {
    this.sound('breath', 0.071, 0.91, 0, 0, 0.56)
  }
  // A frequency pair sweeps the same noise through a longer, softer attack.
  private scrape(
    hz: number | [number, number],
    seconds: number,
    peak: number,
    delay = 0,
    pan = 0,
    bus = this.snowContact
  ) {
    if (!this.live) return
    const ac = this.ac!,
      s = ac.createBufferSource(),
      v = ac.createGain(),
      f = ac.createBiquadFilter()
    s.buffer = this.noise
    f.type = 'bandpass'
    const start = ac.currentTime + delay
    const sweep = Array.isArray(hz)
    f.Q.value = sweep ? 1.24 : 0.76
    if (sweep) {
      f.frequency.setValueAtTime(hz[0], start)
      f.frequency.exponentialRampToValueAtTime(hz[1], start + seconds * 0.52)
    } else f.frequency.value = hz
    v.gain.setValueAtTime(0, start)
    v.gain.linearRampToValueAtTime(peak, start + (sweep ? seconds * 0.24 : 0.012))
    v.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    s.connect(f).connect(v)
    if (pan) {
      const direction = ac.createStereoPanner()
      direction.pan.value = pan
      v.connect(direction).connect(bus)
    } else v.connect(bus)
    this.trackEffect(s)
    s.start(start, this.rnd())
    s.stop(start + seconds)
  }
  mute() {
    this.stopSpeech()
    this.enabled = !this.enabled
    if (this.enabled) this.unlock()
    this.fade()
  }
  pause(value: boolean) {
    this.paused = value
    // Freeze scheduled cues together with the page.
    if (!this.ac) return
    if (value) void this.ac.suspend()
    else {
      void this.ac.resume()
      this.fade()
    }
  }
  private fade() {
    if (!this.ac) return
    this.out.gain.setTargetAtTime(this.enabled && !this.paused ? 0.76 : 0, this.ac.currentTime, 0.024)
    if (!this.paused) this.next = this.ac.currentTime + 0.075
  }
  play(next: Cue, age = 0) {
    const continuing = next === 'chase' && this.cue === 'resolve'
    this.cue = next
    this.age = age
    if (!this.ac) return
    const t = this.ac.currentTime
    this.backing.gain.cancelScheduledValues(t)
    this.backing.gain.setTargetAtTime(1, t, 0.04)
    this.started = this.nextBeat = this.nextWood = this.nextRasp = t
    if (!continuing) {
      this.next = t + 0.023
      this.beat = next === 'slope' ? age * 12 : 0
    }
    const white = next === 'white'
    const rest = white || next === 'dawn' || next === 'vision' || next === 'stunned'
    const wind =
      next === 'snow'
        ? 0.045
        : next === 'loose'
          ? 0.09
          : next === 'resolve'
            ? 0.134
            : next === 'chase'
              ? 0.17
              : white
                ? 0.012
                : 0.034
    const lift = next === 'lift'
    this.song.gain.setTargetAtTime(
      rest || lift ? 0 : next === 'victory' ? 0.97 : 1.22,
      t,
      lift ? 0.95 : next === 'dawn' ? 0.15 : white ? 0.012 : 0.06
    )
    // Fade the previous instruments before both the dry output and the reverb
    // send. A quick back / re-open must not bring the old notes back up.
    if (next === 'cover' || next === 'partners' || next === 'zen' || next === 'downhill') {
      this.acoustic?.gain.setTargetAtTime(0, t, 0.047)
      this.acoustic = this.ac.createGain()
      this.acoustic.connect(this.song)
      this.acoustic.connect(this.hall)
    }
    if (next === 'partners') {
      // On a cold connection don't play the first guitar chord on the
      // synthesized piano. Loading can finish after the dialog has closed.
      this.next = t + 0.13
      void this.load(snowInstruments).then(
        () => {
          this.duetReady = true
        },
        (error) => console.error('雪原音乐加载或解码失败', error)
      )
    }
    if (next === 'return') this.next = t + 0.75
    this.ensemble.gain.setTargetAtTime(next === 'return' ? 0.57 : 1, t, 0.08)
    this.snowContact.gain.setValueAtTime(1, t)
    this.edge.Q.setTargetAtTime(0.54, t, 0.05)
    this.carve.gain.setTargetAtTime(0, t, white ? 0.012 : 0.092)
    this.air.gain.setTargetAtTime(wind, t, white ? 0.028 : 0.12)
    this.rumble.frequency.setTargetAtTime(next === 'chase' ? 377 : 209, t, 0.16)
    if (next === 'win') {
      if (age === 0) this.sound('laugh_kid', 0.131, 1.02, 0.15, 0, 0.36)
      if (age === 2) this.breath()
      this.note(86, 0.12, 0.1, 'pluck', 0.19)
    }
    if (next === 'stunned') this.sound('soft73', 0.14, 0.944, 0.08)
    if (next === 'vision') this.sound('soft69', 0.151, 1, 0.02)
    if (next === 'victory') this.breath()
  }
  private clink(pitch: number, peak: number, delay = 0) {
    if (!this.live) return
    const ac = this.ac!,
      t = ac.currentTime + delay
    for (const [ratio, amplitude, life] of [
      [1, 1, 0.27],
      [1.92, 0.48, 0.17],
      [3.49, 0.27, 0.105],
      [4.82, 0.13, 0.073]
    ]) {
      const o = ac.createOscillator(),
        g = ac.createGain()
      o.frequency.value = pitch * ratio
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(peak * amplitude, t + 0.003)
      g.gain.exponentialRampToValueAtTime(0.00001, t + life)
      o.connect(g).connect(this.out)
      o.start(t)
      o.stop(t + life)
    }
  }
  // A short chassis resonance, then a quieter rattle as the suspension unloads.
  private trackImpact(weight: number) {
    const ac = this.ac!,
      t = ac.currentTime,
      body = ac.createOscillator(),
      level = ac.createGain()
    body.type = 'triangle'
    body.frequency.setValueAtTime(103, t)
    body.frequency.exponentialRampToValueAtTime(56, t + 0.089)
    level.gain.setValueAtTime(0, t)
    level.gain.linearRampToValueAtTime(0.43 * weight, t + 0.006)
    level.gain.exponentialRampToValueAtTime(0.0001, t + 0.34)
    body.connect(level).connect(this.out)
    body.start(t)
    body.stop(t + 0.35)
    this.sound('hitch_jolt', 0.64 * weight, weight < 1 ? 1.1 : 0.92)
    this.scrape(235, 0.39, 0.44 * weight)
    this.scrape(186, 0.29, 0.28 * weight, 0.143)
  }
  // All cues use the same clock as the picture, including the metal insert.
  procession(before: number, now: number) {
    const hit = (mark: number) => before < mark && now >= mark
    if (hit(funeral.pin)) this.play('loose')
    if (hit(funeral.resolve)) this.play('resolve')
    if (!this.live) return
    const ac = this.ac!,
      t = ac.currentTime
    if (hit(0.084)) this.clink(1330, 0.026)
    if (hit(3.95)) this.scrape(685, 0.79, 0.092)
    if (now >= funeral.tow && now < funeral.crowd) {
      const near = now >= funeral.close && now < funeral.wide
      if (t >= this.nextRasp) {
        this.scrape(109, 0.205, near ? 0.076 : 0.13)
        this.scrape(519, 0.111, near ? 0.021 : 0.046, 0.035)
        this.nextRasp = t + 0.099
      }
      if (hit(funeral.tow)) {
        const engine = ac.createOscillator(),
          level = ac.createGain(),
          tone = ac.createBiquadFilter()
        engine.type = 'sawtooth'
        engine.frequency.setValueAtTime(42, t)
        engine.frequency.linearRampToValueAtTime(49, t + 3.17)
        engine.frequency.linearRampToValueAtTime(35, t + 6.8)
        tone.type = 'lowpass'
        tone.frequency.value = 157
        level.gain.setValueAtTime(0, t)
        level.gain.linearRampToValueAtTime(0.061, t + 0.39)
        level.gain.linearRampToValueAtTime(0.086, t + 2.11)
        level.gain.linearRampToValueAtTime(0.044, t + 3.34)
        level.gain.linearRampToValueAtTime(0, t + 7.2)
        engine.connect(tone).connect(level).connect(this.out)
        engine.start(t)
        engine.stop(t + 7.24)
      }
      if (hit(funeral.bump)) this.trackImpact(0.49)
      if (hit(funeral.impact)) this.trackImpact(1)
      if (hit(funeral.pin)) {
        this.sound('hitch_pin', 0.77)
        this.clink(678, 0.074)
      }
      if (hit(funeral.release)) {
        this.scrape(1926, 0.23, 0.224)
        this.clink(537, 0.081, 0.014)
      }
      if (hit(funeral.drop)) {
        this.sound('snow_glove', 0.27, 1.26, 0, 0.155)
        this.scrape(328, 0.3, 0.47)
        this.scrape(1780, 0.48, 0.198, 0.009)
        this.scrape(4230, 0.39, 0.057, 0.062)
        this.clink(682, 0.019, 0.012)
      }
      this.carve.gain.setTargetAtTime(0.018 + 0.059 * clamp((now - funeral.wide) / 4, 0, 1), t, 0.16)
    }
    if (hit(funeral.crowd - 0.25)) this.sound('crowd_gasp', 0.305)
    if (hit(funeral.crowd)) {
      this.carve.gain.setTargetAtTime(0, t, 0.16)
      this.scrape(366, 0.53, 0.132)
    }
    if (hit(funeral.turn)) this.breath()
    if (hit(funeral.skis)) this.scrape(715, 0.309, 0.066)
    if (hit(funeral.resolve)) this.scrape(98, 0.39, 0.215)
  }
  skiDrop() {
    this.scrape(139, 0.31, 0.53)
    this.scrape(946, 0.241, 0.258, 0.021)
    this.clink(374, 0.099, 0.028)
  }
  buckle() {
    this.clink(790, 0.178)
    this.scrape(2361, 0.061, 0.36)
    this.clink(1242, 0.146, 0.049)
    this.scrape(315, 0.14, 0.364, 0.058)
  }
  pushOff() {
    this.scrape(184, 0.33, 0.56)
    this.scrape(1444, 0.68, 0.31, 0.057)
    this.scrape(543, 0.54, 0.22, 0.15)
  }
  // Sweep the existing wind buffer past the ear on the obstacle side.
  private flyBy(side: number) {
    const ac = this.ac!,
      t = ac.currentTime
    const wind = ac.createBufferSource(),
      band = ac.createBiquadFilter()
    const level = ac.createGain(),
      pan = ac.createStereoPanner()
    wind.buffer = this.noise
    band.type = 'bandpass'
    band.Q.value = 1.25
    band.frequency.setValueAtTime(1150, t)
    band.frequency.exponentialRampToValueAtTime(4700, t + 0.073)
    band.frequency.exponentialRampToValueAtTime(420, t + 0.32)
    pan.pan.setValueAtTime(side * 0.31, t)
    pan.pan.linearRampToValueAtTime(side * 0.96, t + 0.105)
    level.gain.setValueAtTime(0, t)
    level.gain.linearRampToValueAtTime(0.32, t + 0.074)
    level.gain.exponentialRampToValueAtTime(0.0001, t + 0.34)
    wind.connect(band).connect(level).connect(pan).connect(this.backing)
    wind.start(t, 0, 0.35)
  }
  private duckBacking(level: number, duration: number) {
    const t = this.ac!.currentTime
    this.backing.gain.setTargetAtTime(level, t, 0.025)
    this.backing.gain.setTargetAtTime(1, t + duration, 0.14)
  }
  private snowFan(run: Run) {
    const { result, fanSide: side } = run.prank
    if (result === 'far') {
      this.scrape(1230, 0.24, 0.065, 0, -0.7 * side)
      return
    }
    const miss = result === 'dodge'
    const counter = result === 'counter'
    // A wide dodge leaves the fan on the far side. Crossing the skis reverses it.
    const missSide = run.blue.x < run.orange.x ? 1 : -1
    const from = counter ? 0 : -0.58 * side
    const to = miss ? 0.96 * missSide : counter ? 0.72 * side : 0.06 * side
    this.duckBacking(miss ? 0.78 : 0.6, 0.48)
    if (this.samples.has('snow_fan')) {
      this.sound('snow_fan', miss ? 0.32 : counter ? 0.53 : 0.61, miss ? 1.22 : 1, 0, 0, undefined, {
        from,
        to,
        seconds: 0.35
      })
    } else this.scrape([860, 3370], 0.51, 0.31, 0, from, this.out)
    if (miss) return
    // The glove rustles for 170 ms before the powder lands, 370 ms after the spray.
    if (this.samples.has('snow_glove'))
      this.sound('snow_glove', counter ? 0.44 : 0.79, 1, 0.2, 0, undefined, to)
    else this.scrape(530, 0.48, 0.77, 0.37, to)
  }
  // Wind and edges run continuously. Cut the local effects when leaving the park.
  enterField(cue: 'dawn' | 'zen' | 'downhill') {
    this.fieldSources = new Set()
    this.play(cue)
  }
  private trackEffect(source: AudioScheduledSourceNode) {
    const sources = this.fieldSources
    if (!sources) return
    sources.add(source)
    source.onended = () => sources.delete(source)
  }
  leaveField() {
    for (const source of this.fieldSources!) source.stop()
    this.fieldSources = undefined
    if (!this.ac) return
    const t = this.ac.currentTime
    this.backing.gain.cancelScheduledValues(t)
    this.backing.gain.setTargetAtTime(1, t, 0.05)
    this.song.gain.setTargetAtTime(1.22, t, 0.19)
    this.carve.gain.setTargetAtTime(0, t, 0.08)
    this.air.gain.setTargetAtTime(0.04, t, 0.11)
  }
  private chime(
    freq: number,
    duration: number,
    vol = 0.08,
    delay = 0,
    pan = 0,
    wave: OscillatorType = 'triangle'
  ) {
    const ac = this.ac!
    const t = ac.currentTime + delay
    const osc = ac.createOscillator(),
      gain = ac.createGain(),
      p = ac.createStereoPanner()
    osc.type = wave
    osc.frequency.setValueAtTime(freq, t)
    p.pan.setValueAtTime(pan, t)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.linearRampToValueAtTime(vol, t + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(gain).connect(p).connect(this.out)
    this.trackEffect(osc)
    osc.start(t)
    osc.stop(t + duration + 0.02)
  }
  meadow(event: MeadowCue, run: Run, pan = 0, weight = 1) {
    if (!this.live) return
    if (this.cue === 'zen' && event === 'launch') {
      this.scrape([750, 340], 0.86, 0.085)
      return
    }
    switch (event) {
      case 'clock_toll':
        this.duckBacking(0.57, 1.4)
        // Slightly inharmonic partials keep the strike distinct from the ice bells.
        for (const [hz, level, decay] of [
          [98, 0.19, 4.7],
          [196.6, 0.14, 3.9],
          [233, 0.07, 2.65],
          [391, 0.082, 2.25],
          [589, 0.038, 1.52],
          [1040, 0.032, 0.68]
        ]) {
          this.chime(hz, decay, level, 0, pan, 'sine')
          this.chime(hz, decay * 0.7, level * 0.24, 0.43, -pan, 'sine')
        }
        this.scrape([1340, 178], 0.14, 0.2, 0, pan)
        break
      case 'air_spin':
        this.scrape([3750, 510], 0.28, 0.2, 0, pan)
        this.chime(weight > 1 ? 1760 : 1174.66, 0.34, 0.053, 0.045, pan, 'sine')
        break
      case 'big_stomp':
        this.duckBacking(0.77, 0.29)
        this.chime(58.3, 0.61, 0.31 * weight, 0, pan, 'sine')
        this.chime(87.3, 0.23, 0.12 * weight, 0, 0, 'sine')
        this.scrape([194, 2370], 0.48, 0.33 * weight, 0.025, pan)
        this.chime(880, 0.69, 0.06, 0.032, pan, 'sine')
        this.chime(1318.5, 0.8, 0.04, 0.046, -pan, 'sine')
        break
      case 'ice_fall':
        this.scrape([1580, 360], 1.8, 0.108, 0.16, -0.21)
        this.scrape([4100, 1080], 1.38, 0.064, 0.42, 0.43)
        this.chime(587.33, 2.7, 0.047, 0.12, -0.2, 'sine')
        this.chime(880, 2.2, 0.035, 0.17, 0.29, 'sine')
        break
      case 'ice_touch':
        this.scrape([740, 2890], 0.53, 0.115, 0, pan)
        this.chime(1174.66, 1.46, 0.054, 0.03, 0.45, 'sine')
        this.chime(1760, 0.92, 0.031, 0.06, -0.35, 'sine')
        break
      case 'winter_wave':
        this.scrape([1120, 330], 0.12, 0.14, 0, pan)
        this.chime(739.99, 0.43, 0.056, 0, pan, 'sine')
        this.chime(739.99, 0.85, 0.033, 0.4, -pan, 'sine')
        this.sound('laugh_warm', 0.29, 1.03, 0.43, 0, 0.93, -pan)
        break
      case 'winter_carve':
      case 'winter_arch':
      case 'winter_ice': {
        // Draw from the same D-major pentatonic colour as the ice bells.
        const pitch = [74, 76, 78, 81, 83][weight]
        const arch = event === 'winter_arch'
        const ice = event === 'winter_ice'
        const frequency = 440 * 2 ** ((pitch - 69) / 12)
        if (!ice) this.note(pitch, arch ? 0.09 : 0.13, 0, 'pluck', pan, 1.2)
        this.chime(frequency, ice ? 1.6 : 1.18, ice ? 0.043 : 0.027, 0.03, pan, 'sine')
        this.chime(2 * frequency, 0.78, arch ? 0.021 : 0.013, arch ? 0.105 : 0.047, -pan, 'sine')
        break
      }
      case 'charge':
        this.chime(440, 0.55, 0.054, 0, -0.2, 'sine')
        this.chime(554.36, 0.45, 0.066, 0.08, 0.1, 'sine')
        this.chime(659.26, 0.41, 0.077, 0.16, 0.25, 'sine')
        break
      case 'aurora_burst':
        this.note(50, 0.18, 0, 'bass', 0, 0.82)
        this.note(69, 0.16, 0.04, 'bow', -0.31, 1.26)
        this.note(74, 0.15, 0.08, 'bow', 0.31, 1.08)
        this.scrape([540, 1840], 0.69, 0.35)
        break
      case 'slingshot_launch':
        for (const [i, n] of [57, 62, 69, 78].entries()) this.note(n, 0.21, 0.042 * i, 'pluck', pan)
        this.scrape([1940, 240], 0.38, 0.31, 0, pan)
        break
      case 'ice_bump':
      case 'sky_ring':
        this.chime(880, 0.32, 0.11, 0, pan, 'sine')
        this.chime(1318.5, 0.56, 0.074, 0.036, -pan, 'sine')
        if (event === 'ice_bump') this.scrape([2560, 408], 0.24, 0.31, 0, pan)
        break
      case 'tile_crack':
        this.chime(960 + weight * 180, 0.24, 0.026, 0, pan, 'sine')
        this.scrape(2090, 0.12, 0.08)
        break
      case 'wrap':
      case 'snowball_push':
        this.sound('snow_fan', 0.44, 0.86, 0, 0.06, 0.41, pan)
        this.scrape([232, 96], 0.38, 0.38)
        break
      case 'snowball_save':
      case 'break_free':
      case 'rope_rescue':
        this.scrape([483, 2305], 0.37, 0.34, 0, pan)
        this.sound('snow_glove', 0.48, 0.88, 0, 0.08, 0.48, -pan)
        this.sound('laugh_tease', 0.41, 1.08, 0.14, 0, 0.74, pan)
        if (event === 'rope_rescue') this.note(69, 0.23, 0.2, 'pluck', -pan)
        break
      case 'bell_ring':
        this.duckBacking(0.66, 0.5)
        this.chime(523.25, 1.35, 0.13 * weight, 0, pan, 'sine')
        this.chime(1046.5, 0.9, 0.07 * weight, 0, pan, 'triangle')
        this.chime(1568, 0.65, 0.045 * weight, 0.01, pan, 'sine')
        break
      case 'ice_chime': {
        // D-major pentatonic crystal chime (D5, E5, F#5, A5, B5, D6)
        const scale = [587.33, 659.25, 739.99, 880, 987.77, 1174.66]
        const note = scale[Math.max(0, Math.min(scale.length - 1, Math.round(weight)))]
        this.chime(note, 1.15, 0.11, 0, pan, 'sine')
        this.chime(note * 2, 0.55, 0.045, 0.015, pan, 'triangle')
        break
      }
      case 'high_five':
        this.sound('snow_glove', 0.65, 1.15, 0, 0.12, 0.4, pan)
        this.chime(739.99, 0.45, 0.09, 0.02, -0.25, 'sine')
        this.chime(1174.66, 0.65, 0.09, 0.09, 0.25, 'triangle')
        break
      case 'zone_lit':
        this.duckBacking(0.58, 0.9)
        ;[587.33, 739.99, 880, 1174.66].forEach((f, i) =>
          this.chime(f, 1.35, 0.095, i * 0.085, (i - 1.5) * 0.22, i % 2 ? 'sine' : 'triangle')
        )
        this.sound('laugh_warm', 0.65, 1.02, 0.18)
        break
      case 'festival':
        this.duckBacking(0.45, 1.6)
        ;[293.66, 440, 587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) =>
          this.chime(f, 2.2, 0.1, i * 0.11, Math.sin(i) * 0.45, i % 2 ? 'sine' : 'triangle')
        )
        this.sound('laugh_warm', 0.8, 1, 0.35)
        break
      case 'snowball_throw':
        this.scrape([760, 2150], 0.16, 0.3, 0, pan, this.out)
        break
      case 'snowball_hit':
        this.sound('snow_glove', 0.68, 1.08, 0, 0.14, 0.45, pan)
        this.scrape([480, 140], 0.19, 0.35, 0, pan, this.out)
        break
      case 'chuckle':
        this.duckBacking(0.48, 0.62)
        this.sound('laugh_tease', 0.7, 1.1, 0.04, 0, 0.94, pan)
        break
      case 'train':
        this.action('relay_flight', run)
        break
      default:
        this.action(event, run, pan > 0 ? run.orange : run.blue)
    }
  }
  action(event: Change, run: Run, actor = run.blue) {
    if (!this.live) return
    switch (event) {
      case 'relay_blue':
      case 'relay_orange': {
        const side = event === 'relay_blue' ? -0.66 : 0.66
        this.scrape([560, 2120], 0.47, 0.26, 0, side, this.out)
        this.scrape([2020, 590], 0.32, 0.17, 0.14, -side, this.out)
        break
      }
      case 'train_mist':
      case 'relay_flight': {
        // A passing steam whistle ahead of the existing midair shout.
        const ac = this.ac!
        const start = ac.currentTime
        const through = event === 'train_mist'
        if (through) {
          this.note(69, 0.21, 0.01, 'bow', 0.36, 0.71)
          this.note(57, 0.16, 0, 'horn', -0.15, 0.8)
        }
        for (const tone of through ? [440, 659] : [352, 444, 527]) {
          const pipe = ac.createOscillator(),
            volume = ac.createGain()
          pipe.frequency.setValueAtTime(tone, start)
          pipe.frequency.exponentialRampToValueAtTime(tone * 0.85, start + 0.74)
          volume.gain.setValueAtTime(0, start)
          volume.gain.linearRampToValueAtTime(0.044, start + 0.1)
          volume.gain.exponentialRampToValueAtTime(0.0002, start + 0.89)
          pipe.connect(volume).connect(this.out)
          this.trackEffect(pipe)
          this.trackEffect(pipe)
          pipe.start(start)
          pipe.stop(start + 0.9)
        }
        this.scrape(1730, 0.85, 0.26)
        break
      }
      case 'salute_blue':
      case 'salute_orange': {
        // Two short pole swishes, on opposite sides, audible even over the creek.
        const blue = event === 'salute_blue'
        const side = blue ? run.salute.blue.side : run.salute.orange.side
        this.scrape(blue ? [1620, 590] : [840, 2210], 0.27, 0.17, 0, -0.54 * side, this.out)
        break
      }
      case 'snow_edge':
        this.sound('snow_edge', 0.57, run.index === 0 ? 1 : 0.94, 0, 0, undefined, -0.55 * run.prank.side)
        break
      case 'echo_hit':
        this.sound('snow_glove', 0.79, 1, 0, 0.17, 0.42)
        break
      case 'spray': {
        if (run.mirror) {
          const side = run.prank.fanSide * 0.68
          this.sound('snow_fan', Math.abs(run.gap) > 10 ? 0.09 : 0.55, 1, 0, 0, undefined, {
            from: -side,
            to: side,
            seconds: 0.32
          })
          break
        }
        if (run.index < 2 || run.prank.manual) return this.snowFan(run)
        const side = run.prank.fanSide
        const weight = run.index === 2 ? 0.64 : 1
        this.scrape(950, 0.29, 0.18 * weight, 0, -0.54 * side)
        if (run.prank.result !== 'far')
          this.sound('snow_fan', 0.29 * weight, 1.35, 0, 0, undefined, 0.5 * side)
        break
      }
      case 'water_sync':
        this.scrape([980, 3900], 0.36, 0.14, 0, -0.56)
        this.scrape([1440, 4700], 0.39, 0.14, 0.07, 0.56)
        this.sound('laugh_warm', 0.33, 0.97, 0.13, 0, 0.94)
        break
      case 'chuckle':
        if (run.index < 2) {
          this.duckBacking(0.36, 0.62)
          // Place Xiaoman to the side, but keep Chuan's answering laugh up close.
          const pan = clamp((run.orange.x - run.blue.x) * 0.14, -0.48, 0.48)
          if (run.index === 0) this.sound('laugh_kid', 0.64, 1.05, 0, 0.89, 0.93, pan)
          else if (run.prank.result === 'counter') this.sound('laugh_warm', 0.8, 0.96, 0, 0, 1.02)
          else this.sound('laugh_tease', 0.87, 1.14, 0, 0, 0.94, pan)
          break
        }
        this.sound(
          run.index === 2 ? 'laugh_warm' : 'laugh_kid',
          run.index === 2 ? 0.098 : 0.151,
          1.03,
          0,
          0,
          0.73
        )
        if (run.index === 2) this.sound('laugh_tease', 0.068, 0.88, 0.19, 0.1, 0.53)
        break
      case 'pursue': {
        const side = Math.sign(run.orange.x - run.blue.x)
        this.sound('laugh_tease', 0.196, 0.94, 0, 0.02, 0.81)
        this.scrape(390, 0.22, 0.31, 0.11, side * 0.66)
        this.scrape(640, 0.24, 0.3, 0.39, side * 0.55)
        this.note(62, 0.24, 0.23, 'cello', -0.22)
        this.note(69, 0.214, 0.275, 'bow', 0.37)
        break
      }
      case 'ice': {
        // The continuous runner sound still changes under a landing or a quick re-entry.
        const t = this.ac!.currentTime
        if (t < this.nextIce || run.blue.landing > 0.5) break
        this.nextIce = t + 0.3
        if (run.index === 2) {
          // The lit patch in the last bend is shallow water.
          this.scrape(480, 0.38, 0.21)
          this.scrape([1790, 820], 0.36, 0.14, 0.023)
        } else this.scrape([1340, 3060], 0.28, 0.153)
        break
      }
      case 'block':
        this.scrape(676, 0.37, 0.134)
        this.scrape(1385, 0.34, 0.129, 0.044)
        break
      case 'draft':
        this.scrape(380, 0.42, 0.111)
        this.scrape(2146, 0.46, 0.059, 0.13)
        break
      case 'pass':
        this.scrape(1382, 0.54, 0.184)
        this.scrape(452, 0.48, 0.144, 0.052)
        break
      case 'near':
        this.flyBy(run.nearSide)
        break
      case 'carve':
        this.scrape([1940, 520], 0.29, 0.205, 0, -0.36 * Math.sign(run.blue.lean))
        break
      case 'stomp':
        this.sound('timpani', 0.3, 0.78)
        this.scrape(185, 0.47, 0.39)
        this.scrape([450, 1750], 0.44, 0.16, 0.044)
        break
      case 'launch':
        if (actor.airDuration >= 1.1) this.sound('ski_air', 0.28, 1.1 / Math.min(1.6, actor.airDuration))
        this.scrape(988, 0.25, 0.19)
        this.scrape(367, 0.65, 0.169, 0.085)
        break
      case 'land': {
        // Stomp follows land on the same physics frame. Play the touchdown only once.
        const cliff = cliffs[run.index].some((lip) => lip.s === actor.launchS)
        const weight = (cliff ? 0.82 : 0.52) * (actor.stomp ? 1 : 0.65)
        const rate = (cliff ? 1.08 : 1.26) - 0.2 * smooth(actor.speed, 18, 43)
        this.sound('ski_landing', weight, rate)
        if (actor.stomp) break
        this.scrape(159, 0.365, 0.386)
        this.scrape(629, 0.55, 0.13, 0.035)
        break
      }
      case 'shatter':
        this.sound('snap_rope', 0.28, 0.82)
        this.scrape(260, 0.72, 0.417)
        this.scrape(1391, 0.553, 0.168, 0.071)
        this.scrape(222, 0.48, 0.145, 0.16)
        break
      case 'dodge':
        this.scrape(930, 0.358, 0.083)
        break
      case 'brush':
        this.scrape(167, 0.42, 0.364)
        this.scrape(988, 0.737, 0.254)
        break
      case 'paired':
        this.note(74, 0.142, 0.035, 'pluck', 0.21)
        this.note(81, 0.124, 0.119, 'pluck', -0.23)
        break
    }
  }
  brake() {
    this.scrape(1727, 0.73, 0.192)
    this.sound('laugh_tease', 0.16, 1.09)
  }
  private lastGripFrame = 0
  reach() {
    this.lastGripFrame = 0
    this.woodIndex = 0
    this.breathIndex = 0
    this.nextBreath = 0
  }
  private contactFoley(run: Run) {
    const f = run.gripFrame
    const hit = (mark: number) => this.lastGripFrame < mark && f >= mark
    if (run.chasePhase === 'grabbing') {
      if (hit(g.caught)) {
        this.sound('brass_grab', 0.82)
        this.nextWood = this.ac!.currentTime + 0.22
        this.clink(746, 0.088, 0.035)
        this.scrape(128, 0.49, 0.32)
      }
      if (hit(g.brake)) {
        this.scrape(1624, 0.66, 0.154)
        this.scrape(564, 0.92, 0.217, 0.08)
      }
      if (hit(g.edge)) this.scrape(1130, 1.2, 0.258)
      if (hit(g.pine)) this.scrape(147, 0.5, 0.18)
      if (hit(g.eyes)) this.sound('soft73', 0.136, 0.944)
      if (f >= g.caught && f < g.unclasp) this.grabTension(run.tension)
    }
    if (hit(g.unclasp) && f < g.empty) this.clink(490, 0.149, 0.03)
    if (hit(g.rim) && f < g.empty) this.scrape(345, 0.28, 0.32)
    if (hit(g.empty)) this.tearAway(run.torn)
    this.lastGripFrame = f
  }
  private grabTension(tension: number) {
    if (!this.live) return
    const ac = this.ac!,
      t = ac.currentTime
    if (t >= this.nextBreath) {
      // Separate real inhalations, shortened by his increasing effort.
      const i = [1, 2, 0, 1, 0, 2][this.breathIndex++ % 6]
      this.sound(
        'breath',
        [0.345, 0.485, 0.638][i] * (1 + 0.29 * tension),
        0.82 + 0.19 * tension,
        0,
        [0, 1.08, 2.09][i],
        0.81
      )
      this.nextBreath = t + 1.17 - 0.42 * tension
    }
    if (t >= this.nextWood) {
      const wood = ['wood_flex1', 'creak_grip', 'wood_flex2'][this.woodIndex++ % 3]
      this.sound(wood, 0.21 + 0.18 * tension, 0.79 + tension * 0.34)
      this.nextWood = t + 1.23 - 0.38 * tension
    }
    if (t < this.nextBeat) return
    for (const off of [0, 0.151]) {
      const pulse = ac.createOscillator(),
        volume = ac.createGain(),
        at = t + off
      pulse.frequency.setValueAtTime(104, at)
      pulse.frequency.exponentialRampToValueAtTime(48, at + 0.136)
      const strength = (0.067 + 0.164 * tension) * (off ? 0.57 : 1)
      volume.gain.setValueAtTime(0, at)
      volume.gain.linearRampToValueAtTime(strength, at + 0.017)
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.198)
      pulse.connect(volume).connect(this.out)
      pulse.start(at)
      pulse.stop(at + 0.2)
    }
    this.nextBeat = t + 0.836 - 0.485 * tension
  }
  tearAway(torn: boolean) {
    this.sound('timpani', torn ? 0.35 : 0.25, 0.87)
    this.sound('snap_rope', torn ? 0.396 : 0.233, 0.75)
    this.scrape(2460, 0.482, torn ? 0.426 : 0.238)
    this.scrape(556, 0.84, 0.45, 0.083)
    this.scrape(191, 1.16, torn ? 0.63 : 0.34, 0.18)
  }
  nudge() {
    this.scrape(1050, 0.28, 0.13, 0.22, 0.34)
    this.sound('laugh_kid', 0.078, 1.04, 0.32, 0.08, 0.36)
  }
  kickOff() {
    this.scrape(229, 0.24, 0.46)
    this.scrape(928, 0.115, 0.296, 0.028)
    this.clink(695, 0.085, 0.04)
  }
  insert(event: string) {
    this.scrape(798, 0.83, 0.237)
    if (event === 'cutin_old') this.sound('laugh_warm', 0.093, 0.94, 0.63, 0.24)
    if (event === 'cutin_youth') this.sound('laugh_tease', 0.19, 1.16, 0.27)
    if (event === 'cutin_kid') this.sound('laugh_kid', 0.206, 1.06, 0.14)
  }
  burst() {
    this.cue = 'burst'
    if (!this.live) return
    const t = this.ac!.currentTime
    this.song.gain.setTargetAtTime(0.96, t, 0.008)
    this.note(38, 0.22, 0, 'bass')
    this.note(57, 0.17, 0.02, 'horn')
    this.note(74, 0.21, 0.01, 'bow')
    for (const [j, pitch] of [50, 57, 66, 69, 74, 78, 86].entries()) this.note(pitch, 0.149, j * 0.013)
    this.sound('laugh_kid', 0.046, 1.07, 0, 1.04, 0.87)
  }
  hardCut() {
    this.stopSpeech()
    this.cue = 'hush'
    if (!this.ac) return
    const t = this.ac.currentTime,
      off = t + 0.008,
      back = off + timing.silence
    this.started = t
    this.beat = 0
    // A gate AFTER dynamics and all parallel sends cuts even the convolution tail.
    const gate = this.master.gain
    gate.cancelScheduledValues(t)
    gate.setValueAtTime(1, t)
    gate.linearRampToValueAtTime(0, off)
    gate.setValueAtTime(0, back)
    gate.linearRampToValueAtTime(1, back + 0.59)
    for (const bus of [this.song, this.air, this.carve]) {
      bus.gain.cancelScheduledValues(t)
      bus.gain.setValueAtTime(0, off)
    }
    this.rumble.frequency.setValueAtTime(208, off)
    this.air.gain.setTargetAtTime(0.067, back, 0.42)
    this.air.gain.setTargetAtTime(0.024, t + timing.sob - 0.16, 0.12)
    this.air.gain.setTargetAtTime(0.062, t + timing.sob + 2.23, 0.64)
  }
  tick(run?: Run, silenceTime = 0, listener?: Skier) {
    if (!this.live || this.paused) return
    // The first gesture can open the partner dialog. Don't queue a cover
    // chord on a frozen clock before the browser grants audio playback.
    if (this.cue === 'cover' && this.ac!.state === 'suspended') return
    const t = this.ac!.currentTime,
      age = t - this.started
    if (this.cue === 'partners' && !this.duetReady) return
    if (this.cue === 'dawn') {
      // Leave the clearing quiet until the first push on the skis.
      const wind = Math.sin(age * 0.58) + 0.48 * Math.sin(age * 1.07)
      this.air.gain.setTargetAtTime(0.066 + 0.021 * wind, t, 0.62)
      this.rumble.frequency.setTargetAtTime(242 + 66 * wind, t, 0.75)
      return
    }
    if (this.cue === 'lift') {
      this.air.gain.setTargetAtTime(0.112 + 0.037 * Math.sin(age * 1.14), t, 0.43)
      this.rumble.frequency.setTargetAtTime(350 + 125 * Math.sin(age * 0.78), t, 0.65)
      return
    }
    // Transitions have no active skier. Wait for the first frame on snow.
    if (!run && (this.cue === 'zen' || this.cue === 'downhill')) return
    if (this.cue === 'zen' && run) this.winterWind(run, t)
    if (this.cue === 'hush') {
      const next = coda[this.beat]
      if (next && silenceTime >= timing.coda + next[0]) {
        this.song.gain.setTargetAtTime(0.89, t, 0.054)
        this.note(next[1], next[2], 0.06, 'soft')
        this.beat++
      }
      return
    }
    if (this.cue === 'burst' || this.cue === 'white' || this.cue === 'stunned' || this.cue === 'vision')
      return
    if (run && this.cue !== 'zen') {
      // On a received trail the guest wears orange. The edges must go
      // quiet on their own takeoff, not the sender's recorded jump.
      const me = listener ?? run.blue
      const other = me === run.blue ? run.orange : run.blue
      if (this.cue === 'downhill')
        this.song.gain.setTargetAtTime(0.52 + 0.7 * smooth(me.speed, 0.6, 7), t, 0.38)
      const force = clamp(me.speed / 25, 0, 1.23),
        lean = Math.abs(me.lean)
      const touch = run.tension + run.brace * 0.95
      const tier = run.flow.tier
      const air = me.elevated ? 0 : smooth(me.lift, 0.04, 0.6)
      const airborne = me.airDuration > 0
      const surface = airborne ? 0 : run.ice
      const ice = run.index === 2 ? 0 : surface
      const fast = surface + run.draft
      const tuck = run.racing && !airborne ? me.tuck * smooth(force, 0.3, 0.85) : 0
      // A clean exit and a tucked landing share a brief rush, even when both boosts overlap.
      const rush = Math.max(smooth(me.stomp, 0.96, 1.6), smooth(run.carveBoost, 0.32, 0.9))
      const beside =
        run.racing || run.last
          ? (1 - smooth(Math.abs(run.gap), 1, 4)) * (1 - smooth(Math.abs(other.x - me.x), 2.5, 6))
          : 0
      this.sides.pan.setTargetAtTime(-me.lean * 0.46 + beside * 0.36 * Math.sign(other.x - me.x), t, 0.091)
      // Ease the edge out at takeoff. Open fast enough to hear the impact on the first ground frame.
      this.snowContact.gain.setTargetAtTime(airborne ? 0 : 1, t, airborne ? 0.019 : 0.004)
      this.carve.gain.setTargetAtTime(
        force *
          (0.026 +
            0.056 * lean +
            touch * 0.062 +
            0.021 * fast +
            0.034 * ice +
            0.019 * run.powder +
            0.027 * beside +
            0.05 * run.carveLoad +
            0.026 * me.stomp),
        t,
        0.035
      )
      // A loaded edge sings more narrowly. Snow stays broad and duller than hard ice.
      this.edge.Q.setTargetAtTime(0.54 + 0.92 * ice + 0.5 * run.carveLoad, t, 0.045)
      this.edge.frequency.setTargetAtTime(
        854 +
          750 * lean +
          170 * Math.sin(age * 6.27) +
          860 * fast +
          640 * ice +
          470 * run.carveLoad +
          (tier >= 2 ? 720 : 0) -
          326 * run.powder,
        t,
        0.058
      )
      this.air.gain.setTargetAtTime(
        0.041 +
          force * 0.106 +
          (run.chase ? 0.093 : 0) +
          touch * 0.059 +
          0.029 * fast +
          0.02 * tuck +
          0.054 * rush +
          0.078 * air -
          0.117 * run.flightHold +
          0.038 * run.dive +
          0.04 * run.nearMiss +
          (tier === 3 ? 0.04 : 0),
        t,
        rush ? 0.055 : 0.127
      )
      this.rumble.frequency.setTargetAtTime(
        191 +
          force * 221 +
          touch * 227 +
          Math.sin(age * 2.1) * 48 +
          144 * fast +
          128 * tuck +
          251 * rush +
          796 * air -
          724 * run.flightHold +
          149 * run.dive -
          (tier === 3 ? 173 : 0),
        t,
        0.11
      )
      if (run.chase && run.gripFrame > 0) this.contactFoley(run)
      if (run.chase && t >= this.nextRasp) {
        this.scrape(216, 0.275, 0.205 - 0.006 * clamp(run.gap, 0, 18))
        this.scrape(803, 0.18, 0.044, 0.056)
        this.nextRasp = t + 0.242 + this.rnd() * 0.202
      }
      if (run.racing) this.ensemble.gain.setTargetAtTime(1 + 0.54 * air, t, 0.14)
      if (run.last)
        this.ensemble.gain.setTargetAtTime(
          (0.55 + 0.71 * run.closeness) * (0.73 + 0.39 * run.fraction + 0.32 * air),
          t,
          0.217
        )
    }
    if (t + 0.062 < this.next) return
    const delay = Math.max(0, this.next - t)
    let step: number
    switch (this.cue) {
      case 'partners':
      case 'zen':
      case 'downhill':
        step = this.duet(this.cue, delay, run, listener)
        break
      case 'snow':
        step = this.elegy(delay)
        break
      case 'loose':
      case 'resolve':
      case 'chase':
        step = this.pursue(delay, run)
        break
      case 'return':
        step = this.flight(delay, run)
        break
      default:
        step = this.challenge(delay, run?.flow.tier)
    }
    this.beat++
    this.next = Math.max(this.next, t - 0.055) + step
  }

  private winterWind(run: Run, t: number) {
    const f = run.blue
    const effort = clamp(0.66 * f.tuck + 0.33 * Math.abs(f.lean) + 0.31 * smooth(f.lift, 1, 6), 0, 1)
    this.air.gain.setTargetAtTime(0.032 + effort * 0.089, t, 0.3)
    this.sides.pan.setTargetAtTime(-0.23 * f.lean, t, 0.16)
    this.rumble.frequency.setTargetAtTime(216 + 414 * effort, t, 0.24)
    this.snowContact.gain.setTargetAtTime(f.airDuration ? 0 : smooth(f.speed, 0, 8), t, 0.03)
    this.carve.gain.setTargetAtTime(0.024 + 0.043 * effort + 0.021 * run.ice, t, 0.066)
    this.edge.frequency.setTargetAtTime(762 + effort * 920 + run.ice * 740, t, 0.12)
    this.song.gain.setTargetAtTime(0.94, t, 0.36)
  }

  private duet(cue: SnowCue, delay: number, run?: Run, listener = run?.blue) {
    const menu = cue === 'partners'
    const downhill = cue === 'downhill'
    const pulse = this.beat % 8
    const bar = Math.floor(this.beat / 8) + (menu ? 0 : downhill ? 12 : 4)
    const [bass, middle, top, breaths] = snowSong[bar % snowSong.length]
    const speed = listener?.speed ?? 0
    const glide = smooth(speed, 1, 12)
    const fast = smooth(speed, 16, 29)
    const together = run ? run.closeness * (1 - smooth(Math.abs(run.blue.x - run.orange.x), 4, 11)) : 0
    const step = (menu ? 0.37 : downhill ? 0.29 : 0.39) - 0.043 * fast
    const drive = menu ? 0.88 : 0.54 + 0.46 * glide
    const answer = bar % 2 === 1
    // Thumb on the downbeat, two fingers slightly apart on the offbeat.
    if (pulse === 0) this.note(bass, 0.21 * drive, delay, 'nylon', -0.18, step * 4.9)
    if (menu && pulse === 0 && !answer) this.note(top, 0.147, delay + 0.033, 'nylon', -0.12, step * 3.6)
    if (pulse === 2 || (glide && pulse === 5)) {
      this.note(middle, 0.145 * drive, delay, 'nylon', -0.28, step * 2.6)
      this.note(top, 0.135 * drive, delay + 0.026, 'nylon', -0.15, step * 2.4)
    }
    if (pulse === 4 && glide) this.note(bass + 7, 0.14 * glide, delay, 'nylon', -0.17, step * 2.5)
    if (pulse === 7 && (menu || glide) && (!answer || !breaths.length))
      this.note(top, 0.105 * drive, delay, 'nylon', -0.21, step * 1.6)
    if (glide && (downhill || fast > 0.45)) {
      if (pulse === 1 && !answer) this.note(middle, 0.09 * glide, delay, 'nylon', -0.09, step * 1.42)
      if (pulse === 6 && answer && !breaths.some(([at]) => at >= 6))
        this.note(middle + 12, 0.078 * glide, delay + 0.018, 'nylon', -0.06, step * 1.6)
    }
    // The other skier answers from the right. Stop to leave just the guitar.
    for (const [at, pitch, span] of breaths) {
      if (at !== pulse || (!menu && !glide)) continue
      const level = menu ? 0.155 : (0.125 + 0.078 * together) * glide
      this.note(pitch, level, delay + 0.012, 'flute', 0.23, step * span)
    }
    return step
  }

  private gliding(tier: number, delay: number, pulse: number, third: number, fifth: number, beat: number) {
    if (tier && (pulse === 1 || pulse === 4))
      this.note((pulse === 1 ? fifth : third) + 24, 0.16, delay, 'pluck', pulse === 1 ? 0.5 : -0.5)
    if (tier >= 2 && !pulse) this.note(third + 24, 0.22, delay, 'bow', 0.34, beat * 5.9)
    if (tier === 3 && pulse === 3) {
      this.note(fifth, 0.17, delay, 'horn', -0.28, beat * 3.1)
      this.note(fifth + 12, 0.11, delay, 'bow', 0.24, beat * 3)
    }
  }

  private challenge(delay: number, tier = 0) {
    const race = this.cue === 'slope'
    const age = race ? this.age : 0
    const pulse = this.beat % 6
    const [bass, fifth, third, a, b, c, d] = theme[Math.floor(this.beat / 6) % theme.length]
    const melody = [a, -1, b, c, -1, d][pulse]
    const interval = race ? [0.251, 0.212, 0.281][age] : this.cue === 'victory' ? 0.383 : 0.327
    if (race) this.gliding(tier, delay, pulse, third, fifth, interval)
    if (pulse === 0) {
      this.note(bass, 0.23, delay, 'piano', -0.26)
      if (race)
        this.note(bass, 0.123 + 0.025 * age, delay, age === 0 ? 'spic' : 'cello', -0.33, interval * 5.7)
      if (age === 2) {
        this.note(bass - 12, 0.083, delay, 'bass', -0.06, interval * 6.3)
        this.note(a, 0.072, delay + 0.045, 'bow', 0.38, interval * 6.1)
      }
    }
    if (pulse === 3 || pulse === 2 || pulse === 5) {
      this.note(pulse === 3 ? third : fifth, 0.124, delay + 0.011, 'piano', -0.2, 1.35)
    }
    if (race && (pulse === 0 || pulse === 3 || (age === 1 && pulse === 5))) {
      this.note(third + 12, 0.137, delay + 0.035, 'pluck', 0.3)
      if (age === 1) this.note(fifth, 0.172, delay, 'spic', -0.27)
    }
    if (melody >= 0) {
      this.note(melody, pulse === 0 ? 0.255 : 0.194, delay + 0.017, 'piano', 0.169)
      if (pulse === 0 && this.cue !== 'victory') this.note(melody + 12, 0.075, delay + 0.033, 'piano', 0.42)
    }
    return interval * (pulse === 5 ? 1.095 : pulse === 0 ? 1.044 : 0.966)
  }

  // Sustained, overlapping bows. The third chord hangs over the hitch insert.
  private elegy(delay: number) {
    const bar = this.beat % processionChords.length
    const [root, low, mid, high] = processionChords[bar]
    const span = [2.33, 2.11, 2.54, 2.46][bar]
    this.note(root, 0.095, delay, 'bass', -0.07, span + 0.42)
    this.note(low, 0.158, delay + 0.034, 'cello', -0.29, span + 0.32)
    this.note(mid, 0.086, delay + 0.24, 'cello', 0.24, span)
    this.note(high, 0.049, delay + 0.39, 'bow', 0.39, span - 0.18)
    return span
  }

  // The pin breaks the suspended chord. The waiting figure remains playable
  // indefinitely, then the runner's actual effort takes over the tempo.
  private pursue(delay: number, run?: Run) {
    const loose = this.cue === 'loose',
      ready = this.cue === 'resolve'
    const chasing = run?.chase && !ready && !loose
    const charge = chasing ? smooth(run.elapsed, 0, 6.2) : 0
    const pull = chasing ? Math.max(smooth(run.grabTime, 0, 6), run.tension) : 0
    const interval = loose ? 0.414 : ready ? 0.251 : 0.232 - 0.052 * charge - 0.048 * pull
    const i = this.beat % 8
    const chord = pursuitChords[Math.floor(this.beat / 8) % pursuitChords.length]
    const [root, low, fifth, top] = chord
    const force = loose ? 0.47 : ready ? 0.8 : 1 + 0.224 * charge + 0.217 * pull
    if (i === 0 || i === 4) {
      this.note(root, 0.16 * force, delay, 'bass', -0.12, interval * 4.9)
      this.note(low, 0.114 * force, delay + 0.02, 'trem', -0.28, interval * 4.6)
      if (i === 0 || charge > 0.32)
        this.sound('timpani', (i === 0 ? 0.222 : 0.128) * force, 0.98 + 0.06 * charge, delay)
    }
    if (i === 0) {
      this.note(top, 0.124 * force, delay + 0.055, 'cello', 0.29, interval * 8.2)
      if (!loose) this.note(top + 12, 0.081 * force, delay + 0.04, 'bow', 0.45, interval * 6.8)
    }
    if (!loose || i === 0 || i === 3 || i === 6) {
      const note = [low, fifth, low, top, low, fifth, low + 12, fifth][i]
      this.note(
        note,
        force * (i % 3 === 0 ? 0.284 : 0.17),
        delay,
        'spic',
        i % 2 ? 0.29 : -0.36,
        interval * 1.9
      )
    }
    if (!loose && (i === 0 || i === 3 || i === 6)) {
      this.note(low, 0.175 * force, delay, 'piano', -0.19, 0.57)
      if (charge > 0.5) this.note(fifth + 12, 0.085 * force, delay, 'trem', 0.23, interval * 3.2)
    }
    return interval
  }

  private flight(delay: number, run?: Run) {
    const near = run?.closeness ?? 0
    const progress = run?.fraction ?? 0
    const i = this.beat % 8
    const [root, fifth, third, a, b, c] = flightChords[Math.floor(this.beat / 8) % flightChords.length]
    const interval = 0.252 - 0.036 * progress - 0.014 * near
    const swell = 0.62 + 0.24 * near + 0.31 * progress
    this.gliding(run?.flow.tier ?? 0, delay, i, third, fifth, interval)
    if (i === 0) {
      this.note(root, 0.19, delay, 'piano', -0.22)
      this.note(root - 12, 0.139 * swell, delay, 'bass', -0.09, interval * 8.8)
      this.note(root, 0.177 * swell, delay + 0.023, 'cello', -0.34, interval * 8.35)
      this.note(third, 0.134 * swell, delay + 0.043, 'horn', 0.18, interval * 7.6)
      this.note(fifth + 12, 0.118 * swell, delay + 0.061, 'bow', -0.51, interval * 8.2)
      this.sound('timpani', 0.145 * swell, 0.97, delay)
    }
    if (i === 0 || i === 3 || i === 5) {
      const lead = i === 0 ? a : i === 3 ? b : c
      this.note(lead, 0.195 * swell, delay, 'bow', 0.39, interval * (i === 3 ? 2.55 : 3.59))
      this.note(lead - 12, 0.124 * swell, delay + 0.038, 'cello', -0.27, interval * 3.3)
      if (progress > 0.48) this.note(lead + 12, 0.088 * swell, delay + 0.025, 'bow', -0.22, interval * 3.4)
    }
    if (i === 4) this.note(root + 12, 0.13 * swell, delay, 'horn', -0.24, interval * 4.8)
    const pulse = [root, fifth, third, fifth + 12, root + 12, fifth, third, fifth + 12][i]
    this.note(pulse, 0.125 * swell, delay, 'spic', -0.31, interval * 1.86)
    if (i % 2 === 0 || i === 7) this.note(pulse + 12, 0.142 * swell, delay + 0.028, 'piano', 0.26)
    return interval
  }
}

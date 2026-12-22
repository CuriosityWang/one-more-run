import { clamp, random, smooth } from './course'
import type { Change, Run } from './race'

import { timing } from './story'
import { funeral } from './funeral'
type Cue = 'cover' | 'slope' | 'win' | 'snow' | 'chase' | 'vision' | 'return' | 'victory' | 'burst' | 'hush'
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
const coda = [
  [0, 66, 0.17],
  [1.24, 69, 0.144],
  [2.81, 71, 0.134],
  [5.35, 62, 0.107]
]
type Part = 'felt' | 'bow' | 'tine'
type Instrument = 'piano' | 'soft' | 'cello' | 'bow' | 'pluck'
export class Score {
  enabled = true
  private ac?: AudioContext
  private out!: GainNode
  private song!: GainNode
  private hall!: ConvolverNode
  private noise!: AudioBuffer
  private air!: GainNode
  private carve!: GainNode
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
  private nextBeat = 0
  private nextWood = 0
  private nextRasp = 0
  private sobbed = false
  private get live() {
    return !!this.ac && this.enabled
  }
  unlock() {
    if (!this.enabled) return
    if (this.ac) {
      if (this.ac.state === 'suspended') void this.ac.resume()
      return
    }
    const ac = (this.ac = new AudioContext())
    const compressor = ac.createDynamicsCompressor()
    compressor.threshold.value = -16
    compressor.ratio.value = 3
    this.out = ac.createGain()
    this.out.gain.value = 0.76
    this.master = ac.createGain()
    this.out.connect(compressor).connect(this.master).connect(ac.destination)
    this.song = ac.createGain()
    this.song.connect(this.out)
    this.ensemble = ac.createGain()
    this.ensemble.connect(this.song)
    for (const [path, url] of Object.entries(files)) {
      const name = path.slice(path.lastIndexOf('/') + 1, -4)
      void fetch(url)
        .then((response) => response.arrayBuffer())
        .then((bytes) => ac.decodeAudioData(bytes))
        .then((buffer) => this.samples.set(name, buffer))
        .catch((error) => console.warn('采样解码失败，将使用合成音', name, error))
    }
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
      s.connect(f).connect(g).connect(this.out)
      s.start(0, this.rnd() * 2)
      return { g, f }
    }
    const wind = layer(280, 'lowpass'),
      ice = layer(1450, 'bandpass')
    this.sides = ac.createStereoPanner()
    ice.g.disconnect()
    ice.g.connect(this.sides).connect(this.out)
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
  private note(key: number, volume: number, delay = 0, part: Instrument = 'piano', pan = 0) {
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
    const sustained = part === 'cello' || part === 'bow'
    if (recorded) {
      s.buffer = recorded
      s.playbackRate.value = 2 ** (closest / 12)
      const span = sustained
        ? Math.min(1.98, s.buffer.duration / s.playbackRate.value)
        : s.buffer.duration / s.playbackRate.value
      const velocity = volume * (0.932 + this.rnd() * 0.138)
      v.gain.setValueAtTime(velocity, start)
      v.gain.setValueAtTime(velocity, start + span * (sustained ? 0.61 : 0.56))
      v.gain.exponentialRampToValueAtTime(0.00001, start + span)
    } else {
      s.buffer = this.key(key, sustained ? 'bow' : part === 'pluck' ? 'tine' : 'felt')
      v.gain.value = volume * 0.79
    }
    p.pan.value = pan
    s.connect(v).connect(p)
    p.connect(sustained ? this.ensemble : this.song)
    p.connect(this.hall)
    s.start(start)
  }
  private sound(name: string, volume: number, rate = 1, delay = 0, offset = 0) {
    if (!this.live) return
    const sample = this.samples.get(name)
    if (!sample) {
      if (name === 'sob_quiet') {
        this.scrape(440, 0.41, 0.051, delay)
        this.scrape(680, 0.67, 0.044, delay + 0.33)
      }
      return
    }
    const ac = this.ac!,
      voice = ac.createBufferSource(),
      g = ac.createGain()
    voice.buffer = sample
    voice.playbackRate.value = rate
    g.gain.value = volume
    voice.connect(g).connect(this.out)
    voice.start(ac.currentTime + delay, offset)
  }
  private scrape(hz: number, seconds: number, peak: number, delay = 0) {
    if (!this.live) return
    const ac = this.ac!,
      s = ac.createBufferSource(),
      v = ac.createGain(),
      f = ac.createBiquadFilter()
    s.buffer = this.noise
    f.type = 'bandpass'
    f.frequency.value = hz
    f.Q.value = 0.76
    const start = ac.currentTime + delay
    v.gain.setValueAtTime(0, start)
    v.gain.linearRampToValueAtTime(peak, start + 0.012)
    v.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    s.connect(f).connect(v).connect(this.out)
    s.start(start, this.rnd())
    s.stop(start + seconds)
  }
  mute() {
    this.enabled = !this.enabled
    if (this.enabled) this.unlock()
    this.fade()
  }
  pause(value: boolean) {
    this.paused = value
    this.fade()
  }
  private fade() {
    if (!this.ac) return
    this.out.gain.setTargetAtTime(this.enabled && !this.paused ? 0.76 : 0, this.ac.currentTime, 0.024)
    if (!this.paused) this.next = this.ac.currentTime + 0.075
  }
  play(next: Cue, age = 0) {
    this.cue = next
    this.age = age
    if (!this.ac) return
    const t = this.ac.currentTime
    this.started = this.nextBeat = this.nextWood = this.nextRasp = t
    this.next = t + 0.071
    this.beat = next === 'slope' ? age * 12 : 0
    const quiet = next === 'snow' || next === 'chase'
    this.song.gain.setTargetAtTime(quiet ? 0 : next === 'victory' ? 0.68 : 1, t, quiet ? 0.053 : 0.16)
    this.ensemble.gain.setTargetAtTime(next === 'return' ? 0.29 : 0.85, t, 0.12)
    this.carve.gain.setTargetAtTime(0, t, 0.11)
    this.air.gain.setTargetAtTime(next === 'snow' ? 0.062 : quiet ? 0.235 : 0.034, t, 0.14)
    this.rumble.frequency.setTargetAtTime(quiet ? 392 : 205, t, 0.16)
    if (next === 'win') {
      this.sound(
        ['laugh_kid', 'laugh_tease', 'laugh_warm'][age],
        age === 2 ? 0.125 : 0.222,
        [1.01, 1.06, 0.91][age],
        0.12
      )
      this.note(86, 0.12, 0.1, 'pluck', 0.19)
    }
    if (next === 'vision') this.note(74, 0.185, 0, 'soft')
    if (next === 'victory') this.sound('laugh_kid', 0.238, 1.05, 0.03, 0.39)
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
  // All cues use the same clock as the picture, including the metal insert.
  procession(before: number, now: number) {
    if (!this.live) return
    const hit = (mark: number) => before < mark && now >= mark
    const ac = this.ac!,
      t = ac.currentTime
    if (hit(0.084)) this.clink(1330, 0.026)
    if (hit(3.95)) this.scrape(685, 0.79, 0.092)
    if (now >= funeral.tow && now < funeral.crowd) {
      const near = now >= funeral.close && now < funeral.wide
      if (t >= this.nextRasp) {
        this.scrape(109, 0.205, near ? 0.241 : 0.13)
        this.scrape(519, 0.111, near ? 0.089 : 0.046, 0.035)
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
      if (hit(funeral.pin)) {
        this.clink(641, 0.185)
        this.clink(1478, 0.075, 0.104)
        this.scrape(2041, 0.156, 0.293)
        this.scrape(261, 0.44, 0.307, 0.053)
      }
      if (hit(funeral.drop)) {
        this.scrape(1460, 0.29, 0.175)
        this.clink(851, 0.055, 0.011)
      }
      this.carve.gain.setTargetAtTime(0.018 + 0.059 * clamp((now - funeral.wide) / 4, 0, 1), t, 0.16)
    }
    if (hit(funeral.crowd - 0.25)) this.sound('crowd_gasp', 0.305)
    if (hit(funeral.crowd)) {
      this.carve.gain.setTargetAtTime(0, t, 0.16)
      this.scrape(366, 0.53, 0.132)
    }
    if (hit(funeral.skis)) this.scrape(715, 0.309, 0.066)
    if (hit(funeral.resolve)) this.scrape(98, 0.39, 0.215)
  }
  skiDrop() {
    this.scrape(280, 0.483, 0.46)
    this.clink(356, 0.094, 0.075)
    this.scrape(1304, 0.426, 0.189, 0.079)
  }
  buckle() {
    this.clink(884, 0.161)
    this.clink(512, 0.14, 0.055)
    this.scrape(2251, 0.126, 0.257)
  }
  pushOff() {
    this.scrape(238, 0.69, 0.49)
    this.scrape(937, 1.04, 0.34, 0.089)
    this.scrape(490, 0.57, 0.154, 0.29)
  }
  action(event: Change) {
    if (!this.live) return
    switch (event) {
      case 'ice':
        this.scrape(2790, 0.4, 0.089)
        this.scrape(1592, 0.54, 0.065, 0.055)
        break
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
      case 'launch':
        this.scrape(988, 0.25, 0.19)
        this.scrape(367, 0.65, 0.169, 0.085)
        break
      case 'land':
        this.scrape(159, 0.365, 0.386)
        this.scrape(629, 0.55, 0.211, 0.035)
        this.scrape(1303, 0.293, 0.088, 0.15)
        break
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
  grip() {
    this.scrape(570, 0.31, 0.264)
    this.scrape(128, 0.52, 0.45)
  }
  grabTension(tension: number) {
    if (!this.live) return
    const ac = this.ac!,
      t = ac.currentTime
    if (t >= this.nextWood) {
      this.sound('creak_grip', 0.139 + 0.175 * tension, 0.79 + tension * 0.34)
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
    this.sound('snap_rope', torn ? 0.46 : 0.21, 0.7)
    this.scrape(2460, 0.482, torn ? 0.426 : 0.238)
    this.scrape(556, 0.84, 0.45, 0.083)
    this.scrape(191, 1.16, torn ? 0.63 : 0.34, 0.18)
  }
  taunt() {
    this.sound('laugh_tease', 0.289, 0.916)
    this.note(81, 0.112, 0.29, 'pluck')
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
    this.song.gain.setTargetAtTime(1, t, 0.007)
    for (const [j, pitch] of [50, 57, 66, 69, 74, 78, 86].entries()) this.note(pitch, 0.149, j * 0.013)
    this.sound('laugh_kid', 0.3, 1.07, 0, 1.04)
  }
  hardCut() {
    this.cue = 'hush'
    if (!this.ac) return
    const t = this.ac.currentTime,
      off = t + 0.008,
      back = off + timing.silence
    this.started = t
    this.beat = 0
    this.sobbed = false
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
    this.air.gain.setTargetAtTime(0.066, back, 0.49)
  }
  tick(run?: Run) {
    if (!this.live || this.paused) return
    const t = this.ac!.currentTime,
      age = t - this.started
    if (this.cue === 'hush') {
      if (!this.sobbed && age >= timing.sob) {
        this.sobbed = true
        this.sound('sob_quiet', 0.084, 0.97)
      }
      const next = coda[this.beat]
      if (next && age >= timing.coda + next[0]) {
        this.song.gain.setTargetAtTime(0.78, t, 0.054)
        this.note(next[1], next[2], 0.06, 'soft')
        this.beat++
      }
      return
    }
    if (this.cue === 'burst') return
    if (run) {
      const force = clamp(run.blue.speed / 25, 0, 1.23),
        lean = Math.abs(run.blue.lean)
      const touch = run.tension
      const air = smooth(run.blue.lift, 0.04, 0.85)
      const fast = run.ice + run.draft
      this.sides.pan.setTargetAtTime(-run.blue.lean * 0.46, t, 0.091)
      this.carve.gain.setTargetAtTime(
        force * (1 - air) * (0.026 + 0.056 * lean + touch * 0.062 + 0.021 * fast + 0.019 * run.powder),
        t,
        0.05
      )
      this.edge.frequency.setTargetAtTime(
        854 + 996 * lean + 202 * Math.sin(age * 6.27) + 1077 * fast - 326 * run.powder,
        t,
        0.132
      )
      this.air.gain.setTargetAtTime(
        0.041 + force * 0.106 + (run.chase ? 0.093 : 0) + touch * 0.059 + 0.029 * fast + 0.043 * air,
        t,
        0.127
      )
      this.rumble.frequency.setTargetAtTime(
        191 + force * 221 + touch * 227 + Math.sin(age * 2.1) * 48 + 144 * fast + 100 * air,
        t,
        0.11
      )
      if (run.chasePhase === 'grabbing') this.grabTension(touch)
      if (run.chase && t >= this.nextRasp) {
        this.scrape(216, 0.275, 0.205 - 0.006 * clamp(run.gap, 0, 18))
        this.scrape(803, 0.18, 0.044, 0.056)
        this.nextRasp = t + 0.242 + this.rnd() * 0.202
      }
      if (run.last)
        this.ensemble.gain.setTargetAtTime(
          (0.25 + 0.92 * run.closeness) * (0.63 + 0.46 * run.fraction),
          t,
          0.217
        )
    }
    if (this.cue === 'snow' || this.cue === 'chase' || this.cue === 'vision' || t + 0.058 < this.next) return
    const ride = this.cue === 'return',
      slope = this.cue === 'slope',
      calm = this.cue === 'victory'
    const step = this.beat % 6,
      bar = Math.floor(this.beat / 6) % theme.length
    const [bass, fifth, third, a, b, c, d] = theme[bar]
    const delay = Math.max(0, this.next - t)
    const interval = ride ? 0.224 : slope ? [0.251, 0.212, 0.281][this.age] : calm ? 0.383 : 0.327
    const melody = [a, -1, b, c, -1, d][step]
    const energy = ride ? (run?.closeness ?? 1) : 0
    if (step === 0) {
      this.note(bass, 0.212, delay, 'piano', -0.21)
      if (ride || (slope && this.age === 2)) this.note(bass, 0.136, delay, 'cello', -0.24)
      if (ride) {
        this.note(third + 12, 0.118, delay, 'bow', 0.33)
        if (age > 7) this.note(a, 0.118, delay + 0.023, 'bow', -0.1)
        if (age > 16) this.note(fifth + 24, 0.098, delay + 0.054, 'bow', 0.13)
      }
    }
    if (step === 3 || (step === 2 && !calm) || (step === 5 && ride)) {
      this.note(step === 3 ? third : fifth, 0.119, delay + 0.011, 'piano', -0.2)
    }
    if (((slope && this.age === 1) || ride) && (step === 0 || step === 3 || step === 5)) {
      this.note(third + 12, 0.12, delay + 0.035, 'pluck', 0.3)
    }
    if (melody >= 0) {
      this.note(melody, (step === 0 ? 0.24 : 0.184) + energy * 0.056, delay + 0.017, 'piano', 0.169)
      if ((step === 0 && !calm) || (ride && step === 3))
        this.note(melody + 12, 0.069 + 0.091 * energy, delay + 0.031, 'piano', 0.42)
    }
    this.beat++
    this.next = Math.max(this.next, t - 0.07) + interval * (step === 5 ? 1.095 : step === 0 ? 1.044 : 0.966)
  }
}

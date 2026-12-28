import { clamp, mix } from './course.ts'

// Mark the rival's actual line every metre. No physics step can skip a sample.
export class Wake {
  private readonly samples: Float32Array
  constructor(length: number, startX: number) {
    this.samples = new Float32Array(length + 2)
    this.samples[0] = startX
  }
  record(start: number, x: number, end: number, to: number) {
    for (let s = Math.floor(start) + 1; s <= end && s < this.samples.length; s++)
      this.samples[s] = mix(x, to, (s - start) / (end - start))
  }
  at(s: number) {
    const k = Math.floor(clamp(s, 0, this.samples.length - 2))
    return mix(this.samples[k], this.samples[k + 1], s - k)
  }
}

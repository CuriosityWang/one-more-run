import { smooth } from './course.ts'
import { timing } from './story.ts'

export function lastLook(t: number) {
  const breath = t - timing.sob
  return {
    eye: 1 - smooth(breath, -0.36, 0.19),
    tear: smooth(breath, 0, 0.74)
  }
}

// The final line plays over the still painting. Only the eyelid and tear change.
// Coordinates refer to the 1672 × 941 original.
export function winterFace(
  layer: HTMLElement,
  frames: Record<'silence' | 'silence_before', HTMLImageElement>
) {
  const { silence, silence_before: before } = frames
  const canvas = document.createElement('canvas')
  canvas.width = silence.naturalWidth
  canvas.height = silence.naturalHeight
  canvas.setAttribute('aria-hidden', 'true')
  const ctx = canvas.getContext('2d')!
  layer.append(canvas)

  function detail(x: number, y: number, rx: number, ry: number, dx = 0) {
    const patch = document.createElement('canvas')
    patch.width = rx * 2
    patch.height = ry * 2
    const ink = patch.getContext('2d')!
    ink.drawImage(before, rx - x + dx, ry - y)
    // The alternate drawing is warmer. Keep the skin tone of the fixed frame.
    ink.globalCompositeOperation = 'color'
    ink.globalAlpha = 0.62
    ink.drawImage(silence, rx - x, ry - y)
    ink.globalAlpha = 1
    ink.translate(rx, ry)
    ink.scale(rx, ry)
    const rim = ink.createRadialGradient(0, 0, 0.49, 0, 0, 1)
    rim.addColorStop(0, 'black')
    rim.addColorStop(1, 'transparent')
    ink.globalCompositeOperation = 'destination-in'
    ink.fillStyle = rim
    ink.fillRect(-1, -1, 2, 2)
    return (opacity: number) => {
      ctx.globalAlpha = opacity
      ctx.drawImage(patch, x - rx, y - ry)
    }
  }

  const cheek = detail(639, 317, 9, 28, 8)
  const lid = detail(651, 292, 15, 7)
  // Stop the feathered cheek mask above the moustache and the corner of the mouth.
  ctx.rect(630, 285, 36, 46)
  ctx.clip()

  return (t: number) => {
    if (t > 0 && (t < timing.sob - 0.36 || canvas.hidden)) return
    const { eye, tear } = lastLook(t)
    canvas.hidden = tear === 1
    if (canvas.hidden) return
    ctx.clearRect(630, 285, 36, 46)
    cheek(1)
    // Reveal the painted tear from the lower lid down to the cheekbone.
    const top = 289 + 43 * tear
    const reveal = ctx.createLinearGradient(0, top, 0, top + 10)
    reveal.addColorStop(0, 'black')
    reveal.addColorStop(1, 'transparent')
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = reveal
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
    if (eye) lid(eye * 0.72)
  }
}

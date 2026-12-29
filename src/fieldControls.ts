import { clamp } from './course.ts'
import type { PlayerInput } from './meadowPlay.ts'

export function tuckHeld(keys: ReadonlySet<string>, player: 'single' | 'blue' | 'orange' = 'single') {
  return (
    (player !== 'orange' && (keys.has('Space') || keys.has('KeyW') || keys.has('ShiftLeft'))) ||
    (player !== 'blue' && (keys.has('ArrowUp') || keys.has('ShiftRight')))
  )
}

export function activeInput(p: PlayerInput) {
  return !!(p.steer || p.tuck || p.action || p.pressed || p.released)
}

// Steering and the two buttons may be held by different fingers. A drag
// keeps its original half even when fingers cross the middle of the screen.
export function fieldControls() {
  const players = ['blue', 'orange'].map((name) => {
    const root = document.getElementById('pad-' + name)!
    const down = root.querySelector<HTMLButtonElement>('.field-tuck')!
    const ball = root.querySelector<HTMLButtonElement>('.field-throw')!
    let finger = -1,
      origin = 0,
      steer = 0,
      thumb = -1,
      wasTucked = false,
      padBall = false,
      action = false
    const pad: PlayerInput = { steer: 0, tuck: false }
    down.onpointerdown = (e) => {
      if (thumb >= 0) return
      e.preventDefault()
      thumb = e.pointerId
      down.setPointerCapture(thumb)
      down.classList.add('held')
    }
    down.onpointerup =
      down.onpointercancel =
      down.onlostpointercapture =
        (e) => {
          if (thumb !== e.pointerId) return
          if (e.type !== 'pointerup') wasTucked = false
          thumb = -1
          down.classList.remove('held')
        }
    ball.onpointerdown = (e) => {
      e.preventDefault()
      action = true
    }
    return {
      start(e: PointerEvent) {
        if (finger >= 0) return
        origin = e.clientX
        finger = e.pointerId
        ;(e.currentTarget as HTMLElement).setPointerCapture(finger)
      },
      move(e: PointerEvent) {
        if (finger !== e.pointerId) return
        const radius = clamp(innerWidth * 0.065, 26, 72)
        steer = clamp((e.clientX - origin) / radius, -1, 1)
        origin = e.clientX - steer * radius
      },
      end(id: number) {
        if (finger === id) {
          finger = -1
          steer = 0
        }
      },
      reset() {
        finger = thumb = -1
        steer = 0
        action = wasTucked = padBall = false
        down.classList.remove('held')
      },
      read(
        g: Gamepad | undefined,
        x: number,
        tuck: boolean,
        press: boolean,
        release: boolean,
        shot: boolean
      ) {
        let stick = 0,
          throwing = false
        if (g) {
          const axis = g.axes[0] ?? 0
          stick =
            Math.abs(axis) > 0.16 ? axis : Number(!!g.buttons[15]?.pressed) - Number(!!g.buttons[14]?.pressed)
          tuck ||= !!(g.buttons[0]?.pressed || g.buttons[7]?.pressed)
          throwing = !!(g.buttons[2]?.pressed || g.buttons[5]?.pressed)
        }
        pad.tuck = tuck || thumb >= 0
        pad.steer = clamp(steer + stick + x, -1, 1)
        pad.pressed = press || (!wasTucked && pad.tuck)
        pad.released = !pad.tuck && (release || wasTucked)
        pad.action = action || shot || (throwing && !padBall)
        padBall = throwing
        wasTucked = pad.tuck
        action = false
        return pad
      }
    }
  })
  const keys = new Set<string>()
  let throwA = false,
    throwB = false,
    pressA = false,
    pressB = false,
    jumpA = false,
    jumpB = false
  let spaceAt = -1
  const clear = () => {
    throwA = throwB = pressA = pressB = jumpA = jumpB = false
  }
  const axis = (left: string, right: string) => Number(keys.has(right)) - Number(keys.has(left))
  return {
    down(e: PointerEvent, full: boolean) {
      players[full || e.clientX < innerWidth / 2 ? 0 : 1].start(e)
    },
    move(e: PointerEvent) {
      for (const p of players) p.move(e)
    },
    up(e: PointerEvent) {
      for (const p of players) p.end(e.pointerId)
    },
    key(k: string, on: boolean, solo: boolean, t: number) {
      if (on === keys.has(k)) return
      const primary = solo ? 'single' : 'blue'
      const a = tuckHeld(keys, primary),
        b = tuckHeld(keys, 'orange')
      if (on) keys.add(k)
      else keys.delete(k)
      if (a !== tuckHeld(keys, primary)) {
        if (on) pressA = true
        else jumpA = true
      }
      if (!solo && b !== tuckHeld(keys, 'orange')) {
        if (on) pressB = true
        else jumpB = true
      }
      if (k === 'Space' && solo) {
        if (on) spaceAt = a ? -1 : t
        else if (!tuckHeld(keys) && spaceAt >= 0 && t - spaceAt < 0.18) throwA = true
      }
      if (on && (k === 'KeyQ' || (solo && k === 'Slash'))) throwA = true
      if (on && !solo && (k === 'Slash' || k === 'Enter')) throwB = true
    },
    read(solo: boolean) {
      const pads = navigator.getGamepads?.()
      let first: Gamepad | undefined, second: Gamepad | undefined
      if (pads)
        for (const g of pads)
          if (g?.connected) {
            if (!first) first = g
            else {
              second = g
              break
            }
          }
      const blue = players[0].read(
        first,
        axis('KeyA', 'KeyD') + (solo ? axis('ArrowLeft', 'ArrowRight') : 0),
        tuckHeld(keys, solo ? 'single' : 'blue'),
        pressA,
        jumpA,
        throwA
      )
      const orange = players[1].read(
        solo ? undefined : second,
        solo ? 0 : axis('ArrowLeft', 'ArrowRight'),
        !solo && tuckHeld(keys, 'orange'),
        pressB,
        jumpB,
        throwB
      )
      clear()
      return { blue, orange }
    },
    reset() {
      for (const p of players) p.reset()
      keys.clear()
      spaceAt = -1
      clear()
    }
  }
}

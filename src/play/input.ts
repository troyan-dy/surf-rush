import type { Input } from './ride.ts'
import { clamp } from './math.ts'

const controls: Record<string, string> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyS: 'tuck',
  ArrowDown: 'tuck',
  ShiftLeft: 'tuck',
  ShiftRight: 'tuck',
  Space: 'jump',
}

export class Controller {
  private keys = new Set<string>()
  private contacts = new Map<number, string>()
  private stick = 0
  private drag?: { id: number; x: number }
  private jumpQueued = false
  private virtual = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-control]'))

  constructor(canvas: HTMLCanvasElement) {
    for (const button of this.virtual) {
      button.addEventListener('contextmenu', (e) => e.preventDefault())
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        button.setPointerCapture(e.pointerId)
        const action = button.dataset.control!
        this.contacts.set(e.pointerId, action)
        if (action === 'jump') this.jumpQueued = true
        button.classList.add('held')
      })
      button.addEventListener('lostpointercapture', (e) => {
        this.contacts.delete(e.pointerId)
        if (!Array.from(this.contacts.values()).includes(button.dataset.control!))
          button.classList.remove('held')
      })
    }
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      this.drag = { id: e.pointerId, x: e.clientX }
    })
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.drag?.id)
        this.stick = clamp((e.clientX - this.drag.x) / (innerWidth * 0.11), -1, 1)
    })
    canvas.addEventListener('lostpointercapture', (e) => {
      if (this.drag?.id === e.pointerId) {
        this.stick = 0
        this.drag = undefined
      }
    })
    document.addEventListener('keyup', (event) => this.keys.delete(event.code))
  }

  press(event: KeyboardEvent) {
    const action = controls[event.code]
    if (!action) return false
    event.preventDefault()
    this.keys.add(event.code)
    if (action === 'jump' && !event.repeat) this.jumpQueued = true
    return true
  }

  reset() {
    this.keys.clear()
    this.contacts.clear()
    this.jumpQueued = false
    this.stick = 0
    this.drag = undefined
    this.virtual.forEach((k) => k.classList.remove('held'))
  }

  sample(): Input {
    const held = new Set(this.contacts.values())
    for (const key of this.keys) held.add(controls[key])
    const jump = this.jumpQueued || held.has('jump')
    this.jumpQueued = false
    return {
      turn: clamp(Number(held.has('right')) - Number(held.has('left')) + this.stick, -1, 1),
      tuck: held.has('tuck'),
      jump,
    }
  }
}

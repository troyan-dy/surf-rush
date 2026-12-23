import type { Photo } from './graphics/stage.ts'
import { clamp } from './play/math.ts'
import { el } from './ui.ts'

const initial = { angle: 0.204, pitch: 0.135, zoom: 1.1 }

export class PhotoMode {
  readonly pose: Photo = { ...initial }
  private range = el('zoom') as HTMLInputElement
  private drag?: { x: number; y: number; angle: number; pitch: number }
  private draw: () => void
  private capture: () => Promise<Blob | null>
  constructor(
    draw: () => void,
    leave: () => void,
    filename: () => string,
    capture: () => Promise<Blob | null>
  ) {
    this.draw = draw
    this.capture = capture
    const finder = el('viewfinder')
    el('photo-back').onclick = leave
    el('photo-save').onclick = () => this.download(filename())
    el('photo-reset').onclick = () => this.reset()
    el('zoom-in').onclick = () => this.zoom(this.pose.zoom + 0.1)
    el('zoom-out').onclick = () => this.zoom(this.pose.zoom - 0.1)
    this.range.oninput = () => this.zoom(this.range.valueAsNumber)
    finder.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return
      e.preventDefault()
      finder.setPointerCapture(e.pointerId)
      this.drag = { x: e.clientX, y: e.clientY, angle: this.pose.angle, pitch: this.pose.pitch }
    }
    finder.onpointermove = (e) => {
      if (!this.drag || !e.isPrimary) return
      const { x, y, pitch, angle } = this.drag
      this.aim(angle + ((e.clientX - x) * 2.65) / innerWidth, pitch + ((e.clientY - y) * 1.5) / innerHeight)
    }
    finder.onlostpointercapture = () => {
      this.drag = undefined
    }
    finder.onwheel = (e) => {
      if (e.ctrlKey) return
      e.preventDefault()
      this.zoom(this.pose.zoom - Math.sign(e.deltaY) * 0.075)
    }
  }

  reset() {
    Object.assign(this.pose, initial)
    el('photo-hint').textContent = 'Потяните, чтобы повернуть камеру'
    this.zoom(this.pose.zoom)
  }

  private aim(angle: number, pitch: number) {
    this.pose.angle = clamp(angle, -0.74, 1.52)
    this.pose.pitch = clamp(pitch, -0.25, 0.84)
    this.draw()
  }

  private zoom(z: number) {
    this.pose.zoom = clamp(z, Number(this.range.min), Number(this.range.max))
    this.range.value = String(this.pose.zoom)
    this.draw()
  }

  press(e: KeyboardEvent) {
    if (e.target === this.range && e.code.startsWith('Arrow')) return
    const { angle, pitch, zoom } = this.pose
    if (e.code === 'ArrowRight') this.aim(angle + 0.052, pitch)
    if (e.code === 'ArrowLeft') this.aim(angle - 0.052, pitch)
    if (e.code === 'ArrowUp') this.aim(angle, pitch + 0.045)
    if (e.code === 'ArrowDown') this.aim(angle, pitch - 0.045)
    if (e.code === 'Equal') this.zoom(zoom + 0.05)
    if (e.code === 'Minus') this.zoom(zoom - 0.05)
    if (e.code === 'KeyR') this.reset()
  }

  private async download(name: string) {
    const hint = el('photo-hint')
    const btn = el('photo-save') as HTMLButtonElement
    btn.disabled = true
    try {
      const blob = await this.capture()
      if (!blob) throw new Error('Empty image')
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name + '.png'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30_000)
      hint.textContent = 'Кадр готов'
    } catch {
      hint.textContent = 'Не удалось сохранить кадр'
    } finally {
      btn.disabled = false
    }
  }
}

import type { Ride, RideEvent } from './play/ride.ts'
import { clamp } from './play/math.ts'

interface Layer {
  filter: BiquadFilterNode
  volume: GainNode
  pan: StereoPannerNode
}

// Synthesis is local. Independent noise bands follow board contact, wind and lip.
export class OceanSound {
  private ctx?: BaseAudioContext
  private mixer?: GainNode
  private water?: GainNode
  private layers: Layer[] = []
  private last = -1
  private enabled = true

  constructor(context?: BaseAudioContext) {
    if (context) this.setup(context)
  }

  wake(enabled: boolean) {
    this.enabled = enabled
    if (!enabled) {
      if (this.ctx && this.mixer) this.mixer.gain.setTargetAtTime(0, this.ctx.currentTime, 0.022)
      return
    }
    try {
      if (!this.ctx) this.setup(new AudioContext())
      if (this.ctx instanceof AudioContext && this.ctx.state === 'suspended')
        void this.ctx.resume().catch(() => {})
      if (this.ctx && this.mixer) this.mixer.gain.setTargetAtTime(0.42, this.ctx.currentTime, 0.045)
    } catch {
      /* Gameplay is independent of audio availability. */
    }
  }

  private setup(context: BaseAudioContext) {
    const c = (this.ctx = context)
    const out = (this.mixer = c.createGain())
    const waves = (this.water = c.createGain())
    out.gain.value = 0
    waves.gain.value = 0
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -16
    limiter.knee.value = 12
    limiter.ratio.value = 5
    waves.connect(out)
    out.connect(limiter).connect(c.destination)
    const b = c.createBuffer(2, Math.floor(c.sampleRate * 6.8), c.sampleRate)
    for (let channel = 0; channel < 2; channel++) {
      const data = b.getChannelData(channel)
      for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1
    }
    for (let j = 0; j < 4; j++) {
      const noise = c.createBufferSource()
      noise.buffer = b
      noise.loop = true
      const filter = c.createBiquadFilter()
      filter.type = j === 0 ? 'lowpass' : 'bandpass'
      filter.Q.value = [0.08, 0.64, 0.65, 0.38][j]
      const volume = c.createGain()
      volume.gain.value = 0.001
      const pan = c.createStereoPanner()
      noise.connect(filter).connect(volume).connect(pan).connect(waves)
      this.layers.push({ filter, volume, pan })
      noise.start(0, j * 1.244)
    }
  }

  active(on: boolean) {
    if (!this.ctx || !this.water) return
    this.water.gain.setTargetAtTime(on ? 0.86 : 0, this.ctx.currentTime, 0.12)
    this.last = -1
  }

  update(ride: Ride) {
    const ctx = this.ctx
    if (!ctx || !this.enabled || ctx.currentTime - this.last < 0.05) return
    this.last = ctx.currentTime
    const { elapsed: t, turn, tube, air, landing, speed, wipeout } = ride
    const rush = clamp(speed / 13, 0.17, 1.3)
    const foam = 1 + 0.22 * Math.sin(t * 0.72) * Math.sin(t * 2.35) + 0.12 * Math.sin(t * 1.41)
    const fall = wipeout > 0 ? 1 : 0
    const rail = (0.31 + Math.abs(turn) * 0.49 + landing * 0.72) * rush * (1 - clamp(air * 3.4))
    const roll = ride.roll
    const set = (n: number, gain: number, freq: number, pan: number) => {
      const layer = this.layers[n]
      if (!layer) return
      layer.volume.gain.setTargetAtTime(gain, this.last, 0.085)
      layer.filter.frequency.setTargetAtTime(freq, this.last, 0.11)
      layer.pan.pan.setTargetAtTime(pan, this.last, 0.12)
    }
    set(0, (1.83 + roll + fall * 2.2) * foam, 167 + 55 * roll + fall * 120, 0.08)
    set(1, (0.35 + 0.24 * roll) * foam, 471 + 246 * Math.sin(t * 0.8) - fall * 140, 0.28 - 0.56 * tube)
    set(2, (0.11 + 0.073 * tube + 0.035 * rush) * foam, 1680 + 740 * roll - 940 * fall, 0.13 - 0.43 * tube)
    set(3, (0.109 * rail + 0.025 + fall * 0.042) * foam, 4120 - 1360 * tube - 2350 * fall, -turn * 0.408)
  }

  private chime(freq: number, offset: number, level: number, length: number) {
    const c = this.ctx
    if (!c || !this.mixer || !this.enabled) return
    const begin = c.currentTime + offset
    const osc = c.createOscillator(),
      vol = c.createGain()
    osc.frequency.value = freq
    vol.gain.setValueAtTime(0.0001, begin)
    vol.gain.exponentialRampToValueAtTime(level, begin + 0.012)
    vol.gain.exponentialRampToValueAtTime(0.0001, begin + length)
    osc.connect(vol).connect(this.mixer)
    osc.start(begin)
    osc.stop(begin + length + 0.02)
  }

  event(event: RideEvent) {
    if (event.kind === 'score') {
      const pitch = [392, 440, 523.25, 587.33, 659.25][event.combo - 1]
      this.chime(pitch, 0, 0.151, 0.42)
      this.chime(pitch * 1.5, 0.075, 0.123, 0.56)
    } else if (event.kind === 'finish') {
      ;[392, 493.88, 587.33, 783.99].forEach((n, i) => this.chime(n, i * 0.131, 0.19, 0.95))
    } else if (event.kind === 'crash') this.chime(69, 0, 0.24, 0.68)
    else if (event.kind === 'jump') this.chime(246.94, 0, 0.08, 0.28)
  }
  click() {
    this.chime(622, 0, 0.116, 0.16)
  }
}

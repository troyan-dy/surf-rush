import { smooth } from './math.ts'
import type { Spot } from './spots.ts'

// Coordinates in metres. +x climbs the face, distance increases along -z.
// The same section data drives gameplay, the board contact plane and the GPU.
export class Wave {
  spot: Spot
  constructor(spot: Spot) {
    this.spot = spot
  }

  phase(s: number) {
    return s - this.spot.section * Math.floor(s / this.spot.section)
  }

  roll(s: number) {
    const p = this.phase(s)
    const start = this.spot.section - this.spot.tube - 35
    const inside = smooth(start - 34, start, p) * smooth(this.spot.section - 3, this.spot.section - 35, p)
    return (
      0.195 +
      0.095 * Math.sin(s * 0.072 + this.spot.offset) +
      inside * (0.77 - 0.095 * Math.sin(s * 0.072 + this.spot.offset))
    )
  }

  // The peak peels down the line. Ahead of it the same swell is still open.
  peeling(s: number, peak: number) {
    const r = this.roll(peak)
    const front = 10.1 + 1.8 * Math.sin(0.188 * peak) + 0.36 * this.spot.offset
    const lead = smooth(0, front, s - peak)
    const breaking = r + (0.965 - r) * smooth(0, -6, s - peak) * 0.59 * smooth(0.26, 0.64, r)
    const open = Math.min(this.roll(s), 0.292 + 0.117 * Math.cos(s * 0.102))
    return breaking + (open - breaking) * lead
  }

  center(s: number) {
    const p = s + this.spot.offset * 19
    return 1.18 * Math.sin(p * 0.052) + 0.38 * Math.sin(p * 0.112 + 1.9) + 1.32 * Math.sin(p * 0.019)
  }

  height(s: number, time: number) {
    return (
      this.spot.height *
      (0.935 + 0.085 * Math.sin(s * 0.078 - time * 0.24) + 0.043 * Math.sin(s * 0.166 + 1.82 + time * 0.43))
    )
  }

  base(s: number, time: number) {
    return 0.106 * Math.sin(s * 0.41 - time * 1.4) + 0.16 * Math.sin(s * 0.137 + time * 0.76)
  }

  water(x: number, s: number, time: number) {
    const face = this.height(s, time) * 0.3 * Math.exp(0.69 * (x - this.center(s) - 2))
    return this.base(s, time) + face
  }

  // End of the overturning lip. See the matching curve in ocean.vert.
  lip(s: number, time: number, peak = s) {
    const r = this.peeling(s, peak)
    return {
      x: this.center(s) + 7.6 - 11.2 * r - 1.72 * smooth(0.29, 0.64, r) * smooth(0.965, 0.64, r),
      y: this.base(s, time) + this.height(s, time) * (1 - 1.18 * r * r * r),
      roll: r,
    }
  }
}

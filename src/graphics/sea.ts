import {
  BufferGeometry,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  Mesh,
  RGBAFormat,
  ShaderMaterial,
  Texture,
  Vector3,
} from 'three'
import { clamp, mix } from '../play/math.ts'
import type { Ride } from '../play/ride.ts'
import type { Environment } from './light.ts'
import vertexShader from './ocean.vert?raw'
import surface from './ocean.frag?raw'
import sky from './sky.glsl?raw'

function range(lo: number, hi: number, count: number, power = 1) {
  return Array.from({ length: count }, (_, i) => mix(lo, hi, Math.pow(i / count, power)))
}

export class Sea {
  private depth = [...range(-8, 8, 136), ...range(8, 38, 90, 1.45), ...range(38, 260, 74, 1.65), 260]
  private width = this.depth.length + 2
  private profile = new Float32Array(this.width * 8)
  private rows = new DataTexture(this.profile, this.width, 2, RGBAFormat, FloatType)
  private history: { x: number; s: number; contact: number; power: number }[] = []
  private full: BufferGeometry
  private reduced: BufferGeometry
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>

  constructor(env: Environment, ripples: Texture, foam: Texture) {
    const across = [
      ...range(-7, -235, 71, 2.1).slice(1).reverse(),
      ...range(-7, 2, 98),
      ...range(2, 8, 83),
      ...range(8, 10, 38),
      ...range(10, 185, 39, 2),
    ]
    const position: number[] = []
    const w = across.length
    this.depth.forEach((s, j) => {
      across.forEach((p) => position.push(p, j + 1, -s))
    })
    const grid = new Float32BufferAttribute(position, 3)
    const geometry = (stride: number) => {
      const indices: number[] = []
      const geo = new BufferGeometry()
      geo.setAttribute('position', grid)
      for (let j = 0; j < this.depth.length - 1; j += stride) {
        const row = j * w,
          next = Math.min(j + stride, this.depth.length - 1) * w
        for (let i = 0; i < w - 1; i += stride) {
          const end = Math.min(i + stride, w - 1)
          indices.push(row + i, row + end, next + i, next + i, row + end, next + end)
        }
      }
      geo.setIndex(indices)
      return geo
    }
    this.full = geometry(1)
    this.reduced = geometry(3)
    const uniforms = {
      ...env,
      uNormal: { value: ripples },
      uFoam: { value: foam },
      uProfile: { value: this.rows },
      uPost: { value: Array.from({ length: 4 }, () => new Vector3()) },
      uFloat: { value: 0 },
      uRider: { value: new Vector3() },
      uTime: { value: 0 },
      uMeters: { value: 0 },
      uYaw: { value: 0 },
    }
    const material = new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: sky + surface,
      side: DoubleSide,
    })
    this.mesh = new Mesh(this.full, material)
    this.mesh.frustumCulled = false
  }

  detail(low: boolean) {
    this.mesh.geometry = low ? this.reduced : this.full
    for (const name of ['uNormal', 'uFoam']) {
      const item: Texture = this.mesh.material.uniforms[name].value
      const level = low ? 1 : 4
      if (item.anisotropy !== level) {
        item.anisotropy = level
        item.needsUpdate = true
      }
    }
  }

  update(ride: Ride, yaw: number, marks = true) {
    const { wave, elapsed: t, distance: m } = ride
    const u = this.mesh.material.uniforms
    u.uTime.value = t
    u.uMeters.value = m
    u.uYaw.value = yaw
    u.uRider.value.set(ride.x, ride.air, 0)
    u.uFloat.value = wave.water(ride.x, m, t) + ride.air
    for (let i = 0; i < 4; i++) {
      const marker = ride.gates[Math.floor(i / 2)]
      const post: Vector3 = u.uPost.value[i]
      if (!marks || !marker) {
        post.set(100, 0, 100)
        continue
      }
      const x = wave.center(marker.distance) + marker.line + ((i % 2) * 2 - 1) * (0.09 + marker.width * 0.5)
      post.set(x, wave.water(x, marker.distance, t), m - marker.distance)
    }
    const h = this.history
    const last = h.at(-1)
    if (!last || m < last.s || m > last.s + 4) h.length = 0
    if (!h.length || !last || m - last.s > 0.035)
      h.push({
        s: m,
        x: ride.x,
        contact: clamp(1 - ride.air * 6),
        power: 0.92 + 0.72 * Math.abs(ride.turn) + ride.landing * 1.6,
      })
    while (h.length > 2 && h[1].s < m - 10) h.shift()
    let k = 0
    const d = this.depth,
      fields = this.profile
    for (let i = 0; i < this.width; i++) {
      const row = d[i - 1] ?? (i === 0 ? -8.1 : 265)
      const s = m + row
      const a = i * 4,
        b = (i + this.width) * 4
      fields[a] = wave.center(s)
      fields[a + 1] = wave.base(s, t)
      fields[a + 2] = wave.height(s, t)
      fields[a + 3] = wave.peeling(s, m)
      while (k < h.length - 2 && h[k + 1].s < s) k++
      const f = h[k],
        g = h[k + 1] || f
      const alpha = clamp((s - f.s) / (g.s - f.s || 1))
      fields[b] = mix(f.x, g.x, alpha)
      fields[b + 1] = mix(f.contact, g.contact, alpha)
      fields[b + 2] = mix(f.power, g.power, alpha)
      fields[b + 3] = (d[i] ?? 265) - (d[i - 2] ?? -8.1)
    }
    this.rows.needsUpdate = true
  }

  dispose() {
    this.rows.dispose()
    this.full.dispose()
    this.reduced.dispose()
    this.mesh.material.dispose()
  }
}

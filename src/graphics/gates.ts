import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TorusGeometry,
  MeshBasicMaterial,
  DoubleSide,
} from 'three'
import { clamp, smooth } from '../play/math.ts'
import type { Ride } from '../play/ride.ts'

function buoyTexture() {
  const img = document.createElement('canvas')
  img.width = 512
  img.height = 512
  const g = img.getContext('2d')!
  g.fillStyle = '#ffcb07'
  g.fillRect(0, 0, 512, 512)
  g.fillStyle = '#102133'
  g.fillRect(0, 25, 512, 22)
  g.fillRect(0, 354, 512, 41)
  g.fillRect(0, 400, 512, 13)
  g.fillRect(0, 473, 512, 39)
  for (const x of [126, 382]) {
    g.beginPath()
    g.arc(x, 180, 69, 0, Math.PI * 2)
    g.fill()
    g.strokeStyle = '#ffdc1f'
    g.lineWidth = 11
    g.beginPath()
    g.moveTo(x - 45, 209)
    g.bezierCurveTo(x - 12, 150, x + 9, 228, x + 48, 171)
    g.stroke()
    g.beginPath()
    g.arc(x - 16, 157, 12, 0, Math.PI * 2)
    g.stroke()
  }
  const tex = new CanvasTexture(img)
  tex.anisotropy = 4
  tex.colorSpace = SRGBColorSpace
  return tex
}

export class Course {
  readonly group = new Group()
  private slots: { pair: Group[]; chevron: Mesh<ShapeGeometry, MeshBasicMaterial> }[] = []
  constructor() {
    const shape = new CylinderGeometry(0.173, 0.252, 1.115, 24)
    const ring = new TorusGeometry(0.254, 0.048, 10, 26)
    const tire = new MeshStandardMaterial({ color: 0x111824, roughness: 0.43 })
    const arrow = new Shape()
    arrow.moveTo(-0.36, 0.1)
    arrow.lineTo(0, -0.074)
    arrow.lineTo(0.36, 0.1)
    arrow.lineTo(0.36, -0.036)
    arrow.lineTo(0, -0.229)
    arrow.lineTo(-0.36, -0.036)
    const arrowGeo = new ShapeGeometry(arrow)
    const print = buoyTexture()
    const mat = new MeshStandardMaterial({
      map: print,
      roughness: 0.31,
      emissiveMap: print,
      emissive: 0xb4a893,
    })
    const lid = new MeshStandardMaterial({ color: 0xffc714, roughness: 0.4 })
    for (let i = 0; i < 4; i++) {
      const pair = [-1, 1].map(() => {
        const buoy = new Group()
        const body = new Mesh(shape, [mat, lid, tire])
        body.position.y = 0.342
        const base = new Mesh(ring, tire)
        base.rotation.x = Math.PI * 0.5
        base.position.y = 0.024
        buoy.add(body, base)
        this.group.add(buoy)
        return buoy
      })
      const chevron = new Mesh(
        arrowGeo,
        new MeshBasicMaterial({ color: 0xffdc29, transparent: true, side: DoubleSide, depthWrite: false })
      )
      this.group.add(chevron)
      this.slots.push({ pair, chevron })
    }
  }

  update(ride: Ride) {
    this.group.visible = ride.mode === 'score'
    if (!this.group.visible) return
    const t = ride.elapsed
    for (const [i, { pair, chevron }] of this.slots.entries()) {
      const gate = ride.gates[i]
      const s = gate.distance
      const center = ride.wave.center(s) + gate.line
      const z = ride.distance - s
      const show = z < 6 && z > -100
      chevron.visible = show && gate === ride.upcoming
      for (let j = 0; j < 2; j++) {
        pair[j].visible = show
        if (!show) continue
        const sign = j * 2 - 1
        const x = center + sign * (0.09 + gate.width * 0.5)
        const y = ride.wave.water(x, s, t)
        pair[j].position.set(x, y - 0.055 + 0.029 * Math.sin(s + t * 3.89 + j * 1.6), z)
        const incline = Math.atan((y - ride.wave.base(s, t)) * 0.69)
        pair[j].rotation.set(
          0.055 * Math.cos(t * 2.83 + j),
          Math.PI * 0.5 + 0.09 * Math.sin(t * 2.18),
          0.046 * Math.sin(t * 2 + j) + incline * 0.52,
          'ZXY'
        )
      }
      if (chevron.visible) {
        const scale = clamp(-z * 0.045, 1.0, 2.4)
        chevron.position.set(
          center,
          ride.wave.water(center, s, t) + 1.2 * scale + 0.085 * Math.cos(t * 5.2),
          z
        )
        chevron.scale.setScalar(scale)
        chevron.material.opacity = smooth(-1, -9, z) * 0.98
      }
    }
  }
}

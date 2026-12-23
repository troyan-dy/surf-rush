import {
  Bone,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3 as V,
} from 'three'
import { randomSource } from '../play/math.ts'

// Compact, swept-back locks built once in head space.
export function addHair(head: Bone) {
  const rand = randomSource(28808)
  const pos: number[] = [],
    rgb: number[] = [],
    idx: number[] = []
  function strand(root: V, mid: V, tip: V, width: number, col: Color) {
    const start = pos.length / 3,
      sides = 6
    const a = mid.clone().sub(root)
    const b = tip.clone().sub(mid)
    const axis = a.clone().cross(b).normalize()
    for (let i = 0; i < 6; i++) {
      const t = i / 5,
        k = 1 - t,
        radius = width * (1 - 0.98 * t * t)
      const center = root
        .clone()
        .multiplyScalar(k * k)
        .addScaledVector(mid, 2 * k * t)
        .addScaledVector(tip, t * t)
      const dir = a.clone().lerp(b, t).normalize()
      const ortho = dir.clone().cross(axis)
      for (let j = 0; j < sides; j++) {
        const angle = (Math.PI * 2 * j) / sides
        const point = center
          .clone()
          .addScaledVector(ortho, radius * Math.cos(angle))
          .addScaledVector(axis, radius * Math.sin(angle))
        pos.push(point.x, point.y, point.z)
        rgb.push(col.r, col.g, col.b)
        if (i === 0) continue
        const m = start + i * sides + j,
          n = start + i * sides + ((j + 1) % sides)
        idx.push(m - sides, m, n - sides, n - sides, m, n)
      }
    }
  }
  for (let i = 0; i < 480; i++) {
    const a = rand() * Math.PI * 2
    const b = rand() * (1.75 - 0.55 * Math.cos(a))
    const n = new V(Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b))
    const root = new V(n.x * 0.081, 0.064 + n.y * 0.096, -0.002 + n.z * 0.107)
    const offset = new V((rand() - 0.45) * 0.076, -0.011 - 0.034 * (1 - n.y), -0.041 + rand() * 0.061)
    const puff = (0.014 + rand() * 0.037) * (0.7 + 0.6 * n.y)
    const mid = root.clone().addScaledVector(n, puff).addScaledVector(offset, 0.29)
    const tip = root
      .clone()
      .addScaledVector(n, puff * 0.53)
      .add(offset)
    const color = new Color(0x231813).multiplyScalar(0.42 + rand() ** 3 * 1.35)
    strand(root, mid, tip, 0.003 + rand() * 0.009, color)
  }
  // Eyebrows and short sideburns.
  for (const sign of [-1, 1]) {
    const dark = new Color(0x211712)
    strand(
      new V(sign * 0.011, 0.062, 0.105),
      new V(sign * 0.036, 0.066, 0.108),
      new V(sign * 0.054, 0.057, 0.086),
      0.005,
      dark
    )
    strand(
      new V(sign * 0.07, 0.062, 0.032),
      new V(sign * 0.079, 0.032, 0.024),
      new V(sign * 0.068, 0.006, 0.02),
      0.013,
      dark
    )
    const eye = new Mesh(new SphereGeometry(0.012, 10, 8), new MeshStandardMaterial({ color: 0xb8a89b }))
    eye.position.set(0.031 * sign, 0.042, 0.086)
    const iris = new Mesh(new SphereGeometry(0.006, 8, 6), new MeshStandardMaterial({ color: 0x160f0c }))
    iris.position.set(0, 0, 0.009)
    eye.add(iris)
    head.add(eye)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new Float32BufferAttribute(rgb, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const cap = new Mesh(
    new SphereGeometry(1, 22, 12),
    new MeshStandardMaterial({ color: 0x1e130e, roughness: 0.74 })
  )
  cap.scale.set(0.086, 0.098, 0.11)
  cap.position.set(0, 0.068, -0.006)
  head.add(cap, new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 })))
}

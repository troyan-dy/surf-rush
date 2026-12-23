import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial } from 'three'
import { randomSource } from '../play/math.ts'

export class Gulls {
  readonly flock = new Group()
  private wings: { bird: Group; left: Mesh; right: Mesh; phase: number }[] = []
  constructor() {
    const geom = new BufferGeometry()
    geom.setAttribute(
      'position',
      new Float32BufferAttribute(
        [
          0, 0, -0.1, 0.4, 0.153, -0.016, 0, 0, 0.099, 0.39, 0.087, 0.19, 0.81, -0.011, 0.242, 0.11, 0.016,
          0.206,
        ],
        3
      )
    )
    geom.setIndex([0, 1, 2, 2, 1, 3, 1, 4, 3, 2, 3, 5])
    const material = new MeshBasicMaterial({ side: DoubleSide, color: 0x4e6066 })
    const random = randomSource(1333)
    for (let i = 0; i < 8; i++) {
      const left = new Mesh(geom, material)
      const right = new Mesh(geom, material)
      right.scale.x = -1
      const bird = new Group()
      bird.add(left, right)
      bird.scale.setScalar(0.66 + random() * 0.35)
      this.flock.add(bird)
      this.wings.push({ bird, left, right, phase: random() * 5 })
    }
  }
  update(time: number, distance: number) {
    this.wings.forEach(({ bird, left, right, phase: p }, i) => {
      const s = distance + time * 3.6
      const z = ((s + i * 3.39 + 47) % 167) - 140
      bird.position.set(
        -23 + Math.sin(0.26 * time + p * 0.52) * 6 - i * 0.42,
        4.41 + p * 0.77 + 1.1 * Math.sin(time * 0.67 + p),
        z
      )
      bird.rotation.y = 0.076 * time + p
      bird.rotation.x = Math.sin(0.9 * time + p) * 0.16
      const flap = Math.sin(p + time * (4.6 + p * 0.16)) * 0.44 * Math.max(0.059, Math.cos(time * 1.45 + p))
      left.rotation.z = flap
      right.rotation.z = -flap
    })
  }
}

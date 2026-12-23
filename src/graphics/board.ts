import {
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three'
import { randomSource } from '../play/math.ts'

function deck() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 1536
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fffef5'
  g.fillRect(0, 0, 512, 1536)
  g.fillStyle = '#987044'
  g.fillRect(254, 0, 4, 1536)
  for (const sign of [-1, 1]) {
    g.save()
    g.translate(256, 0)
    g.scale(sign, 1)
    g.fillStyle = '#ffcb04'
    g.fillRect(212, 0, 44, 1536)
    g.fillStyle = '#17212a'
    g.fillRect(207, 0, 5, 1536)
    g.fillStyle = '#ffca08'
    g.beginPath()
    g.moveTo(50, 40)
    g.lineTo(208, 280)
    g.lineTo(208, 333)
    g.lineTo(50, 130)
    g.fill()
    g.fillStyle = '#12212b'
    g.beginPath()
    g.moveTo(8, 1040)
    g.lineTo(166, 998)
    g.lineTo(202, 1082)
    g.lineTo(139, 1470)
    g.lineTo(8, 1470)
    g.fill()
    g.clip()
    for (let i = 960; i < 1500; i += 16) {
      g.strokeStyle = '#34454c'
      g.lineWidth = 3
      g.beginPath()
      g.moveTo(0, i)
      g.lineTo(210, i - 80)
      g.stroke()
      g.beginPath()
      g.moveTo(0, i)
      g.lineTo(210, i + 80)
      g.stroke()
    }
    g.fillStyle = '#ffca08'
    g.fillRect(0, 1370, 200, 22)
    g.restore()
  }
  g.fillStyle = '#112633'
  g.beginPath()
  g.arc(256, 281, 55, 0, 2 * Math.PI)
  g.fill()
  g.strokeStyle = '#fffbea'
  g.lineWidth = 8
  g.beginPath()
  g.moveTo(218, 301)
  g.bezierCurveTo(245, 254, 265, 321, 293, 271)
  g.stroke()
  g.fillStyle = '#ffcd12'
  g.beginPath()
  g.arc(240, 263, 11, 0, Math.PI * 2)
  g.fill()
  const rand = randomSource(236)
  // Soft occlusion under the two fixed pads of contact.
  for (const [x, y, angle] of [
    [266, 551, -0.5],
    [258, 1195, -0.084],
  ]) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.scale(1, 0.49)
    const shadow = g.createRadialGradient(0, 0, 13, 0, 0, 184)
    shadow.addColorStop(0, '#161929de')
    shadow.addColorStop(0.52, '#172a43a1')
    shadow.addColorStop(1, '#172a4300')
    g.fillStyle = shadow
    g.fillRect(-185, -185, 370, 370)
    g.restore()
  }
  for (let i = 0; i < 29000; i++) {
    g.fillStyle = i % 2 ? '#070c1710' : '#ffffff10'
    g.fillRect(rand() * 512, rand() * 1536, rand() * 4, rand() * 4)
  }
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function makeBoard() {
  const group = new Group()
  const points: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const rows = 96,
    sides = 44
  for (let i = 0; i <= rows; i++) {
    const t = i / rows,
      z = -1.145 + t * 2.08
    const radius = 0.282 * Math.pow(Math.sin(Math.PI * t * 0.964), 0.62) * (0.95 + 0.09 * t) + 0.002
    const rocker = 0.132 * Math.pow(1 - t, 5) + 0.055 * t ** 5
    const thickness = 0.037 * (0.34 + 0.66 * Math.sin(Math.PI * t))
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2
      const x = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.63)
      const y = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.6)
      points.push(x * radius, rocker + y * thickness - 0.04, z)
      uv.push(0.5 + 0.5 * x, 1 - t)
      if (i * j > 0) {
        const k = i * (sides + 1) + j
        index.push(k - sides - 2, k - sides - 1, k - 1, k - 1, k - sides - 1, k)
      }
    }
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(points, 3))
  shape.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  shape.setIndex(index)
  shape.computeVertexNormals()
  const board = new Mesh(shape, new MeshStandardMaterial({ map: deck(), roughness: 0.395, side: DoubleSide }))
  group.add(board)
  const finShape = new Shape()
  finShape.moveTo(-0.013, 0.081)
  finShape.bezierCurveTo(0.074, 0.006, 0.105, -0.051, 0.15, -0.13)
  finShape.quadraticCurveTo(0.045, -0.12, -0.024, -0.027)
  const finGeo = new ShapeGeometry(finShape)
  const mat = new MeshStandardMaterial({ color: 0xffbc00, side: DoubleSide })
  for (const direction of [-1, 0, 1]) {
    const fin = new Mesh(finGeo, mat)
    fin.rotation.y = -Math.PI * 0.5 + direction * 0.1
    fin.position.set(direction * 0.127, -0.063, direction ? 0.455 : 0.63)
    group.add(fin)
  }
  const rope = new CatmullRomCurve3([
    new Vector3(-0.087, 0.151, 0.46),
    new Vector3(-0.183, 0.118, 0.62),
    new Vector3(-0.15, 0.058, 0.88),
    new Vector3(-0.084, 0.034, 0.94),
    new Vector3(0, 0.03, 0.821),
  ])
  group.add(
    new Mesh(new TubeGeometry(rope, 26, 0.006, 6), new MeshStandardMaterial({ color: new Color(0x211f20) }))
  )
  return group
}

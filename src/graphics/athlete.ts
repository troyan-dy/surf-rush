import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Euler,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  Vector3 as V,
} from 'three'
import { clamp } from '../play/math.ts'
import type { Ride } from '../play/ride.ts'
import type { Environment } from './light.ts'
import athlete from '../../assets/rider.bin?inline'
import { addHair } from './hair.ts'
import suit from './suit.frag?raw'

const vector = (a: V, b: V) => new V().subVectors(b, a)
const rotation = (x = 0, y = 0, z = 0) => new Quaternion().setFromEuler(new Euler(x, y, z, 'YXZ'))
const up = new V(0, 1, 0)

function basis(dir: V, side: V) {
  const x = dir.clone().normalize()
  const z = x.clone().cross(side).normalize()
  const y = z.clone().cross(x)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}

function readMesh() {
  const raw = atob(athlete.slice(athlete.indexOf(',') + 1))
  const buffer = new ArrayBuffer(raw.length)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  const [length, count, tris] = new Uint32Array(buffer, 0, 3)
  const joints = JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + length))) as Record<
    string,
    number[]
  >
  const start = 12 + length
  const mesh = new BufferGeometry()
  mesh.setAttribute('position', new BufferAttribute(new Float32Array(buffer, start, count * 3), 3))
  mesh.setAttribute(
    'skinIndex',
    new BufferAttribute(new Uint8Array(buffer, start + 12 * count, count * 4), 4)
  )
  mesh.setAttribute(
    'skinWeight',
    new BufferAttribute(new Float32Array(buffer, start + 16 * count, count * 4), 4)
  )
  mesh.setIndex(new BufferAttribute(new Uint16Array(buffer, start + 32 * count, tris * 3), 1))
  mesh.computeVertexNormals()
  return { mesh, joints }
}

// All bone transforms use board-local coordinates. Feet and hands are solved
// analytically, so both feet stay planted as the torso banks and compresses.
export class Athlete {
  readonly body: SkinnedMesh<BufferGeometry, ShaderMaterial>
  private rest: Record<string, V> = {}
  private bones: Record<string, Bone> = {}

  constructor(env: Environment) {
    const { mesh, joints } = readMesh()
    const material = new ShaderMaterial({
      uniforms: { ...env, uShade: { value: 0 } },
      vertexShader: `
        #include <skinning_pars_vertex>
        varying vec3 vRest;
        varying vec3 vNorm;
        varying vec3 vPoint;
        void main(){
          vRest=position;
          vec3 transformed=position;
          vec3 objectNormal=normal;
          #include <skinbase_vertex>
          #include <skinnormal_vertex>
          #include <skinning_vertex>
          vNorm=mat3(modelMatrix)*objectNormal;
          vPoint=(modelMatrix*vec4(transformed,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);
        }`,
      fragmentShader: suit,
    })
    this.body = new SkinnedMesh(mesh, material)
    this.body.frustumCulled = false
    for (const [name, xyz] of Object.entries(joints)) {
      this.rest[name] = new V(...xyz)
      const bone = (this.bones[name] = new Bone())
      bone.name = name
      bone.position.copy(this.rest[name])
      this.body.add(bone)
    }
    this.body.updateMatrixWorld()
    this.body.bind(new Skeleton(Object.values(this.bones)))
    addHair(this.bones.head)
  }

  private at(parent: string, child: string) {
    const src = this.bones[parent]
    return vector(this.rest[parent], this.rest[child]).applyQuaternion(src.quaternion).add(src.position)
  }

  private pose(name: string, origin: V, rotation: Quaternion) {
    this.bones[name].position.copy(origin)
    this.bones[name].quaternion.copy(rotation)
  }

  private follow(name: string, parent: string, orientation?: Quaternion) {
    this.pose(name, this.at(parent, name), orientation ?? this.bones[parent].quaternion)
  }

  private limb(parent: string, first: string, middle: string, last: string, goal: V, pole: V, leg: boolean) {
    const from = this.at(parent, first)
    const a = vector(this.rest[first], this.rest[middle])
    const b = vector(this.rest[middle], this.rest[last])
    const l1 = a.length(),
      l2 = b.length()
    const axis = vector(from, goal)
    const d = clamp(axis.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.003)
    axis.normalize()
    const reach = axis.clone().multiplyScalar(d).add(from)
    const bend = pole.addScaledVector(axis, -axis.dot(pole)).normalize()
    const offset = (d * d + l1 * l1 - l2 * l2) / (2 * d)
    const joint = from
      .clone()
      .addScaledVector(axis, offset)
      .addScaledVector(bend, Math.sqrt(Math.max(0, l1 * l1 - offset * offset)))
    const restSide = leg ? new V(1, 0, 0) : a.clone().cross(b).normalize()
    const side = bend.clone().cross(axis)
    const q1 = basis(vector(from, joint), side).multiply(basis(a, restSide).invert())
    const q2 = basis(vector(joint, reach), side).multiply(basis(b, restSide).invert())
    this.pose(first, from, q1)
    this.pose(middle, joint, q2)
    return { reach, q2 }
  }

  private arm(side: 'l' | 'r', offset: V, pole: V, grab = 0) {
    const shoulder = 'clavicle_' + side,
      elbow = 'lowerarm_' + side
    const upper = 'upperarm_' + side,
      hand = 'hand_' + side
    this.follow(shoulder, 'spine_03')
    const goal = this.at(shoulder, upper)
      .add(offset)
      .lerp(new V(0.264, 0.113, 0.048), grab)
    pole.lerp(new V(0.51, 0.28, 1), grab)
    const { reach, q2 } = this.limb(shoulder, upper, elbow, hand, goal, pole, false)
    const wristDir = vector(this.rest[hand], this.rest['middle_01_' + side])
      .applyQuaternion(q2)
      .normalize()
    const fingers = vector(this.bones[elbow].position, reach)
      .normalize()
      .addScaledVector(up, -0.24)
      .normalize()
    fingers.lerp(new V(0.14, -0.94, -0.26), grab).normalize()
    const handRotation = new Quaternion().setFromUnitVectors(wristDir, fingers).multiply(q2)
    this.pose(hand, reach, handRotation)
    for (const finger of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
      let parent = hand
      for (let i = 1; i <= 3; i++) {
        const name = finger + '_0' + i + '_' + side
        this.follow(name, parent)
        parent = name
      }
    }
  }

  update(ride: Ride, rail: number) {
    const { elapsed, bank, turn, airPhase, landing, spin, wipeout, grab } = ride
    const flight = Math.sin(airPhase * Math.PI)
    const chop = Math.sin(elapsed * 3.1) * 0.019 + Math.sin(elapsed * 5.7) * 0.012
    const bend = clamp(
      0.24 +
        ride.tuck * 0.76 +
        flight * 0.77 +
        landing * 0.58 +
        Math.abs(bank) * 0.29 +
        0.077 * Math.sin(elapsed * 3.1)
    )
    const fall = wipeout ? clamp((1.9 - wipeout) * 1.95) : 0
    const yaw = 1.86 + 0.097 * turn
    const lean = (-0.32 * bank - 0.63 * rail) * (1 - 0.91 * grab)
    const hips = new V(
      -0.09 - 0.098 * bend + (0.079 * turn + 0.32 * rail) * (1 - grab),
      0.756 - 0.228 * bend + chop - 0.147 * grab,
      0.077 - 0.06 * turn
    )
    this.pose('pelvis', hips, rotation(0.14 + 0.215 * bend + 0.13 * grab, yaw, -0.035))
    this.follow('spine_01', 'pelvis', rotation(0.18 + 0.25 * bend + 0.18 * grab, yaw + 0.11))
    this.follow('spine_02', 'spine_01', rotation(0.22 + 0.314 * bend + 0.28 * grab, yaw + 0.245, lean * 0.41))
    const torso = rotation(
      0.39 + 0.53 * bend + 0.061 * Math.sin(elapsed * 2.7) + 0.21 * grab,
      2.13 + 0.14 * turn + 0.19 * Math.sin(spin),
      0.185 + 0.27 * grab
    )
    torso.premultiply(new Quaternion().setFromAxisAngle(new V(0, 0, 1), lean))
    this.follow('spine_03', 'spine_02', torso)
    this.follow('neck_01', 'spine_03', rotation(0.18 + 0.22 * bend, 2.69 - turn * 0.13))
    this.follow(
      'head',
      'neck_01',
      rotation(
        0.06 + 0.16 * bend + 0.04 * Math.sin(elapsed * 2.1),
        2.974 - turn * 0.42 + 0.076 * Math.sin(elapsed * 1.6) + 0.39 * flight,
        lean * 0.6
      )
    )
    this.follow('eye_l', 'head')
    this.follow('eye_r', 'head')

    this.leg('l', new V(-0.047, 0.07, -0.355), new V(0.76, 0.11, -0.86), 2.17)
    this.leg(
      'r',
      new V(-0.066, 0.084 + 0.039 * bend, 0.492 - 0.041 * bend),
      new V(0.848, 0.02, -0.122 - 0.47 * bend),
      1.636,
      0.063 + 0.27 * bend
    )
    const breath = 0.063 * Math.sin(elapsed * 2.53)
    this.arm(
      'l',
      new V(
        -0.318 + 0.116 * turn,
        -0.27 + 0.19 * turn + breath - 0.078 * bend + 0.64 * fall + 0.31 * grab,
        -0.32 + 0.19 * flight - 0.23 * grab
      ),
      new V(-0.5, -0.06, 0.4)
    )
    this.arm(
      'r',
      new V(
        0.423 - 0.083 * turn,
        -0.193 - 0.182 * turn - breath - 0.105 * bend + 0.46 * fall,
        0.289 + 0.046 * bend - 0.093 * turn
      ),
      new V(-0.19, 0.36, 0.78),
      grab
    )
    this.body.material.uniforms.uShade.value = ride.tube
  }

  private leg(side: string, foot: V, bend: V, yaw: number, heel = 0) {
    this.limb('pelvis', 'thigh_' + side, 'calf_' + side, 'foot_' + side, foot, bend, true)
    this.pose('foot_' + side, foot, rotation(heel, yaw))
    this.follow('ball_' + side, 'foot_' + side, rotation(0, yaw))
  }
}

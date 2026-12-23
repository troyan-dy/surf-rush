import {
  DirectionalLight,
  Group,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector2,
  WebGLRenderer,
} from 'three'
import { loadOcean } from '../assets.ts'
import { clamp, damp, mix, smooth } from '../play/math.ts'
import type { Ride } from '../play/ride.ts'
import type { Spot } from '../play/spots.ts'
import { Athlete } from './athlete.ts'
import { makeBoard } from './board.ts'
import { Course } from './gates.ts'
import { Gulls } from './gulls.ts'
import { environment, palettes, type Environment } from './light.ts'
import { Sea } from './sea.ts'
import { makeSky } from './sky.ts'
import { Spray } from './spray.ts'
import { Optics } from './optics.ts'

export type Quality = 'auto' | 'high' | 'low'
export type CameraMode = 'chase' | 'pov'
export interface Photo {
  angle: number
  pitch: number
  zoom: number
}

export class Stage {
  readonly renderer: WebGLRenderer
  readonly camera = new PerspectiveCamera(54, 1, 0.053, 360)
  private scene = new Scene()
  private light = new DirectionalLight()
  private skyLight = new HemisphereLight()
  private sea!: Sea
  private spray!: Spray
  private lens?: Optics
  private board: Group
  private athlete!: Athlete
  private gates = new Course()
  private birds = new Gulls()
  private env?: Environment
  private drawingSize = new Vector2()
  private offset = 0
  private lift = 0
  private lastTime = -1
  private lastRide?: Ride
  private spotID = ''
  private slowTime = 0
  private autoScale = 1
  private quality: Quality = 'auto'
  private resolution = 1
  private readonly software: boolean
  private reduced = false

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    })
    const gl = this.renderer.getContext()
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    this.software =
      !!debug &&
      /swiftshader|llvmpipe|software renderer|basic render driver/i.test(
        gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
      )
    document.documentElement.classList.toggle('software', this.software)
    this.board = makeBoard()
    this.scene.add(this.board, this.gates.group, this.birds.flock, this.light, this.skyLight)
    this.resize('auto')
  }

  resize(quality: Quality) {
    const w = innerWidth,
      h = innerHeight
    const cap =
      quality === 'high' ? 6_000_000 : this.software ? 270_000 : quality === 'low' ? 550_000 : 3_000_000
    if (quality !== this.quality) this.autoScale = 1
    this.quality = quality
    this.reduced = quality === 'low' || (quality === 'auto' && (this.software || this.autoScale < 0.86))
    this.resolution =
      Math.min(devicePixelRatio, Math.sqrt(cap / (w * h)), 2) * (quality === 'auto' ? this.autoScale : 1)
    this.renderer.setPixelRatio(this.resolution)
    this.renderer.setSize(w, h, false)
    this.renderer.getDrawingBufferSize(this.drawingSize)
    this.sea?.detail(this.reduced)
    this.lens?.resize(this.drawingSize, !this.reduced)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
  }

  monitor(dt: number) {
    if (this.quality !== 'auto') return
    const minScale = this.software ? 0.77 : 0.56
    this.slowTime = clamp(this.slowTime + (dt > 1 / (this.software ? 25 : 36) ? dt : -dt * 1.72), 0, 3)
    if (this.slowTime > (dt > 0.08 ? 0.68 : 1.75) && this.autoScale > minScale) {
      this.autoScale = Math.max(minScale, this.autoScale - 0.16)
      this.slowTime = 0
      this.resize('auto')
    }
  }

  async prepare(spot: Spot) {
    if (this.spotID === spot.id) return
    const [sky, n, foam] = await loadOcean(spot.id)
    const env = environment(spot, sky)
    if (!this.env) {
      this.env = env
      this.sea = new Sea(env, n, foam)
      this.athlete = new Athlete(env)
      this.spray = new Spray(env, foam)
      this.board.add(this.athlete.body)
      this.scene.add(makeSky(env), this.sea.mesh)
      this.lens = new Optics(env, foam, n, this.spray, this.camera)
      this.resize(this.quality)
    } else {
      for (const key of Object.keys(env) as (keyof Environment)[]) this.env[key].value = env[key].value
    }
    const p = palettes[spot.id]
    this.light.color.setHex(p.key)
    this.light.intensity = 2.62
    this.light.position.copy(env.uSun.value).multiplyScalar(15)
    this.light.position.y += 5
    this.light.position.x -= 3
    this.skyLight.color.setHex(p.sky)
    this.skyLight.groundColor.setHex(p.bounce)
    this.skyLight.intensity = 2.22
    this.spotID = spot.id
    if (this.renderer.extensions.has('KHR_parallel_shader_compile'))
      await this.renderer.compileAsync(this.scene, this.camera)
    else this.renderer.compile(this.scene, this.camera)
  }

  private rider(ride: Ride, mode: CameraMode, marks: boolean) {
    const { x, wave, distance: s, elapsed: t, turn, air, airPhase: phase, wipeout } = ride
    const y = wave.water(x, s, t)
    const slope = 0.69 * (y - wave.base(s, t))
    const dz = (wave.water(x, s + 0.42, t) - wave.water(x, s - 0.42, t)) / 0.84
    const current = (wave.center(s + 1) - wave.center(s - 1)) * 0.5
    const yaw = -Math.atan(current + ride.lateral / ride.speed) - turn * 0.059
    const jump = Math.sin(phase * Math.PI)
    const rail =
      Math.atan(slope) - 0.12 * turn + 0.176 * jump * Math.cos(phase * Math.PI * 2) + ride.grab * 0.57
    const pitch =
      Math.atan(dz * Math.cos(rail)) + 0.026 + Math.sin(phase * Math.PI * 2) * 0.25 - 0.046 * ride.landing
    const crash = wipeout ? clamp((1.9 - wipeout) * 1.62) : 0
    const reset = wipeout ? smooth(0.49, 0.11, wipeout) : 0
    const fall = crash * (1 - reset)
    this.board.position.set(x, y + 0.046 + air - 0.21 * fall, 0)
    this.board.rotation.set(pitch + fall * 0.26, yaw - ride.spin - fall * 0.47, rail + fall * 0.29, 'ZXY')
    const body = this.athlete.body
    body.visible = mode === 'chase'
    body.position.set(-fall * 0.68, -fall * fall * 0.95, fall * 0.53)
    body.rotation.set(fall * 0.47, fall * 0.12, fall * 1.04)
    this.athlete.update(ride, rail)
    this.sea.update(ride, yaw, marks)
    return { yaw, y }
  }

  private frame(ride: Ride, mode: CameraMode, dt: number, y: number) {
    const { camera } = this
    const { distance: s, wave, x, air, elapsed: t, tuck } = ride
    const portrait = smooth(1.23, 0.56, camera.aspect)
    const center = wave.center(s)
    const tube = smooth(0.52, 0.85, wave.peeling(s - 4, s))
    const lift = smooth(-0.3, 2.1, ride.line)
    const speed = smooth(8, 18, ride.speed)
    const rocking = 0.032 * Math.sin(2.49 * t) + 0.024 * Math.sin(4.35 * t)
    const swing = ride.bank * 0.027
    const chaseZ = mix(4.16, 4.7, portrait) - tuck * 0.19 + air * 0.38 + speed * 0.28
    const cameraX = mix(x - 1.02 - 0.27 * ride.bank - 0.5 * lift, x - 0.5, tube)
    const minX = wave.center(s - chaseZ) - mix(1.63, 2.1, smooth(0.83, 0.96, ride.roll))
    const idealX = mix(cameraX, Math.max(cameraX, minX), tube)
    const idealY = 2.19 + lift * 0.97 + air * 0.57 + rocking - 0.75 * tube - 0.18 * tuck
    this.offset = dt < 0 ? idealX : damp(this.offset, idealX, 7.26, dt)
    this.lift = dt < 0 ? idealY : damp(this.lift, idealY, 6.82, dt)
    if (mode === 'pov') {
      camera.fov = 78 + portrait * 7 + speed * 3
      camera.position.set(x - 0.06, y + 1.33 - 0.39 * tuck + air + 0.03 * Math.sin(t * 5.67), 0.012)
      camera.lookAt(
        x + ride.lateral * 0.28 + (wave.center(s + 8) - center),
        0.42 + lift * 0.55 + air * 0.41,
        -5.22
      )
      camera.rotateZ(0.048 * ride.turn - 0.017 * lift)
    } else {
      camera.fov = 51 + speed * 5.6 + portrait * 13.8 + air * 1.42
      this.offset = mix(this.offset, Math.max(minX, this.offset), tube)
      const floor = wave.water(this.offset, s - chaseZ, t) + 0.53
      camera.position.set(this.offset, Math.max(floor, this.lift), chaseZ)
      const focusX =
        mix(x, center - 0.58, 0.38 - 0.18 * portrait) + 0.11 * ride.turn - tube * 1.16 * (1 - 0.83 * portrait)
      const focusY = 0.995 + 0.67 * lift + 0.65 * air - 0.195 * tube - 0.12 * tuck
      camera.lookAt(focusX, focusY, -2.61)
      camera.rotateZ(swing + rocking * 0.035)
    }
    camera.updateProjectionMatrix()
  }

  private compose(ride: Ride, photo: Photo) {
    const { wave, distance: s, elapsed: t, x } = ride
    const { camera } = this
    const tube = smooth(0.5, 0.83, wave.peeling(s - 3, s))
    const radius = 3.52
    const angle = mix(photo.angle, clamp(photo.angle, -0.63, 0.88), tube)
    const reach = radius * Math.cos(photo.pitch)
    const z = reach * Math.cos(angle)
    const center = wave.center(s - z)
    const cx = clamp(x - reach * Math.sin(angle), center + mix(-11, -1.84, tube), center + 1.98)
    const cz = Math.sqrt(Math.max(0.45, reach * reach - (x - cx) ** 2))
    const focusY = this.board.position.y + 0.73 - 0.19 * ride.tuck - 0.19 * ride.grab
    const upper = wave.base(s - cz, t) + wave.height(s - cz, t) * mix(1.75, 0.71, tube)
    const cy = clamp(focusY + radius * Math.sin(photo.pitch), wave.water(cx, s - cz, t) + 0.31, upper)
    camera.position.set(cx, cy, cz)
    camera.fov = (52 + smooth(1.04, 0.45, camera.aspect) * 22) / photo.zoom
    camera.lookAt(x, focusY, 0)
    camera.updateProjectionMatrix()
  }

  // Capture an uncropped, antialiased still even when dynamic resolution
  // has reduced the framebuffer for play. Restore it before the next paint.
  snapshot(ride: Ride, photo: Photo) {
    const old = this.resolution
    const target = Math.min(3, Math.max(old, Math.sqrt(2_073_600 / (innerWidth * innerHeight))))
    const resize = (ratio: number, small: boolean) => {
      this.renderer.setPixelRatio(ratio)
      this.renderer.getDrawingBufferSize(this.drawingSize)
      this.sea.detail(small)
      this.lens!.resize(this.drawingSize, !small)
      this.show(ride, 'chase', photo)
    }
    try {
      resize(target, false)
      return new Promise<Blob | null>((resolve) => this.renderer.domElement.toBlob(resolve, 'image/png'))
    } finally {
      resize(old, this.reduced)
    }
  }

  show(ride: Ride, mode: CameraMode, photo?: Photo) {
    const dt = this.lastRide === ride ? ride.elapsed - this.lastTime : -1
    this.lastRide = ride
    this.lastTime = ride.elapsed
    const { y, yaw } = this.rider(ride, photo ? 'chase' : mode, !photo)
    if (photo) {
      this.compose(ride, photo)
      this.gates.group.visible = false
    } else {
      this.frame(ride, mode, dt, y)
      this.gates.update(ride)
    }
    this.birds.update(ride.elapsed, ride.distance)
    const scale = 0.5 * this.drawingSize.y * this.camera.projectionMatrix.elements[5]
    this.spray.update(ride, scale, yaw, !this.reduced)
    this.lens!.draw(this.renderer, this.scene, this.camera, ride, !!photo)
  }
}

import {
  DepthTexture,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Texture,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { clamp } from '../play/math.ts'
import type { Ride } from '../play/ride.ts'
import type { Environment } from './light.ts'
import type { Spray } from './spray.ts'
import fragmentShader from './camera.frag?raw'

// Capture the opaque surface once. Spray can then fade at the exact distance
// to the wave rather than cutting hard horizontal slices through the water.
export class Optics {
  private output = new Scene()
  private buffer: WebGLRenderTarget
  private layer: ShaderMaterial
  private spray: Spray
  constructor(env: Environment, foam: Texture, ripple: Texture, spray: Spray, cam: PerspectiveCamera) {
    const depthTexture = new DepthTexture(1, 1)
    this.buffer = new WebGLRenderTarget(1, 1, { depthTexture, colorSpace: SRGBColorSpace })
    this.spray = spray
    const uniforms = spray.dots.material.uniforms
    uniforms.uDepth.value = depthTexture
    uniforms.uRange.value = new Vector2(cam.near, cam.far)
    this.layer = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...env,
        uColor: { value: this.buffer.texture },
        uFoam: { value: foam },
        uNormal: { value: ripple },
        uClock: { value: 0 },
        uWet: { value: 0 },
        uFilm: { value: 0 },
        uRatio: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUV;
        void main(){
          vUV=uv;
          gl_Position=vec4(position.xy,0.,1.);
        }`,
      fragmentShader,
    })
    const plane = new Mesh(new PlaneGeometry(2, 2), this.layer)
    plane.frustumCulled = false
    this.output.add(plane, spray.dots)
  }

  resize(size: Vector2, antialias: boolean) {
    const samples = antialias ? 2 : 0
    if (samples !== this.buffer.samples) {
      this.buffer.dispose()
      this.buffer.samples = samples
    }
    this.buffer.setSize(size.x, size.y)
    this.layer.uniforms.uRatio.value = size.x / size.y
  }

  draw(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, ride: Ride, photo = false) {
    const uniforms = this.layer.uniforms
    const age = ride.wipeout > 0 ? 1.9 - ride.wipeout : 0
    uniforms.uClock.value = ride.elapsed
    uniforms.uWet.value = clamp((age - 0.19) * 2.64) * clamp((ride.wipeout - 0.06) * 2.08)
    uniforms.uFilm.value = photo ? 0 : Math.max(ride.landing, clamp(age * 2)) * 0.69
    this.spray.dots.material.uniforms.uAbove.value = 1 - uniforms.uWet.value
    gl.setRenderTarget(this.buffer)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    gl.render(this.output, camera)
  }
}

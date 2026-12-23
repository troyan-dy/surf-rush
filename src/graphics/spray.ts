import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial, Texture } from 'three'
import { clamp, randomSource, smooth } from '../play/math.ts'
import type { Ride } from '../play/ride.ts'
import type { Environment } from './light.ts'

const vertexShader = `
  attribute vec3 state;
  uniform float uScale;
  uniform float uAbove;
  varying vec3 vState;
  varying float vSun;
  varying vec2 vParticle;
  uniform vec3 uSun;
  void main() {
    vec4 pos=viewMatrix*vec4(position,1.);
    gl_Position=projectionMatrix*pos;
    float size=state.x*uScale/max(.04,-pos.z);
    vParticle=vec2(-pos.z,state.x);
    gl_PointSize=clamp(size,1.,208.);
    vState=vec3(state.y*uAbove*smoothstep(.22,1.,-pos.z)*min(1.,size),state.z,fract(float(gl_VertexID)*.1372));
    vSun=pow(max(0.,dot(normalize(position-cameraPosition),uSun)),4.);
  }`
const fragmentShader = `
  varying vec3 vState;
  varying float vSun;
  varying vec2 vParticle;
  uniform vec3 uSunlight;
  uniform vec3 uHaze;
  uniform sampler2D uFoam;
  uniform sampler2D uDepth;
  uniform vec2 uRange;
  void main(){
    vec2 p=gl_PointCoord-.5;
    float d=4.*dot(p,p);
    if(d>1.) discard;
    float depth=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).x;
    float distanceToSea=uRange.x*uRange.y/(uRange.y-depth*(uRange.y-uRange.x));
    float fog=smoothstep(-.012,vParticle.y*.75,distanceToSea-vParticle.x);
    if(fog<.01) discard;
    float mist=vState.y;
    float alpha;
    if(mist>.5) {
      vec2 uv=gl_PointCoord*.24+vec2(vState.z,fract(vState.z*51.19));
      vec3 n=texture2D(uFoam,uv).rgb;
      float cloud=.61*n.r+.89*n.g+.25*n.b;
      alpha=smoothstep(.37,.99,cloud-.48*d)*pow(1.-d,1.39);
    } else {
      alpha=1.-smoothstep(.096,1.,d);
    }
    vec3 tint=mix(vec3(.86,.95,1.), uSunlight,.26+.36*vSun);
    vec3 color=mix(uHaze,tint,.79)+.13*vSun+.27*(1.-mist)*vState.z;
    gl_FragColor=vec4(color,alpha*vState.x*fog);
  }`

interface Drop {
  x: number
  y: number
  s: number
  vx: number
  vy: number
  vs: number
  life: number
  born: number
  size: number
  mist: number
  alpha: number
}

export class Spray {
  private rng = randomSource(48603)
  private positions = new Float32Array(15000 * 3)
  private states = new Float32Array(15000 * 3)
  private count = 0
  private last = -1
  private pool: Drop[] = []
  private active = 0
  private previousFall = false
  private seeds = Array.from({ length: 6300 }, () => Array.from({ length: 7 }, () => this.rng()))
  readonly dots: Points<BufferGeometry, ShaderMaterial>
  constructor(env: Environment, foam: Texture) {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(this.positions, 3).setUsage(DynamicDrawUsage))
    geo.setAttribute('state', new BufferAttribute(this.states, 3).setUsage(DynamicDrawUsage))
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        ...env,
        uScale: { value: 1 },
        uFoam: { value: foam },
        uDepth: { value: null },
        uRange: { value: null },
        uAbove: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
    })
    this.dots = new Points(geo, material)
    this.dots.frustumCulled = false
    this.dots.renderOrder = 5
  }

  private add(x: number, y: number, z: number, size: number, alpha: number, mist: number) {
    const i = this.count * 3
    if (i >= this.positions.length || alpha < 0.007) return
    this.positions[i] = x
    this.positions[i + 1] = y
    this.positions[i + 2] = z
    this.states[i] = size
    this.states[i + 1] = alpha
    this.states[i + 2] = mist
    this.count++
  }

  // Positions are stable in wave space, so wind-blown droplets do not swim
  // with the camera. Each seed repeats well beyond the visible spray field.
  private crest(ride: Ride, high: boolean) {
    const { wave, elapsed: t, distance: m } = ride
    for (let i = 0; i < (high ? this.seeds.length : 3300); i++) {
      const data = this.seeds[i]
      const cycle = t * (1.16 + 1.6 * data[4]) + data[1]
      const age = cycle - Math.floor(cycle)
      const location = data[0] * 79
      const z = m - location - Math.floor((m - location - 5) / 79) * 79 - 79
      const s = m - z
      if (z > 4.5 || z < -72) continue
      const lip = wave.lip(s, t, m)
      const mist = i % 3 === 0 ? 1 : 0
      const barrel = smooth(0.74, 0.97, lip.roll)
      const wind = data[3] - 0.45,
        jet = data[5]
      const falling = i % 4 === 0
      const edgeX = lip.x + 0.12 * Math.sin(s * 3.26 + t)
      const edgeY =
        lip.y +
        0.046 * Math.sin(s * 6.56 + t * 3) +
        0.064 * Math.sin(s * 4.4 - t * 4.9) +
        0.096 * Math.sin(s * 2.37 - t * 3.01)
      const impact = smooth(0.87, 0.953, lip.roll)
      if (impact > 0.01 && z > -18) {
        const height = wave.base(s, t) + 0.07 + age * (1 - age) * jet * 2.4
        const burst = edgeX + 0.28 + age * (0.31 + data[6] * 0.79) + wind * 0.34
        const power = impact * smooth(0, 0.09, age) * smooth(1, 0.51, age)
        this.add(
          burst,
          height,
          z - 0.19 * jet,
          mist ? 0.42 + 0.83 * data[2] : 0.01 + 0.045 * jet,
          power * (mist ? 0.49 : 0.9),
          mist
        )
      }
      let x = edgeX + wind * 0.36 + age * (wind * 1.65 + 0.46 - barrel * 0.43)
      let y = edgeY + age * (jet * 2.1 - 0.16) - age * age * 1.52 + 0.08 * wind
      if (falling) {
        x = edgeX - (0.32 + jet * 0.68) * age + wind * 0.26
        y = edgeY - age * age * (1.18 + jet * 2.46)
      }
      if (barrel > 0.65 && !falling) {
        y += 0.49 * barrel
        x += age * jet * 1.16
        y += age * jet * 0.79
      }
      const fade = smooth(0, 0.086, age) * smooth(1, 0.51, age) * smooth(-72, -36, z)
      const size = mist
        ? (0.21 + 0.66 * data[2]) * (1 + age * 0.47 + barrel * 0.42)
        : 0.011 + 0.046 * data[2] ** 2
      this.add(x, y, z + (data[6] - 0.5) * age, size, fade * (mist ? 0.38 - 0.21 * barrel : 0.83), mist)
    }
  }

  private eject(ride: Ride, dt: number, yaw: number, high: boolean) {
    const { distance: s, wave, elapsed: t, x, turn, landing, air } = ride
    const random = this.rng
    const crash = ride.wipeout > 1.12
    const splash = crash && !this.previousFall
    this.previousFall = crash
    const count = Math.floor(
      (high ? 1 : 0.52) *
        ((air < 0.14 ? dt * 3100 * (1 + Math.abs(turn) * 0.68 + landing * 2.1) : 0) + (splash ? 2400 : 0))
    )
    const sn = Math.sin(yaw),
      cs = Math.cos(yaw)
    for (let j = 0; j < count && this.active < 7700; j++) {
      const i = this.active++
      const q =
        this.pool[i] ??
        (this.pool[i] = {
          x: 0,
          y: 0,
          s: 0,
          born: 0,
          life: 0,
          vx: 0,
          vy: 0,
          vs: 0,
          size: 0,
          mist: 0,
          alpha: 0,
        })
      const side = random() > 0.5 ? 1 : -1
      const u = random()
      const along = -0.11 + u * 0.88
      const edge = (0.245 - 0.096 * u) * side
      const intensity = 1 + Math.max(0, -turn * side) * 1.6 + landing * 1.18
      q.x = x + edge * cs + along * sn
      q.s = s + edge * sn - along + random() * 0.09
      q.y = wave.water(q.x, q.s, t) + 0.019
      const power = crash ? 3.6 : intensity
      q.born = t - random() * dt
      q.mist = random() > 0.77 ? 1 : 0
      q.life = (0.19 + random() * 0.35) * (crash ? 1.77 : 1)
      q.size = q.mist ? 0.064 + random() * 0.195 : 0.005 + random() ** 3 * 0.022
      q.alpha = (q.mist ? 0.47 : 0.94) * (0.43 + random() * 0.71)
      q.vx = power * side * (0.57 + random() * 2.6)
      q.vy = power * (0.35 + random() ** 1.7 * 2.26) + 0.45
      q.vs = ride.speed * (0.04 + random() * 0.74)
      if (crash) {
        q.vs -= random() * 6
        q.size *= 2.6
      }
    }
  }

  update(ride: Ride, scale: number, yaw: number, high: boolean) {
    this.count = 0
    const now = ride.elapsed
    let dt = now - this.last
    if (dt < 0 || dt > 0.32 || this.last < 0) {
      this.active = 0
      dt = 0.045
    }
    this.last = now
    this.crest(ride, high)
    this.eject(ride, dt, yaw, high)
    for (let i = this.active - 1; i >= 0; i--) {
      const q = this.pool[i]
      const age = now - q.born
      const phase = age / q.life
      if (phase >= 1) {
        this.pool[i] = this.pool[--this.active]
        this.pool[this.active] = q
        continue
      }
      const size = q.size * (q.mist ? 1 + phase * 1.69 : 1)
      this.add(
        q.x + q.vx * age,
        q.y + q.vy * age - 5.15 * age * age,
        ride.distance - q.s - q.vs * age,
        size,
        q.alpha * clamp((1 - phase) * 1.41),
        q.mist
      )
    }
    this.dots.material.uniforms.uScale.value = scale
    this.dots.geometry.setDrawRange(0, this.count)
    this.dots.geometry.attributes.position.needsUpdate = true
    this.dots.geometry.attributes.state.needsUpdate = true
  }
}

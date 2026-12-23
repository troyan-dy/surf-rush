import { clamp, damp, mix, smooth } from './math.ts'
import { type Spot, type Mode, roundTime } from './spots.ts'
import { Wave } from './waves.ts'

export const step = 1 / 120
export type Input = { turn: number; tuck: boolean; jump: boolean }
export type RideEvent =
  | { kind: 'score'; points: number; name: string; combo: number }
  | { kind: 'miss' | 'jump' | 'splash' | 'crash' | 'finish' | 'recover' }
export type Trouble = '' | 'edge' | 'outside' | 'low' | 'ceiling'
export interface Gate {
  distance: number
  line: number
  width: number
  state: 'ahead' | 'passed' | 'missed'
}

function makeGate(n: number, wave: Wave): Gate {
  const spot = wave.spot
  const lines = [-0.9, 1, -3.1, -0.4, 0.94, -2.6, 0.35, -3.45, 0.74, -1.86]
  const distance = 33 + n * (spot.pace * 3.64) + 2.8 * Math.sin(n * 1.99)
  let line = lines[n === 0 ? 0 : (n + spot.offset) % lines.length]
  if (wave.roll(distance) > 0.72) line = clamp(line, -1.45, 0.1)
  return { distance, line, width: spot.gap, state: 'ahead' }
}

// State advances in fixed steps, independently of display refresh rate.
export class Ride {
  readonly wave: Wave
  readonly mode: Mode
  readonly gates: Gate[] = []
  readonly events: RideEvent[] = []
  elapsed = 0
  distance = 0
  finished = false
  line = -0.9
  speed = 0
  lateral = 0
  turn = 0
  tuck = 0
  bank = 0
  pump = 0
  air = 0
  airTime = 0
  airtimeTotal = 0
  spin = 0
  spinDir = 0
  launchSide = 0
  landing = 0
  danger = 0
  trouble: Trouble = ''
  wipeout = 0
  grace = 0
  score = 0
  combo = 0
  chain = 0
  comboLeft = 0
  bestCombo = 1
  passed = 0
  attempted = 0
  airs = 0
  crashes = 0
  tube = 0
  timeInTube = 0
  currentTube = 0
  longestTube = 0
  unbroken = 0
  longestRun = 0
  private grabbed = false
  private nextTubeAward = 1
  private nextGate = 0
  private edgeTurn = 0
  private turnCooldown = 0
  private airCooldown = 0
  private jumpHeld = false

  constructor(spot: Spot, mode: Mode) {
    this.wave = new Wave(spot)
    this.mode = mode
    this.speed = spot.pace
    if (mode === 'score') {
      while (this.gates.length < 6) this.gates.push(makeGate(this.nextGate++, this.wave))
    }
  }

  get x() {
    return this.wave.center(this.distance) + this.line
  }
  get remaining() {
    return Math.max(0, roundTime - this.elapsed)
  }
  get roll() {
    return this.wave.roll(this.distance)
  }
  get airPhase() {
    return this.airtimeTotal ? this.airTime / this.airtimeTotal : 0
  }
  get grab() {
    return this.tuck * smooth(0.11, 0.42, this.airPhase) * smooth(0.91, 0.67, this.airPhase)
  }
  get upcoming() {
    return this.gates.find((g) => g.state === 'ahead')
  }
  get approachingTube() {
    const spot = this.wave.spot
    const toTube = spot.section - spot.tube - 35 - this.wave.phase(this.distance)
    return toTube >= 0 && toTube < this.speed * 3.6
  }

  private clearCombo() {
    this.chain = 0
    this.combo = 0
    this.comboLeft = 0
  }

  private award(name: string, base: number) {
    this.chain++
    this.combo = Math.min(5, 1 + Math.floor(this.chain / 3))
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.comboLeft = 5.3
    const points = Math.round(base * this.combo)
    this.score += points
    this.events.push({ kind: 'score', name, points, combo: this.combo })
  }

  private course() {
    if (this.mode === 'free') return
    const gate = this.upcoming
    if (!gate || this.distance < gate.distance) return
    this.attempted++
    if (Math.abs(this.line - gate.line) <= gate.width * 0.5 && !this.wipeout) {
      this.passed++
      gate.state = 'passed'
      this.award('Ворота', 150)
    } else {
      gate.state = 'missed'
      this.clearCombo()
      if (!this.wipeout) this.events.push({ kind: 'miss' })
    }
    if (this.gates[0].state !== 'ahead' && this.gates[1].state !== 'ahead') this.gates.shift()
    this.gates.push(makeGate(this.nextGate++, this.wave))
  }

  private crash() {
    this.wipeout = 1.9
    this.crashes++
    this.clearCombo()
    this.danger = 0
    this.trouble = ''
    this.air = this.airTime = this.airtimeTotal = this.spin = 0
    this.edgeTurn = 0
    this.unbroken = 0
    this.currentTube = 0
    this.nextTubeAward = 1
    this.events.push({ kind: 'crash' })
  }

  private safety(dt: number) {
    this.tube = smooth(0.73, 0.94, this.roll)
    const inTube = this.roll > 0.84
    this.trouble =
      this.line > (inTube ? 1.28 : 1.95)
        ? 'edge'
        : this.line < (inTube ? -2.55 : -4.85)
          ? 'outside'
          : inTube && this.air > 0.5
            ? 'ceiling'
            : inTube && this.tuck < 0.48
              ? 'low'
              : ''
    if (this.trouble && !this.grace) {
      const rate = this.trouble === 'ceiling' ? 2.7 : this.trouble === 'low' ? 0.61 : 0.79
      this.danger = clamp(this.danger + dt * rate * (1 + this.wave.spot.offset * 0.09))
    } else {
      this.danger = Math.max(0, this.danger - dt * 1.52)
    }
    if (this.danger >= 1) {
      this.crash()
      return
    }
    if (inTube && !this.trouble && this.air === 0) {
      this.currentTube += dt
      this.timeInTube += dt
      this.longestTube = Math.max(this.currentTube, this.longestTube)
      if (this.currentTube >= this.nextTubeAward) {
        this.award('Труба · ' + this.nextTubeAward + ' с', 125)
        this.nextTubeAward++
      }
    } else {
      if (!inTube && this.currentTube > 1.5) this.award('Выход из трубы', 225)
      this.currentTube = 0
      this.nextTubeAward = 1
    }
  }

  private surf(dt: number, input: Input) {
    const airborne = this.airtimeTotal > 0
    const spot = this.wave.spot
    this.tuck = damp(this.tuck, input.tuck ? 1 : 0, 9.5, dt)
    this.turn = damp(this.turn, clamp(input.turn, -1, 1), 8.6, dt)
    this.bank = damp(this.bank, this.turn - this.lateral * 0.056, 6.7, dt)
    this.pump = Math.max(0, this.pump - 0.38 * dt)
    this.turnCooldown = Math.max(0, this.turnCooldown - dt)
    this.airCooldown = Math.max(0, this.airCooldown - dt)
    this.landing = Math.max(0, this.landing - dt * 3.1)
    this.grace = Math.max(0, this.grace - dt)

    const descent = -this.lateral * smooth(-3, 1.65, this.line)
    const resistance = smooth(-3.55, -5.05, this.line)
    const cruise = spot.pace * (1 + this.pump * 0.18 + this.tuck * 0.145 - resistance * 0.24)
    this.speed = damp(
      this.speed,
      cruise + 0.67 * descent - Math.abs(this.turn) * 0.38,
      airborne ? 0.32 : 1.66,
      dt
    )
    // A soft edge keeps the wave recoverable without steering for the player.
    const pocket = smooth(0.68, 0.95, this.roll)
    const slope =
      smooth(0.74, 2.32, this.line) - smooth(-3.48 + 1.71 * pocket, -5.49 + 2.55 * pocket, this.line)
    const sideSpeed = 4.9 + (this.speed - spot.pace) * 0.22
    const target = sideSpeed * this.turn * (1 - 0.18 * this.tuck) - slope * 4.55
    this.lateral = damp(
      this.lateral,
      airborne ? this.turn * 1.45 - slope * 2.8 : target,
      airborne ? 3.6 : 6.4,
      dt
    )
    this.line = clamp(this.line + this.lateral * dt, -5.45 + 2.48 * pocket, 2.23)

    if (!airborne && !this.turnCooldown) {
      if (this.line > 0.69 && this.lateral > 1.42) this.edgeTurn = 1
      if (this.line < -2.55 && this.lateral < -1.48) this.edgeTurn = -1
      if (this.edgeTurn && (this.edgeTurn * this.line < 0.2 || this.danger > 0.26)) this.edgeTurn = 0
      if (this.edgeTurn && this.edgeTurn * this.lateral < -1.62 && this.edgeTurn * this.turn < -0.53) {
        this.award(this.edgeTurn === 1 ? 'Катбэк' : 'Боттом-тёрн', this.edgeTurn === 1 ? 180 : 120)
        this.pump = 1
        this.turnCooldown = 1.27
        this.edgeTurn = 0
      }
    }

    if (input.jump && !this.jumpHeld && !airborne && !this.airCooldown) {
      this.airtimeTotal = 0.8 + 0.25 * smooth(-2, 1.9, this.line) + 0.1 * this.pump
      this.airTime = 0
      this.grabbed = false
      this.launchSide = this.line
      this.spinDir = Math.abs(input.turn) > 0.28 ? Math.sign(input.turn) : 0
      this.edgeTurn = 0
      this.events.push({ kind: 'jump' })
    }
    if (this.airtimeTotal) {
      this.airTime += dt
      const t = clamp(this.airPhase)
      this.air = 0.5 * 10.1 * this.airtimeTotal ** 2 * t * (1 - t)
      if (this.grab > 0.84) this.grabbed = true
      if (t < 0.18 && !this.spinDir && Math.abs(input.turn) > 0.38) this.spinDir = Math.sign(input.turn)
      this.spin = this.spinDir * Math.PI * 2 * smooth(0.09, 0.94, t)
      if (t >= 1) {
        this.air = this.airTime = this.airtimeTotal = this.spin = 0
        this.landing = 1
        this.airCooldown = 0.72
        this.events.push({ kind: 'splash' })
        if (this.danger < 0.45 && !this.trouble) {
          this.airs++
          const high = this.launchSide > 0.65
          const trick = this.grabbed
            ? this.spinDir
              ? 'Грэб 360°'
              : 'Грэб'
            : this.spinDir
              ? 'Вращение 360°'
              : high
                ? 'Эйр с гребня'
                : 'Эйр'
          this.award(trick, (this.spinDir ? 230 : 110) + (high ? 130 : 0) + (this.grabbed ? 95 : 0))
        }
      }
    }
    this.safety(dt)
  }

  tick(input: Input, dt = step) {
    if (this.finished) return
    this.elapsed += dt
    if (this.comboLeft > 0) {
      this.comboLeft -= dt
      if (this.comboLeft <= 0) this.clearCombo()
    }
    if (this.wipeout > 0) {
      this.wipeout = Math.max(0, this.wipeout - dt)
      this.speed = damp(this.speed, 4.4, 3, dt)
      this.turn = this.lateral = this.bank = this.pump = 0
      if (this.wipeout < 1.25) this.line = mix(-0.95, this.line, Math.exp(-dt * 5.8))
      if (this.wipeout === 0) {
        this.events.push({ kind: 'recover' })
        this.grace = 1.75
      }
    } else {
      this.surf(dt, input)
    }
    this.jumpHeld = input.jump
    this.distance += this.speed * dt
    if (!this.wipeout) {
      this.unbroken += this.speed * dt
      this.longestRun = Math.max(this.unbroken, this.longestRun)
    }
    this.course()
    if (this.mode === 'score' && this.elapsed >= roundTime) {
      this.finished = true
      this.events.push({ kind: 'finish' })
    }
  }
}

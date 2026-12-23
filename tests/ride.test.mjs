import test from 'node:test'
import assert from 'node:assert/strict'
import { clamp } from '../src/play/math.ts'
import { Ride, step } from '../src/play/ride.ts'
import { spots, roundTime } from '../src/play/spots.ts'
import { Wave } from '../src/play/waves.ts'

const idle = { turn: 0, tuck: false, jump: false }
function run(ride, seconds, control = () => idle) {
  const events = []
  for (let i = 0; i < Math.round(seconds / step); i++) {
    ride.tick(control(ride, i))
    events.push(...ride.events)
    ride.events.length = 0
  }
  return events
}

for (const spot of spots) {
  test(spot.id + ': continuous surface, finite fluid heights and lip across sections', () => {
    const wave = new Wave(spot)
    for (let i = -500; i < 12000; i++) {
      const s = i * 0.1
      const x = wave.center(s)
      const lip = wave.lip(s, s * 0.08)
      assert.ok(lip.roll > 0.06 && lip.roll < 1)
      assert.ok(Math.abs(wave.roll(s + 0.01) - wave.roll(s)) < 0.001)
      assert.ok(Number.isFinite(lip.x + lip.y))
      assert.ok(wave.water(x + 1, s, 0) > wave.water(x - 1, s, 0))
    }
  })

  test(spot.id + ': achievable gates, tube ride, jumps, combos, finish and frozen results', () => {
    const ride = new Ride(spot, 'score')
    const events = run(ride, roundTime + 0.5, (r, i) => {
      const error = r.upcoming.line - r.line - r.lateral * 0.17
      return {
        turn: clamp(error * 2, -1, 1),
        tuck: r.roll > 0.62 || r.approachingTube,
        jump: i % 563 === 42 && r.roll < 0.42 && !r.approachingTube,
      }
    })
    assert.equal(ride.finished, true)
    assert.equal(ride.remaining, 0)
    assert.ok(ride.elapsed < roundTime + step * 1.1)
    assert.equal(events.filter((e) => e.kind === 'finish').length, 1)
    assert.equal(ride.crashes, 0)
    assert.ok(ride.attempted > 20)
    assert.equal(ride.passed, ride.attempted)
    assert.ok(ride.longestTube > 3)
    assert.ok(ride.airs > 2)
    assert.equal(ride.bestCombo, 5)
    assert.equal(
      ride.score,
      events.reduce((a, e) => a + (e.points ?? 0), 0)
    )
    const result = JSON.stringify(ride)
    run(ride, 2)
    assert.equal(JSON.stringify(ride), result)
  })

  test(spot.id + ': failing to duck breaks the chain, wipes out and recovers', () => {
    const ride = new Ride(spot, 'score')
    const events = run(ride, 22)
    assert.ok(events.some((e) => e.kind === 'crash'))
    assert.ok(events.some((e) => e.kind === 'recover'))
    assert.ok(ride.crashes > 0)
    assert.ok(ride.passed < ride.attempted)
    assert.ok(ride.score < 3000)
  })
}

test('holding jump triggers one launch, turning triggers a 360 and a second landing', () => {
  const ride = new Ride(spots[0], 'free')
  run(ride, 3, () => ({ ...idle, jump: true }))
  assert.equal(ride.airs, 1)
  assert.equal(ride.air, 0)
  run(ride, 0.15)
  const events = run(ride, 2, (_, i) => ({ ...idle, turn: i < 12 ? 1 : 0, jump: i === 0 }))
  assert.equal(ride.airs, 2)
  assert.equal(ride.spin, 0)
  assert.ok(events.some((e) => e.kind === 'score' && e.name.includes('360')))
})

test('free ride lasts beyond the timed heat with no buoys and with scoring intact', () => {
  const r = new Ride(spots[1], 'free')
  run(r, 230, () => ({ ...idle, tuck: true }))
  assert.equal(r.finished, false)
  assert.ok(r.distance > 2000)
  assert.ok(r.gates.length === 0)
  assert.ok(r.score > 0)
  assert.equal(r.crashes, 0)
})

test('sustained steering to either edge is risky, reversing before the lip scores a turn', () => {
  for (const dir of [-1, 1]) {
    const risk = new Ride(spots[0], 'free')
    run(risk, 3, () => ({ ...idle, turn: dir }))
    assert.equal(risk.crashes, 1)
    const ride = new Ride(spots[0], 'free')
    const events = run(ride, 1.3, (_, i) => ({ ...idle, turn: i < 88 ? dir : -dir }))
    assert.ok(ride.crashes === 0)
    assert.ok(events.some((e) => e.kind === 'score' && e.name === (dir === 1 ? 'Катбэк' : 'Боттом-тёрн')))
  }
})

test('grabs require tucking in the air and are paid only after a safe landing', () => {
  const ride = new Ride(spots[0], 'free')
  run(ride, 0.46, (_, i) => ({ turn: i < 18 ? 1 : 0, tuck: true, jump: i === 0 }))
  assert.ok(ride.grab > 0.85)
  assert.ok(ride.air > 0.7)
  assert.equal(ride.score, 0)
  const score = run(ride, 1).find((e) => e.kind === 'score')
  assert.equal(score.name, 'Грэб 360°')
  assert.ok(score.points > 230)
  assert.equal(ride.airs, 1)
})

test('free distance tracks the longest clean stretch and resets on each wipeout', () => {
  const r = new Ride(spots[0], 'free')
  run(r, 5)
  const before = r.unbroken
  run(r, 3, () => ({ ...idle, turn: -1 }))
  assert.ok(r.crashes === 1)
  assert.ok(r.longestRun > before)
  assert.equal(r.unbroken, 0)
  run(r, 2)
  assert.ok(r.unbroken > 0 && r.unbroken < r.longestRun)
})

test('the barrel touches the water at the peak with an exit ahead', () => {
  for (const spot of spots) {
    const wave = new Wave(spot)
    const peak = spot.section - spot.tube * 0.52 - 35
    const lip = wave.lip(peak, 7.3, peak)
    assert.ok(lip.y < wave.water(lip.x, peak, 7.3))
    assert.ok(wave.lip(peak + 16, 7.3, peak).roll < 0.5)
  }
})

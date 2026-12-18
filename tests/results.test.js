import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newMatch, addPilot, step, SPEED, STEP } from '../src/sim.js'
import { standings, rewards } from '../src/results.js'

function setup(n = 3) {
  const roster = []
  for (let i = 0; i < n; i++) addPilot(roster, String(i), 'Pilota' + i, i)
  return newMatch(roster, 0)
}

test('Round stats ignore countdown, accumulate across respawns and freeze after elimination', () => {
  const s = setup()
  const [p, q, r] = s.riders
  step(s, {})
  assert.equal(p.survival, 0)
  assert.equal(p.distance, 0)
  s.t = 0
  Object.assign(p, {
    x: s.arena.launchers[0].x - 8.1,
    z: s.arena.launchers[0].z,
    a: Math.PI / 2,
  })
  step(s, { 0: { throttle: true } })
  const initialDistance = p.distance
  const peak = p.topSpeed
  assert.equal(p.deaths, 1)
  assert.ok(peak > SPEED.min)
  while (p.wait > 0) step(s, {})
  assert.equal(p.distance, initialDistance)
  step(s, {})
  assert.equal(p.distance, initialDistance + SPEED.min * STEP)
  assert.equal(p.topSpeed, peak)
  p.lives = 1
  Object.assign(p, {
    x: s.arena.launchers[0].x - 8.1,
    z: s.arena.launchers[0].z,
    a: Math.PI / 2,
  })
  step(s, {})
  assert.equal(p.lives, 0)
  const frozen = standings(s.riders).find((x) => x.id === p.id)
  for (let i = 0; i < 80; i++) step(s, {})
  assert.ok(q.survival > p.survival && r.survival > p.survival)
  assert.deepEqual(
    standings(s.riders).find((x) => x.id === p.id),
    frozen,
  )
})

test('Only successful activations count, including one turbo held for many frames', () => {
  const s = setup()
  s.t = 0
  const [p, q, r] = s.riders
  Object.assign(p, { power: 'turbo', energy: 100 })
  Object.assign(q, { power: 'jump', air: true, y: 3 })
  r.power = 'shield'
  const pressed = { 0: { action: 1 }, 1: { action: 1 }, 2: { action: 1 } }
  for (let i = 0; i < 20; i++) step(s, pressed)
  assert.deepEqual(
    s.riders.map((p) => p.powers),
    [1, 0, 1],
  )
  q.air = false
  step(s, { 1: { action: 2 } })
  assert.equal(q.powers, 1)
  assert.equal(standings(s.riders)[0].topSpeed, Math.round(p.speed * 3.6))
})

test('Ranking prioritizes survival over hits, resolves equal eliminations, and marks retirements', () => {
  const { riders } = setup(5)
  const [a, b, c, d, e] = riders
  Object.assign(a, { lives: 0, survival: 44, kills: 4 })
  Object.assign(b, { lives: 0, survival: 45.1, kills: 1 })
  Object.assign(c, { lives: 0, survival: 45.1, kills: 2 })
  Object.assign(d, { lives: 0, survival: 48, kills: 6, retired: true })
  Object.assign(e, { lives: 1, survival: 48 })
  assert.deepEqual(
    standings(riders).map((p) => p.id),
    [e.id, c.id, b.id, a.id, d.id],
  )
  assert.equal(standings(riders)[4].deaths, 0)
  assert.equal(riders[0], a)
})

test('A simultaneous final crash gives both finalists first place without a victory award', () => {
  const { riders } = setup()
  const [a, b, c] = riders
  Object.assign(a, { lives: 0, survival: 62, kills: 4 })
  Object.assign(b, { lives: 0, survival: 62, kills: 1 })
  Object.assign(c, { lives: 0, survival: 60, kills: 2 })
  const list = standings(riders)
  assert.deepEqual(
    list.map((p) => p.rank),
    [1, 1, 3],
  )
  assert.equal(rewards(list[1], true, list.length).awards[0][1], 'Sul podio')
  assert.equal(rewards(list[1], true, list.length).xp, 70)
})

test('Awards and XP reflect actual performance, and every rematch starts fresh', () => {
  const { riders } = setup(20)
  Object.assign(riders[0], {
    kills: 3,
    powers: 3,
    distance: 2080,
    topSpeed: SPEED.turbo,
  })
  const list = standings(riders)
  assert.equal(list.length, 20)
  assert.equal(rewards(list[0], false, list.length).awards.length, 6)
  assert.equal(rewards(list[0], false, list.length).xp, 150)
  const fresh = newMatch(riders)
  for (const p of fresh.riders) {
    for (const key of [
      'kills',
      'deaths',
      'powers',
      'survival',
      'distance',
      'topSpeed',
    ])
      assert.equal(p[key], 0)
  }
})

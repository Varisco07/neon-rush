import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  newMatch,
  randomGrid,
  step,
  addPilot,
  SIZE,
  SPEED,
  LIFE,
} from '../src/sim.js'

function match() {
  const roster = []
  addPilot(roster, 'one', 'Uno', 0)
  addPilot(roster, 'two', 'Due', 0)
  const game = newMatch(roster, 0)
  game.t = 0.1
  return game
}
test('Only twenty pilots can join, each with a distinct color and three lives', () => {
  const roster = []
  for (let i = 0; i < 22; i++) addPilot(roster, String(i), 'Pilota', 0)
  assert.equal(roster.length, 20)
  assert.equal(new Set(roster.map((p) => p.color)).size, 20)
  assert.ok(newMatch(roster).riders.every((p) => p.lives === 3))
})
test('Opponent crossing a trail loses one life and respawns with temporary protection', () => {
  const game = match(),
    [p, q] = game.riders
  q.trail = [
    { x: 9, z: 120, t: 0, life: 0 },
    { x: 15, z: 120, t: 0, life: 0 },
  ]
  step(game, {})
  assert.equal(p.lives, 2)
  assert.equal(q.lives, 3)
  assert.equal(q.kills, 1)
  assert.equal(game.events.length, 1)
  for (let i = 0; i < 160; i++) step(game, {})
  assert.equal(p.lives, 2)
  assert.ok(p.grace > 0)
  assert.equal(p.wait, 0)
  assert.equal(p.life, 1)
  assert.equal(p.speed, SPEED.min)
})
test('Expired points and gaps after a respawn are safe', () => {
  const game = match(),
    [p, q] = game.riders
  const line = [
    { x: 9, z: 120, t: 0, life: 0 },
    { x: 15, z: 120, t: 0, life: 0 },
  ]
  p.trail = []
  q.trail = [
    ...line.map((a) => ({ ...a, t: -LIFE })),
    line[0],
    { ...line[1], life: 1 },
  ]
  q.life = 1
  step(game, {})
  assert.equal(p.lives, 3)
  assert.equal(q.trail.length, 2)
})
test('Third crash eliminates the rider and ends the match', () => {
  const game = match(),
    [p] = game.riders
  p.lives = 1
  Object.assign(p, { x: 116.9, z: 60, a: Math.PI / 2 })
  step(game, {})
  assert.equal(p.lives, 0)
  assert.equal(game.finished, true)
  const time = game.t
  step(game, {})
  assert.equal(game.t, time)
})
test('Countdown is stationary, then everyone cruises automatically, even with brakes applied', () => {
  const game = match()
  game.t = -3
  const [p, q] = game.riders
  for (let i = 0; i < 179; i++) step(game, {})
  assert.equal(p.speed, 0)
  assert.equal(p.trail.length, 0)
  for (let i = 0; i < 40; i++) step(game, { two: { brake: true } })
  assert.equal(p.speed, SPEED.min)
  assert.equal(q.speed, SPEED.min)
  assert.equal(q.speed * 3.6, 90)
  assert.ok(p.trail.length > 0 && q.trail.length > 0)
  for (let i = 0; i < 100; i++) step(game, { one: { throttle: true } })
  assert.equal(p.speed, SPEED.max)
  assert.equal(p.speed * 3.6, 225)
  assert.equal(p.energy, 100)
  assert.equal(p.boost, false)
  for (let i = 0; i < 100; i++)
    step(game, { one: { brake: true, throttle: true } })
  assert.equal(p.speed, SPEED.min)
  assert.equal(p.lives, 3)
})
test('After releasing the accelerator a rider returns to cruising speed', () => {
  const game = match()
  const [p] = game.riders
  for (let i = 0; i < 55; i++) step(game, { one: { throttle: true } })
  assert.ok(p.speed > SPEED.min)
  for (let i = 0; i < 230; i++) step(game, {})
  assert.equal(p.speed, SPEED.min)
  assert.equal(p.lives, 3)
})
test('Both pilots meet near the center with room to steer in an unattended duel', () => {
  const game = match(),
    [p, q] = game.riders
  for (let i = 0; i < 288; i++) step(game, {})
  assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 25)
  assert.equal(p.power, 'turbo')
  assert.equal(q.power, 'jump')
  assert.ok(game.riders.every((p) => p.lives === 3))
})
test('All 20 start lanes allow at least 5 seconds to steer even at full throttle', () => {
  const roster = []
  for (let i = 0; i < 20; i++) addPilot(roster, 'r' + i, 'Test', i)
  const game = newMatch(roster)
  game.t = 0
  const inputs = Object.fromEntries(
    roster.map((p) => [p.id, { throttle: true }]),
  )
  for (let i = 0; i < 300; i++) step(game, inputs)
  assert.ok(game.riders.every((p) => p.lives === 3))
})
test('Steering a complete circle across the own trail costs a life, not a kill', () => {
  const game = match(),
    p = game.riders[0]
  p.x = 42
  p.z = 15
  for (let i = 0; i < 40; i++) step(game, { one: { throttle: true } })
  for (let i = 0; i < 151; i++) step(game, { one: { throttle: true, turn: 1 } })
  assert.equal(p.lives, 2)
  assert.equal(p.kills, 0)
  assert.equal(game.events[0].who, 'one')
  assert.equal(game.events[0].by, 'one')
  assert.equal(game.events[0].wall, false)
})
test('All 20 riders can run and turn, including bot slots with color indices over 8', () => {
  const roster = []
  for (let i = 0; i < 20; i++) addPilot(roster, 'bot' + i, 'Pilot' + i, i, true)
  const game = newMatch(roster)
  game.t = 0.1
  for (let i = 0; i < 18; i++) step(game, {})
  for (const p of game.riders) {
    assert.ok(p.ai && p.speed > 0 && Number.isFinite(p.x) && p.lives === 3)
  }
})

test('Host and guest share twenty distinct rotated grids and rematches move every pilot', () => {
  const roster = Array.from({ length: 20 }, (_, i) => ({
    id: String(i),
    color: i,
  }))
  const seen = new Set()
  for (let n = 0; n < 20; n++) {
    const grid = randomGrid(-1, () => (n + 0.5) / 20)
    const host = newMatch(roster, grid),
      guest = newMatch(roster, grid)
    assert.deepEqual(host.riders, guest.riders)
    seen.add(host.riders[0].slot)
    assert.equal(new Set(host.riders.map((p) => p.slot)).size, 20)
    const next = newMatch(
      roster,
      randomGrid(grid, () => 0.5),
    )
    assert.ok(next.riders.every((p, i) => p.slot !== host.riders[i].slot))
  }
  assert.equal(seen.size, 20)
})
test('Respawn skips the previous slot, active riders and nearby trail samples', () => {
  const g = match(),
    [p, q] = g.riders
  const available = g.arena.starts
    .map((_, i) => i)
    .filter((i) => i !== p.slot && i !== q.slot)
  const target = available.pop()
  p.wait = 0.001
  q.trail = available.map((i) => ({ ...g.arena.starts[i], life: -1, t: g.t }))
  step(g, {})
  assert.equal(p.slot, target)
  assert.equal(p.speed, SPEED.min)
})

test('A trail is dangerous just before five seconds and safe just after', () => {
  for (const age of [4.95, 5]) {
    const game = match()
    const [p, q] = game.riders
    q.wait = 1 // Keep the rider off the track while its last trail expires.
    q.trail = [9, 15].map((x) => ({ x, z: 120, t: game.t - age, life: 0 }))
    step(game, {})
    assert.equal(p.lives, age < 5 ? 2 : 3)
    assert.equal(q.trail.length, age < 5 ? 2 : 0)
  }
})

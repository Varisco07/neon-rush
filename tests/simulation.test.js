import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newMatch, step, addPilot, SIZE, STEP, LIFE } from '../src/sim.js'

function match() {
  const roster = []
  addPilot(roster, 'one', 'Uno', 0)
  addPilot(roster, 'two', 'Due', 0)
  const game = newMatch(roster)
  game.t = 0.1
  return game
}
test('Only eight pilots can join, each with a distinct color and three lives', () => {
  const roster = []
  for (let i = 0; i < 10; i++) addPilot(roster, String(i), 'Pilota', 0)
  assert.equal(roster.length, 8)
  assert.equal(new Set(roster.map((p) => p.color)).size, 8)
  assert.ok(newMatch(roster).riders.every((p) => p.lives === 3))
})
test('Opponent crossing a trail loses one life and respawns with temporary protection', () => {
  const game = match(),
    [p, q] = game.riders
  q.trail = [
    { x: -3, z: 94, t: 0, life: 0 },
    { x: 3, z: 94, t: 0, life: 0 },
  ]
  step(game, {})
  assert.equal(p.lives, 2)
  assert.equal(q.lives, 3)
  assert.equal(q.kills, 1)
  assert.equal(game.events.length, 1)
  for (let i = 0; i < 160; i++) step(game, {})
  assert.equal(p.lives, 2)
  assert.ok(p.shield > 0)
  assert.equal(p.wait, 0)
  assert.equal(p.life, 1)
})
test('Own trail, expired points and gaps after a respawn are safe', () => {
  const game = match(),
    [p, q] = game.riders
  const line = [
    { x: -3, z: 94, t: 0, life: 0 },
    { x: 3, z: 94, t: 0, life: 0 },
  ]
  p.trail = line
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
  p.z = -SIZE + 1
  step(game, {})
  assert.equal(p.lives, 0)
  assert.equal(game.finished, true)
  const time = game.t
  step(game, {})
  assert.equal(game.t, time)
})
test('Turbo consumes energy, then recharges', () => {
  const game = match(),
    [p] = game.riders
  for (let i = 0; i < 0.7 / STEP; i++) step(game, { one: { boost: true } })
  assert.ok(p.speed > 45)
  const low = p.energy
  assert.ok(low < 1)
  step(game, {})
  assert.ok(p.energy > low)
})

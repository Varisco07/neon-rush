import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MAX_PLAYERS, newMatch, step } from '../src/sim.js'
import { arenaFor, arenaSize, GRID_SLOTS, solid, surface } from '../src/map.js'

function match(count, bots = false) {
  const roster = Array.from({ length: count }, (_, color) => ({
    id: 'r' + color,
    color,
    bot: bots && color > 0,
  }))
  const s = newMatch(roster, 0)
  s.t = 0
  return s
}

test('Each additional pilot expands the arena and keeps every start and pickup on open ground', () => {
  assert.equal(MAX_PLAYERS, GRID_SLOTS)
  assert.equal(arenaSize(2), 158)
  assert.equal(arenaSize(MAX_PLAYERS), 400)
  for (let n = 2; n <= MAX_PLAYERS; n++) {
    const arena = arenaFor(n)
    assert.equal(arena.size, arenaSize(n))
    if (n > 2) assert.ok(arena.size > arenaSize(n - 1))
    for (const { x, z } of [...arena.starts, ...arena.pads]) {
      assert.equal(solid(x, z, 3, arena.size), undefined)
      assert.equal(surface(x, z, arena.launchers).height, 0)
    }
    assert.equal(new Set(match(n).riders.map((p) => p.slot)).size, n)
  }
})

test('A full grid gives even the closest pair 98 m and lets bots launch before pursuing', () => {
  const s = match(20, true)
  for (const p of s.riders)
    for (const q of s.riders) {
      if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) >= 98)
    }
  for (let i = 0; i < 150; i++) step(s, { r0: { throttle: true } })
  for (const p of s.riders) {
    assert.equal(p.lives, 3)
    assert.equal(p.a, s.arena.starts[p.slot].a)
  }
})

test('Walls and respawns stay at their original scale after eliminations and across concurrent games', () => {
  const s = match(20),
    duel = match(2)
  for (const rider of s.riders.slice(2)) rider.lives = 0
  for (const game of [s, duel]) {
    Object.assign(game.riders[0], { x: 157, z: 0, a: Math.PI / 2 })
    step(game, {})
  }
  const p = s.riders[0]
  assert.equal(duel.riders[0].lives, 3)
  assert.ok(Math.sin(duel.riders[0].a) < 0)
  assert.equal(p.lives, 3)
  p.x = 399
  step(s, {})
  assert.equal(s.events.length, 0)
  assert.ok(Math.sin(p.a) < 0)
  assert.equal(p.lives, 3)
  p.wait = 0.001
  step(s, {})
  const start = s.arena.starts[p.slot]
  assert.equal(p.x, start.x)
  assert.equal(p.z, start.z)
  assert.ok(Math.hypot(p.x, p.z) > 300)
})

test('The full arena uses the relocated stations and jump ramps', () => {
  const s = match(20)
  const p = s.riders[0]
  Object.assign(p, s.arena.pads[0])
  step(s, {})
  assert.equal(p.power, 'turbo')
  assert.ok(s.pickups[0].until > 0)
  const ramp = s.arena.launchers[0]
  Object.assign(p, { x: ramp.x, z: ramp.z + 30, a: 0, trail: [] })
  const inputs = { r0: { throttle: true } }
  for (let i = 0; i < 73; i++) step(s, inputs)
  assert.ok(p.air && p.y > 5.2)
  for (let i = 0; i < 70; i++) step(s, inputs)
  assert.equal(p.y, 0)
  assert.equal(p.lives, 3)
})

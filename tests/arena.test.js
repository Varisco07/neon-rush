import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newMatch, step, STEP, SPEED } from '../src/sim.js'
import { arenaFor, launchers, solid, surface } from '../src/map.js'
function match(x = 12, z = 120, a = 0) {
  const game = newMatch(
    [
      { id: 'me', color: 0 },
      { id: 'rival', color: 1 },
    ],
    0,
  )
  game.t = 0
  const [p, q] = game.riders
  Object.assign(p, { x, z, a })
  Object.assign(q, { x: 145, z: 140, a: 0 })
  const run = (n, input = {}) => {
    for (let i = 0; i < n; i++) step(game, { me: input })
  }
  const through = (height = 0) => {
    q.trail = [-4, 4].map((dx) => ({
      x: p.x + dx,
      y: height,
      z: p.z,
      life: -1,
      t: game.t,
    }))
  }
  return { game, p, q, run, through }
}
const forward = { throttle: true }
test('All starts and energy sites sit on the open floor', () => {
  const { starts, pads } = arenaFor(2)
  for (const b of [...starts, ...pads]) {
    assert.equal(solid(b.x, b.z, 3), undefined)
    assert.equal(surface(b.x, b.z).height, b.y || 0)
  }
  assert.equal(new Set(starts.map((p) => p.x + ',' + p.z)).size, 20)
})
test('Turbo is available only after pickup, uses one tap, drains completely and never recharges', () => {
  const { game, p, run } = match()
  assert.equal(p.power, null)
  assert.equal(p.energy, 0)
  run(12, { action: 1 })
  assert.equal(p.speed, SPEED.min)
  run(60, { action: 1, ...forward })
  assert.equal(p.power, 'turbo')
  assert.equal(p.energy, 100)
  assert.equal(p.boost, false)
  run(1, { action: 2 })
  assert.equal(p.power, null)
  assert.equal(p.boost, true)
  assert.equal(p.energy, 100)
  run(90)
  assert.equal(p.speed, SPEED.turbo)
  assert.ok(p.energy < 100)
  run(45, { turn: -1 })
  run(60)
  run(46, { turn: -1 })
  assert.equal(p.energy, 0)
  assert.equal(p.boost, false)
  run(125, { brake: true })
  assert.equal(p.energy, 0)
  assert.equal(p.lives, 3)
  assert.ok(game.pickups[0].until > 0)
})
test('A held shield leaves the next station available to other riders', () => {
  const { game, p, run } = match(90, 55)
  game.pickups[1].pad = 9
  game.pickups[2].pad = 12
  run(1)
  assert.equal(p.power, 'shield')
  run(380)
  assert.ok(p.z < -55)
  assert.equal(p.power, 'shield')
  assert.equal(game.pickups[2].until, 0)
})
test('An active shield blocks pickups, then expires exactly 15 seconds after activation', () => {
  const { game, p, run } = match(90, 143)
  p.power = 'shield'
  game.pickups[2].pad = 12
  run(1, { action: 1 })
  assert.equal(p.shield, 15)
  assert.equal(p.power, null)
  // At 90 km/h the effect lasts longer than a straight across the arena.
  run(550, { action: 1 })
  run(28, { action: 1, turn: -1 })
  run(321, { action: 1 })
  assert.ok(p.shield > 0)
  assert.equal(game.pickups[2].until, 0)
  assert.equal(p.power, null)
  run(1, { action: 1 })
  assert.equal(p.shield, 0)
  assert.equal(p.lives, 3)
})
test('Shield absorbs one crossing, including consecutive contact frames. Next crossing kills', () => {
  const { p, run, through } = match(60, -12)
  run(1)
  through()
  run(1, { action: 1 })
  assert.equal(p.shield, 0)
  run(6)
  assert.equal(p.lives, 3)
  run(1)
  through()
  run(1)
  assert.equal(p.lives, 2)
})
test('Jump clears a trail and cannot be repeated without a fresh pickup', () => {
  const { p, run, through } = match(-12, -60)
  run(1)
  assert.equal(p.power, 'jump')
  run(30, { action: 1, ...forward })
  assert.ok(p.y > 4.5)
  through()
  run(50, forward)
  assert.equal(p.lives, 3)
  assert.equal(p.power, null)
  assert.equal(p.y, 0)
  run(1, { action: 2 })
  assert.equal(p.air, false)
})
test('One station per type, independent respawn times and new locations', () => {
  const { game, p, run } = match(60, -12)
  run(1)
  const item = game.pickups[1],
    start = item.pad
  assert.ok(item.until >= 18 + STEP && item.until <= 32 + STEP)
  p.x = 74
  game.t = item.until - 0.2
  run(1)
  assert.equal(item.pad, start)
  run(15)
  assert.equal(item.until, 0)
  assert.notEqual(item.pad, start)
  assert.equal(new Set(game.pickups.map((o) => o.pad)).size, 3)
})
test('A rider can cross the entire central area in any direction', () => {
  for (let x = -115; x <= 115; x += 2)
    for (let z = -115; z <= 115; z += 2) {
      assert.equal(solid(x, z, 1.28), undefined)
      assert.equal(surface(x, z).height, 0)
    }
})
test('Every peripheral ramp launches and lands the bike at full speed', () => {
  for (const k of launchers) {
    const { p, run } = match(
      k.x + (k.cross ? k.sign * 30 : 0),
      k.z + (k.cross ? 0 : k.sign * 30),
      k.cross ? (-k.sign * Math.PI) / 2 : k.sign > 0 ? 0 : Math.PI,
    )
    run(73, forward)
    assert.ok(p.air && p.y > 5.2)
    run(70, forward)
    assert.equal(p.y, 0)
    assert.equal(p.lives, 3)
  }
})
test('A ramp side impact costs only one life and clears held energy', () => {
  const { game, p, run } = match(60, -12)
  run(1)
  assert.equal(p.power, 'shield')
  Object.assign(p, { x: 114, z: 60, a: Math.PI / 2 })
  run(25, forward)
  assert.equal(game.events[0].obstacle, 'ramp')
  assert.equal(p.lives, 2)
  assert.equal(p.power, null)
  run(175)
  assert.equal(p.lives, 2)
  assert.equal(p.wait, 0)
  assert.equal(p.life, 1)
})
test('Passing through another pickup mid-turbo leaves it available to other riders', () => {
  const { game, p, run } = match(12, 60)
  run(1)
  Object.assign(p, { x: 60, z: -12 })
  run(1, { action: 1 })
  assert.ok(p.boost)
  assert.equal(p.power, null)
  assert.equal(game.pickups[1].until, 0)
})

test('Full turbo clears a ramp and lands before the far wall', () => {
  const { p, run } = match(125, 94)
  p.power = 'turbo'
  p.energy = 100
  run(51, { action: 1 })
  assert.ok(p.air && p.y > 5.2)
  run(75)
  assert.equal(p.speed * 3.6, 324)
  assert.equal(p.lives, 3)
  assert.equal(p.y, 0)
})

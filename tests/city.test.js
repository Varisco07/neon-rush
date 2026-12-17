import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newMatch, step, STEP } from '../src/sim.js'
import {
  DECK,
  PADS,
  STARTS,
  bridges,
  tunnels,
  launchers,
  solid,
  surface,
} from '../src/map.js'
function match(x = 0, z = 161, a = 0) {
  const game = newMatch([
    { id: 'me', color: 0 },
    { id: 'rival', color: 1 },
  ])
  game.t = 0
  const [p, q] = game.riders
  Object.assign(p, { x, z, a })
  Object.assign(q, { x: 300, z: -220 })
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
test('Start positions and pickup sites are clear of buildings and sit on drivable surfaces', () => {
  for (const b of [...STARTS, ...PADS]) {
    assert.equal(solid(b.x, b.z, 3), undefined)
    assert.equal(surface(b.x, b.z, b.y).height, b.y || 0)
  }
  assert.equal(new Set(STARTS.map((p) => p.x + ',' + p.z)).size, 20)
})
test('Turbo is available only after pickup, uses one tap, drains completely and never recharges', () => {
  const { game, p, run } = match()
  assert.equal(p.power, null)
  assert.equal(p.energy, 0)
  run(12, { action: 1 })
  assert.equal(p.speed, 0)
  run(98, { action: 1, ...forward })
  assert.equal(p.power, 'turbo')
  assert.equal(p.energy, 100)
  assert.equal(p.boost, false)
  run(1, { action: 2 })
  assert.equal(p.power, null)
  assert.equal(p.boost, true)
  assert.equal(p.energy, 100)
  run(45)
  assert.ok(p.speed > 50)
  assert.ok(p.energy < 100)
  run(196)
  assert.equal(p.energy, 0)
  assert.equal(p.boost, false)
  run(125)
  assert.equal(p.energy, 0)
  assert.equal(p.lives, 3)
  assert.ok(game.pickups[0].until > 0)
})
test('No second pickup while holding or using a shield. Single-use shield expires at 15s', () => {
  const { game, p, run } = match(96, 0)
  run(1)
  assert.equal(p.power, 'shield')
  Object.assign(p, { x: -96, z: 0 })
  run(1)
  assert.equal(p.power, 'shield')
  assert.equal(game.pickups[2].until, 0)
  run(1, { action: 1 })
  assert.equal(p.shield, 15)
  assert.equal(p.power, null)
  run(899, { action: 1 })
  assert.ok(p.shield > 0)
  assert.equal(p.power, null)
  run(1, { action: 1 })
  assert.equal(p.shield, 0)
  assert.equal(p.power, 'jump')
  assert.equal(p.air, false)
})
test('Shield absorbs one crossing, including consecutive contact frames. Next crossing kills', () => {
  const { p, run, through } = match(96, 0)
  run(1)
  through()
  run(1, { action: 1 })
  assert.equal(p.shield, 0)
  run(6)
  assert.equal(p.lives, 3)
  p.z = 4
  run(1)
  through()
  run(1)
  assert.equal(p.lives, 2)
})
test('Jump clears a trail and cannot be repeated without a fresh pickup', () => {
  const { p, run, through } = match(-96, 0)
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
  const { game, p, run } = match(96, 0)
  run(1)
  const item = game.pickups[1],
    start = item.pad
  assert.ok(item.until >= 22 + STEP && item.until <= 38 + STEP)
  p.x = 74
  game.t = item.until - 0.2
  run(1)
  assert.equal(item.pad, start)
  run(15)
  assert.equal(item.until, 0)
  assert.notEqual(item.pad, start)
  assert.equal(new Set(game.pickups.map((o) => o.pad)).size, 3)
})
test('All elevated spans can be reached from both ends, crossed and exited', () => {
  for (const b of bridges)
    for (const dir of [-1, 1]) {
      const { p, run } = match(
        b.x + (b.cross ? dir * 110 : 0),
        b.z + (b.cross ? 0 : dir * 110),
        b.cross ? (-dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI,
      )
      run(222, forward)
      assert.equal(p.y, DECK)
      run(222, forward)
      assert.equal(p.y, 0)
      assert.equal(p.lives, 3)
    }
})
test('Trail collisions are separated by height above and below a bridge', () => {
  const { p, through, run } = match(0, 0, Math.PI / 2)
  through(DECK)
  run(2)
  assert.equal(p.lives, 3)
  p.y = DECK
  through(0)
  run(2)
  assert.equal(p.lives, 3)
  through(DECK)
  run(1)
  assert.equal(p.lives, 2)
  const under = match(-45, 0, Math.PI / 2)
  under.run(180, forward)
  assert.equal(under.p.y, 0)
  assert.equal(under.p.lives, 3)
})
test('Ride through all tunnels, launch on all kickers, collide with a tower', () => {
  for (const { x, z } of tunnels) {
    const { p, run } = match(x, z + 42)
    run(175, forward)
    assert.equal(p.lives, 3)
    assert.ok(p.z < z - 35)
  }
  for (const k of launchers) {
    const { p, run } = match(
      k.x + (k.cross ? k.sign * 30 : 0),
      k.z + (k.cross ? 0 : k.sign * 30),
      k.cross ? (-k.sign * Math.PI) / 2 : k.sign > 0 ? 0 : Math.PI,
    )
    run(105, forward)
    assert.ok(p.air && p.y > 5.2)
    run(70, forward)
    assert.equal(p.y, 0)
    assert.equal(p.lives, 3)
  }
  const { game, p, run } = match(50, 100)
  run(70, forward)
  assert.equal(p.lives, 2)
  assert.equal(game.events[0].obstacle, 'tower')
})
test('A ramp side impact costs only one life and clears held energy', () => {
  const { game, p, run } = match(96, 0)
  run(1)
  assert.equal(p.power, 'shield')
  Object.assign(p, { x: 14, z: 45, a: -Math.PI / 2 })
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
  const { game, p, run } = match(0, 119)
  run(1)
  Object.assign(p, { x: 96, z: 0 })
  run(1, { action: 1 })
  assert.ok(p.boost)
  assert.equal(p.power, null)
  assert.equal(game.pickups[1].until, 0)
})

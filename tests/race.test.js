import { test } from 'node:test'
import assert from 'node:assert/strict'
import { raceOrder, newRace, raceStep } from '../src/race.js'
import {
  angle,
  LENGTH,
  LAPS,
  LIMIT,
  GRID_TIME,
  gridSpot,
  track,
  HALF,
  boosts,
  RACE_LIFE,
} from '../src/circuit.js'
import { standings } from '../src/results.js'
import { SPEED, LIFE } from '../src/sim.js'

const roster = Array.from({ length: 20 }, (_, color) => ({
  id: String(color),
  color,
  name: 'Test' + color,
  bot: color >= 2,
}))
const go = { 0: { throttle: true }, 1: { throttle: true } }
function duel() {
  const s = newRace(roster.slice(0, 2), 1)
  s.t = 0
  return s
}
function afterQualifying() {
  const s = duel()
  s.riders[0].finish = 25
  s.riders[1].finish = 26
  raceStep(s, {})
  s.t = 4
  return s
}
test('Closed course has no reversed kerbs and all 20 grid slots are distinct', () => {
  assert.deepEqual(track(0), track(LENGTH))
  for (let i = 0; i < LENGTH; i++) assert.ok(Math.abs(track(i).bend) * HALF < 1)
  const spots = roster.map((_, i) => gridSpot(i))
  assert.equal(new Set(spots.map((p) => p.progress)).size, 20)
  assert.ok(spots.every((p) => p.progress < 0 && Math.abs(p.lane) < HALF))
})
function steer(s) {
  return Object.fromEntries(
    s.riders.map((p) => {
      const goal = track(p.progress + 12)
      const delta = angle(Math.atan2(goal.x - p.x, p.z - goal.z) - p.a)
      return [p.id, { throttle: true, turn: Math.sign(delta) }]
    }),
  )
}
test('Heading stays constant away from rails and idle bikes stay still', () => {
  const s = duel(),
    a = s.riders[1].a
  for (let i = 0; i < 90; i++) raceStep(s, { 1: go[1] })
  assert.equal(s.riders[1].a, a)
  assert.equal(s.riders[0].progress, 0)
  assert.ok(s.riders[1].progress < LENGTH)
})
test('Flying lap is private and the faster rider starts first, even if they joined last', () => {
  const s = duel()
  for (let i = 0; i < 1800; i++) raceStep(s, { 1: steer(s)[1] })
  assert.ok(s.qualifying)
  const [slow, fast] = s.riders
  const time = fast.finish
  assert.ok(time > 0 && !slow.finish)
  assert.deepEqual(s.pickups, [])
  assert.equal(fast.trail.length + slow.trail.length, 0)
  for (let i = 0; i < 3300 && s.qualifying; i++) raceStep(s, steer(s))
  assert.equal(s.t, -GRID_TIME)
  assert.equal(fast.qual, time)
  assert.ok(slow.qual > time)
  assert.deepEqual(
    raceOrder(s.riders).map((p) => p.grid),
    [1, 2],
  )
  assert.equal(fast.progress, gridSpot(0).progress)
  assert.equal(fast.distance, 0)
  assert.equal(fast.finish, null)
  assert.equal(s.riders[0].deaths, 0)
})
test('Fresh and expired race trails do not cause crashes', () => {
  assert.equal(RACE_LIFE, 1)
  assert.equal(LIFE, 5)
  for (const age of [0.8, 1]) {
    const s = afterQualifying()
    const [a, b] = s.riders
    a.progress = LENGTH * 2 + 10
    a.grace = 0
    b.wait = 2
    b.trail = [9, 12].map((d) => ({
      ...track(d, a.lane),
      t: s.t - age,
      y: 0,
      life: b.life,
    }))
    raceStep(s, go)
    assert.equal(a.deaths, 0)
    assert.equal(b.kills, 0)
    assert.equal(a.wait, 0)
  }
})
test('Custom lap count ends the race at the selected finish line', () => {
  const s = newRace(roster.slice(0, 2), 1, 2)
  for (let i = 0; i < 10000 && !s.finished; i++) raceStep(s, steer(s))
  assert.ok(s.finished && s.riders.every((p) => p.completed === 2))
})
test('Turbo lanes stay available, boosts accelerate and only one power can be held', () => {
  const s = afterQualifying(),
    p = s.riders[0]
  const pad = s.arena.pads[1]
  Object.assign(p, { progress: pad.d, lane: pad.lane })
  raceStep(s, go)
  assert.equal(p.power, 'turbo')
  assert.equal(s.pickups[1].until, 0)
  Object.assign(p, { progress: s.arena.pads[4].d, lane: 0 })
  raceStep(s, go)
  assert.equal(p.power, 'turbo')
  assert.equal(s.pickups[4].until, 0)
  raceStep(s, { 0: { action: 1 } })
  assert.ok(p.boost)
  assert.equal(p.power, null)
  for (let i = 0; i < 175; i++) raceStep(s, steer(s))
  assert.equal(s.pickups[1].until, 0)
  const q = afterQualifying()
  Object.assign(q.riders[0], {
    progress: boosts[0][0] * LENGTH,
    lane: boosts[0][1],
    speed: SPEED.max,
  })
  raceStep(q, go)
  assert.ok(q.riders[0].speed > SPEED.max)
})
test('20 riders finish five complete laps and the classification uses the finish line, not kills', () => {
  const s = newRace(roster, 4)
  while (!s.finished && s.tick < 25000) raceStep(s, steer(s))
  assert.ok(s.finished)
  assert.equal(LAPS, 5)
  assert.equal(new Set(s.riders.map((p) => p.grid)).size, 20)
  for (const p of s.riders) {
    assert.ok(p.progress >= LENGTH * 5 && p.progress < LENGTH * 5 + 4)
    assert.ok(p.best > 0 && p.qual > 0 && p.finish > p.best)
  }
  raceOrder(s.riders).at(-1).kills = 999
  const results = standings(s.riders)
  assert.equal(results.at(-1).kills, 999)
  assert.equal(results[0].rank, 1)
  assert.ok(results.every((p, i) => !i || results[i - 1].finish <= p.finish))
})
test('A disconnection does not stall qualifying or the race', () => {
  const s = duel()
  Object.assign(s.riders[1], { lives: 0, retired: true })
  for (let i = 0; i < 16000 && !s.finished; i++) raceStep(s, steer(s))
  assert.ok(s.finished)
  assert.equal(standings(s.riders)[1].retired, true)
})

test('Steering changes the racing line and no steering input can skip the lap', () => {
  const s = duel()
  for (let i = 0; i < 36; i++)
    raceStep(s, {
      0: { turn: 1, throttle: true },
      1: { turn: -1, throttle: true },
    })
  assert.ok(s.riders[0].lane > 6)
  assert.ok(s.riders[1].lane < -6)
  assert.ok(
    s.riders.every(
      (p) => p.progress > 0 && p.progress < LENGTH / 16 && !p.finish,
    ),
  )
})

test('Both rails bounce the rider inward in qualifying and racing', () => {
  for (const s of [duel(), afterQualifying()]) {
    for (const side of [-1, 1]) {
      const p = s.riders[0]
      Object.assign(p, {
        progress: 0,
        lane: side * (LIMIT - 0.01),
        a: track(0).a + side * 0.7,
        speed: 55,
      })
      raceStep(s, go)
      assert.ok(p.speed > 30 && p.speed < 55)
      assert.ok(side * Math.sin(p.a - track(0).a) < 0)
      const lane = Math.abs(p.lane)
      raceStep(s, go)
      assert.ok(Math.abs(p.lane) < lane)
    }
  }
})
test('Every pickup row offers all three powers', () => {
  const s = afterQualifying()
  assert.equal(s.pickups.length, 15)
  for (let i = 0; i < 15; i += 3)
    assert.deepEqual(
      s.pickups.slice(i, i + 3).map((p) => p.type),
      ['shield', 'turbo', 'jump'],
    )
})

test('Two riders can take the same turbo together or in succession', () => {
  for (const delay of [0, 30]) {
    const s = afterQualifying()
    const pad = s.arena.pads[1]
    const [leader, follower] = s.riders
    const spot = { progress: pad.d, lane: pad.lane }
    Object.assign(leader, spot)
    for (let i = 0; i < delay; i++) raceStep(s, go)
    Object.assign(follower, spot)
    raceStep(s, go)
    for (const rider of s.riders) {
      assert.equal(rider.power, 'turbo')
      assert.equal(rider.energy, 100)
    }
    assert.equal(s.pickups[1].until, 0)
  }
})

test('First finish opens 30 seconds for remaining racers on each course', () => {
  for (let index = 0; index < 3; index++) {
    const s = newRace(roster.slice(0, 2), 1, 1, index)
    s.riders.forEach((p, i) => (p.finish = 25 + i))
    raceStep(s, {})
    // release the qualifying countdown before forming the grid
    while (s.qualifying) raceStep(s, {})
    s.t = 25
    const p = s.riders[0]
    p.progress = s.arena.LENGTH - 0.1
    p.speed = 50
    p.a = s.arena.track(0).a
    raceStep(s, go)
    assert.equal(s.deadline, p.finish + 30)
    for (let i = 0; i < 1799; i++) raceStep(s, {})
    assert.ok(!s.finished)
    raceStep(s, {})
    assert.ok(s.finished)
    assert.equal(s.riders[1].finish, null)
  }
})
test('Each rider independently collects every kind of pickup', () => {
  for (let i = 0; i < 3; i++) {
    const s = afterQualifying(),
      pad = s.arena.pads[i]
    for (const p of s.riders)
      Object.assign(p, { progress: pad.d, lane: pad.lane })
    raceStep(s, go)
    for (const p of s.riders) assert.equal(p.power, pad.type)
  }
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Room } from '../src/network.js'
import { newMatch } from '../src/sim.js'
import { standings } from '../src/results.js'

test('Guest can request once, host starts with the same roster, a fresh grid and no stale controls', (t) => {
  const code = 'test-rematch'
  const rounds = [],
    scores = []
  let requests = 0
  const host = new Room(
    true,
    code,
    { name: 'Host', color: 1 },
    {
      lobby() {},
      rematch() {
        requests++
      },
    },
  )
  const guest = new Room(
    false,
    code,
    { name: 'Guest', color: 0 },
    {
      lobby() {},
      start(roster, grid) {
        rounds.push({ roster, grid })
      },
      end(data) {
        scores.push(data)
      },
      fail: assert.fail,
    },
  )
  t.after(() => {
    host.close()
    guest.close()
  })
  // Bypass signaling, delivering room messages synchronously in serializable form.
  clearTimeout(host.start)
  clearTimeout(guest.start)
  host.accept('guest', guest.profile, (msg) =>
    guest.receive(structuredClone(msg)),
  )
  assert.ok(host.startRound(4))
  host.fromGuest('guest', { type: 'input', throttle: true, action: 1 })
  assert.equal(host.inputs.guest.throttle, true)
  const game = newMatch(host.roster, 4)
  Object.assign(game.riders[1], {
    lives: 0,
    deaths: 3,
    survival: 11.2,
    distance: 287,
  })
  const data = standings(game.riders)
  host.phase = 'end'
  host.broadcast({ type: 'end', data })
  host.broadcast({ type: 'end', data })
  assert.deepEqual(scores, [data])
  host.fromGuest('guest', { type: 'rematch' })
  host.fromGuest('guest', { type: 'rematch' })
  assert.equal(requests, 1)
  assert.equal(guest.startRound(8), false)
  assert.equal(rounds.length, 1)
  assert.ok(host.startRound(8))
  assert.equal(host.startRound(10), false)
  assert.equal(rounds.length, 2)
  assert.deepEqual(rounds[0].roster, rounds[1].roster)
  assert.equal(rounds[1].grid, 8)
  assert.deepEqual(host.inputs, {})
  assert.equal(host.requests.size, 0)
  host.phase = 'end'
  host.remove('guest')
  assert.equal(host.startRound(12), false)
})

import Peer from 'peerjs'
import { addPilot, clean, COLORS, MAX_PLAYERS } from './sim.js'
const channelName = (code) => 'neonrush-moto-v13-' + code
const uid = () => Math.random().toString(36).slice(2, 12)
const now = () => performance.now()
const validInput = (m) => ({
  turn: Math.sign(Number(m.turn)) || 0,
  throttle: !!m.throttle,
  action: Number.isSafeInteger(m.action) && m.action > 0 ? m.action : 0,
  brake: !!m.brake,
})

// BroadcastChannel connects tabs immediately, even when internet signaling is unavailable.
// Other devices use a direct WebRTC connection. Only the host advances the simulation.
export class Room {
  constructor(host, code, profile, callbacks) {
    this.host = host
    this.race = false
    this.index = 0
    this.laps = 5
    this.lives = 3
    this.code = code
    this.id = host ? 'host' : uid()
    this.profile = profile
    this.callbacks = callbacks
    this.peers = new Map()
    this.roster = []
    this.inputs = {}
    this.requests = new Set()
    this.phase = 'lobby'
    this.last = now()
    if (host) addPilot(this.roster, this.id, profile.name, profile.color)
    this.local =
      typeof BroadcastChannel === 'function'
        ? new BroadcastChannel(channelName(code))
        : null
    if (this.local)
      this.local.onmessage = ({ data }) => {
        const { to, from, msg } = data
        if (to !== this.id || !msg) return
        if (host && from !== 'host') {
          if (msg.type === 'join' && !this.peers.has(from))
            this.accept(from, msg, (answer) => this.post(from, answer))
          else this.fromGuest(from, msg)
        } else if (
          !host &&
          from === 'host' &&
          (!this.connection || this.viaLocal)
        ) {
          this.viaLocal = true
          this.receive(msg)
        }
      }
    if (!host) this.post('host', { type: 'join', ...profile })
    this.start = setTimeout(
      () => {
        if (!this.viaLocal) this.connect()
      },
      host ? 0 : 250,
    )
    this.timer = setInterval(() => this.heartbeat(), 1500)
  }
  post(to, msg) {
    if (!this.closed) this.local?.postMessage({ to, from: this.id, msg })
  }
  connect() {
    if (this.closed) return
    const opts = { debug: 0, secure: true }
    const peer = (this.peer = this.host
      ? new Peer(channelName(this.code), opts)
      : new Peer(opts))
    const cb = this.callbacks
    peer.on('open', () => {
      if (this.closed) return
      if (this.host) {
        cb.status('Online')
        return
      }
      if (this.viaLocal) return
      const c = (this.connection = peer.connect(channelName(this.code), {
        reliable: true,
        serialization: 'json',
      }))
      c.on('open', () => c.send({ type: 'join', ...this.profile }))
      c.on('data', (msg) => this.receive(msg))
      c.on('close', () => this.fail('Connessione con l’host interrotta.'))
      c.on('error', () => this.fail('Connessione non riuscita.'))
    })
    peer.on('connection', (c) => {
      if (!this.host) {
        c.close()
        return
      }
      const id = uid()
      const timeout = setTimeout(() => {
        if (!this.peers.has(id)) c.close()
      }, 6000)
      c.on('data', (msg) => {
        if (!msg || typeof msg !== 'object') return
        if (msg.type === 'join' && !this.peers.has(id)) {
          // A fast local data channel may deliver join just before the open event.
          const admit = () => {
            if (this.peers.has(id)) return
            this.accept(
              id,
              msg,
              (m) => {
                if (
                  c.open &&
                  !(m.type === 'frame' && c.dataChannel.bufferedAmount > 64000)
                )
                  c.send(m)
              },
              c,
            )
          }
          if (c.open) admit()
          else c.once('open', admit)
        } else this.fromGuest(id, msg)
      })
      c.on('close', () => {
        clearTimeout(timeout)
        this.remove(id)
      })
      c.on('error', () => this.remove(id))
    })
    peer.on('error', (err) => {
      if (this.closed || this.viaLocal) return
      if (this.host) {
        if (err.type === 'unavailable-id')
          this.fail('Codice già in uso. Crea una nuova lobby.')
        else if (!peer.open) cb.status('Solo in questo browser')
      } else if (!this.joined)
        this.fail(
          err.type === 'peer-unavailable'
            ? 'Lobby non trovata. Verifica il codice.'
            : 'Rete non disponibile. Riprova.',
        )
    })
    peer.on('disconnected', () => {
      if (this.host && !this.closed) cb.status('Solo in questo browser')
    })
  }
  accept(id, msg, send, connection) {
    if (this.closed) return
    if (this.phase !== 'lobby' || this.roster.length >= MAX_PLAYERS) {
      send({
        type: 'exit',
        reason:
          this.phase !== 'lobby' ? 'Partita già iniziata.' : 'Lobby piena.',
      })
      return
    }
    addPilot(this.roster, id, msg.name, msg.color)
    this.peers.set(id, { send, connection, last: now() })
    send({ type: 'welcome', id })
    this.sync()
  }
  fromGuest(id, msg) {
    const guest = this.peers.get(id)
    if (!guest) return
    guest.last = now()
    if (msg.type === 'join' && this.phase === 'lobby') {
      guest.send({ type: 'welcome', id })
      guest.send({
        type: 'lobby',
        race: this.race,
        laps: this.laps,
        index: this.index,
        lives: this.lives,
        roster: this.roster,
      })
    }
    if (msg.type === 'input' && this.phase === 'game')
      this.inputs[id] = validInput(msg)
    if (
      msg.type === 'rematch' &&
      this.phase === 'end' &&
      !this.requests.has(id)
    ) {
      this.requests.add(id)
      this.callbacks.rematch?.()
    }
    if (msg.type === 'leave') this.remove(id)
  }
  startRound(grid) {
    if (!this.host || this.phase === 'game' || this.roster.length < 2)
      return false
    this.phase = 'game'
    this.inputs = {}
    this.requests.clear()
    this.broadcast({
      type: 'start',
      race: this.race,
      laps: this.laps,
      index: this.index,
      lives: this.lives,
      roster: this.roster,
      grid,
    })
    return true
  }
  sync() {
    this.broadcast({
      type: 'lobby',
      race: this.race,
      laps: this.laps,
      index: this.index,
      lives: this.lives,
      roster: this.roster,
    })
    this.callbacks.lobby()
  }
  remove(id, kick = false) {
    const guest = this.peers.get(id)
    if (!guest || this.closed) return
    if (kick)
      guest.send({ type: 'exit', reason: 'L’host ti ha rimosso dalla lobby.' })
    this.peers.delete(id)
    setTimeout(() => guest.connection?.close(), 150)
    this.roster = this.roster.filter((p) => p.id !== id)
    delete this.inputs[id]
    this.requests.delete(id)
    if (this.phase === 'lobby') this.sync()
    else if (this.phase === 'end') this.callbacks.rematch?.()
    else this.callbacks.left(id)
  }
  receive(msg) {
    if (this.closed || !msg) return
    if (!this.joined && msg.type !== 'welcome' && msg.type !== 'exit') return
    this.last = now()
    if (msg.type === 'end' && this.phase !== 'game') return
    if (msg.type === 'lobby' || msg.type === 'start' || msg.type === 'end') {
      const roster = msg.type === 'end' ? msg.data : msg.roster
      if (
        !Array.isArray(roster) ||
        roster.length > MAX_PLAYERS ||
        !roster.some((p) => p?.id === this.id) ||
        !roster.every(
          (p) =>
            p &&
            Number.isInteger(p.color) &&
            COLORS[p.color] &&
            typeof p.id === 'string',
        )
      ) {
        this.fail('Dati della lobby non validi.')
        return
      }
      for (const p of roster) {
        p.name = clean(p.name)
        if (msg.type === 'end') {
          if (
            ![
              'kills',
              'lives',
              'deaths',
              'distance',
              'topSpeed',
              'survival',
              'powers',
              'rank',
            ].every((k) => Number.isSafeInteger(p[k]) && p[k] >= 0) ||
            p.rank < 1 ||
            p.rank > roster.length ||
            p.lives > (this.race ? 3 : this.lives) ||
            (!this.race && p.deaths > this.lives) ||
            (this.race &&
              (!Number.isInteger(p.grid) ||
                p.grid < 0 ||
                p.grid > MAX_PLAYERS ||
                ![p.qual, p.best, p.finish].every(
                  (t) => t === null || (Number.isFinite(t) && t >= 0),
                )))
          ) {
            this.fail('Risultati non validi.')
            return
          }
        }
      }
    }
    switch (msg.type) {
      case 'welcome':
        this.joined = true
        this.id = msg.id
        break
      case 'lobby':
        this.phase = 'lobby'
        this.race = msg.race === true
        this.index = [0, 1, 2].includes(msg.index) ? msg.index : 0
        this.laps =
          Number.isInteger(msg.laps) && msg.laps >= 1 && msg.laps <= 20
            ? msg.laps
            : 5
        this.lives =
          Number.isInteger(msg.lives) && msg.lives >= 1 && msg.lives <= 10
            ? msg.lives
            : 3
        this.roster = msg.roster
        this.callbacks.lobby()
        break
      case 'start':
        this.phase = 'game'
        if (
          !Number.isInteger(msg.grid) ||
          msg.grid < 0 ||
          msg.grid >= MAX_PLAYERS
        ) {
          this.fail('Griglia di partenza non valida.')
          return
        }
        this.race = msg.race === true
        this.index = [0, 1, 2].includes(msg.index) ? msg.index : 0
        this.laps =
          Number.isInteger(msg.laps) && msg.laps >= 1 && msg.laps <= 20
            ? msg.laps
            : 5
        this.lives =
          Number.isInteger(msg.lives) && msg.lives >= 1 && msg.lives <= 10
            ? msg.lives
            : 3
        this.roster = msg.roster
        this.inputs = {}
        this.callbacks.start(msg.roster, msg.grid)
        break
      case 'frame':
        this.callbacks.frame(msg.data)
        break
      case 'end':
        this.phase = 'end'
        this.callbacks.end(msg.data)
        break
      case 'exit':
        this.fail(String(msg.reason))
    }
  }
  heartbeat() {
    if (this.host) {
      for (const [id, p] of this.peers)
        if (now() - p.last > 13000) this.remove(id)
      this.broadcast({ type: 'ping' })
      if (
        this.peer?.disconnected &&
        !this.peer.destroyed &&
        now() - this.last > 7000
      ) {
        this.last = now()
        this.peer.reconnect()
      }
    } else {
      if (now() - this.last > 13000)
        this.fail(
          this.joined
            ? 'Host disconnesso.'
            : 'Lobby non raggiungibile. Verifica il codice e la rete.',
        )
      else if (this.joined) this.send({ type: 'ping' })
      else if (this.connection?.open)
        this.send({ type: 'join', ...this.profile })
    }
  }
  send(m) {
    if (this.viaLocal) this.post('host', m)
    else if (this.connection?.open) this.connection.send(m)
  }
  broadcast(m) {
    for (const p of this.peers.values()) p.send(m)
  }
  fail(reason) {
    if (!this.closed) this.callbacks.fail(reason)
  }
  close() {
    if (this.closed) return
    if (this.host)
      this.broadcast({ type: 'exit', reason: 'L’host ha chiuso la lobby.' })
    else this.send({ type: 'leave' })
    this.closed = true
    clearTimeout(this.start)
    clearInterval(this.timer)
    this.local?.close()
    setTimeout(() => this.peer?.destroy(), 150)
  }
}

import './style.css'
import './overlay.css'
import './summary.css'
import './mobile.css'
import './touch.js'
import './race.css'
import { LAPS, names } from './circuit.js'
import { summary } from './summary.js'
import {
  COLORS,
  KMH,
  LIFE,
  randomGrid,
  HUES,
  COLOR_NAMES,
  MAX_PLAYERS,
  BOT_NAMES,
  clean,
  addPilot,
} from './sim.js'
import { Room } from './network.js'
import { arenaSize } from './map.js'
import { garage } from './world.js'
import { match } from './play.js'
import { setupAudio, setVolume, finishSound } from './audio.js'

const $ = (id) => document.getElementById(id)
const modal = $('modal')
const defaults = { name: 'Pilota_01', color: 0, volume: 0.5, quality: 'auto' }
let profile = { ...defaults }
try {
  Object.assign(profile, JSON.parse(localStorage.getItem('neon-rush-profile')))
} catch {}
profile.name = clean(profile.name)
const tint = (c) =>
  '--tone:' +
  COLORS[c] +
  ';--hue:' +
  HUES[c] +
  'deg;--saturation:' +
  (c === 19 ? 0 : 1)
const helmet = new URL('../art/pilot.webp', import.meta.url).href
const avatar = (c) =>
  '<span class="avatar" style="' +
  tint(c) +
  '"><img alt="" src="' +
  helmet +
  '"></span>'
const icon = (code) => '<i aria-hidden="true">&#x' + code + ';</i>'
let room, game, back, toastTimer, networkState
let raceMode = false,
  course = 0
function chooseMode(race) {
  raceMode = race
  $('arenaMode').setAttribute('aria-pressed', String(!race))
  $('raceMode').setAttribute('aria-pressed', String(race))
  $('modeInfo').textContent = race
    ? 'Qualifica + ' + LAPS + ' giri'
    : 'Sopravvivenza · 3 vite'
  $('practice').innerHTML =
    icon('e26e') + (race ? 'Gara con bot' : 'Allenamento')
}
$('arenaMode').onclick = () => chooseMode(false)
$('raceMode').onclick = () => chooseMode(true)
function save() {
  $('nick').textContent = profile.name
  $('profile').style.cssText = tint(profile.color)
  try {
    localStorage.setItem('neon-rush-profile', JSON.stringify(profile))
  } catch {}
}
save()
setupAudio(profile.volume)
function notice(msg) {
  $('toast').textContent = msg
  $('toast').classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3700)
}
function close() {
  modal.close()
  back = null
  document.body.append($('toast'))
}
function dialog(title, content, onBack = close, kind = '') {
  back = onBack
  document.body.append($('toast'))
  modal.className = kind
  modal.innerHTML =
    '<div class="top"><h2>' +
    title +
    '</h2>' +
    (back
      ? '<button aria-label="Chiudi" class="close">' +
        icon('e4f6') +
        '</button>'
      : '') +
    '</div>' +
    content
  modal.append($('toast'))
  if (back) modal.querySelector('.close').onclick = back
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
modal.oncancel = (e) => {
  e.preventDefault()
  back?.()
}
modal.onclick = (e) => {
  const b = modal.getBoundingClientRect()
  if (
    e.target === modal &&
    (e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom)
  )
    back?.()
}
function primary(text, id = 'go', type = 'primary') {
  return (
    '<button class="action ' +
    type +
    '" id="' +
    id +
    '">' +
    text +
    icon('e12a') +
    '</button>'
  )
}
function options(edit = false, code = '') {
  const joining = !edit
  let c = profile.color,
    preview
  dialog(
    edit ? 'Il tuo pilota' : 'Entra in lobby',
    `
 ${edit ? '<div id="garage" aria-label="Anteprima 3D del pilota e della moto"></div><small class="rotateHint">Trascina per ruotare</small>' : ''}
 <form id="form">
  ${joining ? '<label>Codice squadra<input inputmode="numeric" id="code" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required></label>' : ''}
  <label>Nome pilota<input id="name" maxlength="14" required autocomplete="nickname"></label>
  <div class="colors"><small>Colore preferito</small><div class="swatches">${COLORS.map((value, i) => '<button aria-label="' + COLOR_NAMES[i] + '" type="button" style="--c:' + value + '"></button>').join('')}</div></div>
  ${primary(edit ? 'Salva' : 'Entra')}
 </form>`,
    () => {
      clearInvite()
      close()
    },
  )
  if (edit) {
    try {
      preview = garage($('garage'), COLORS[c])
      modal.addEventListener('close', () => preview.dispose(), { once: true })
    } catch {
      $('garage').hidden = true
      modal.querySelector('.rotateHint').hidden = true
    }
  }
  const choices = [...modal.querySelectorAll('.swatches button')]
  const select = (i) => {
    c = i
    preview?.paint(COLORS[c])
    choices.forEach((b, j) => b.setAttribute('aria-pressed', j === i))
  }
  choices.forEach((b, i) => (b.onclick = () => select(i)))
  select(c)
  $('name').value = profile.name
  if (joining) {
    $('code').value = code
    $('code').oninput = (e) => {
      e.target.value = e.target.value.replace(/\D/g, '')
    }
  }
  const field = joining && !code ? $('code') : $('name')
  field.focus()
  field.select()
  $('form').onsubmit = (e) => {
    e.preventDefault()
    profile.name = clean($('name').value)
    profile.color = c
    save()
    if (joining) createRoom(false, $('code').value)
    else close()
  }
}
function settings() {
  dialog(
    'Impostazioni',
    `<label>Volume <output id="vol"></output><input id="volume" type="range" min="0" max="100" step="1"></label>
 <label>Qualità grafica<select id="quality"><option value="auto">Automatica</option><option value="high">Alta</option><option value="low">Prestazioni</option></select></label>
 ${document.fullscreenEnabled ? '<button class="line" id="full">' + icon('e0a2') + (document.fullscreenElement ? 'Esci dallo schermo intero' : 'Schermo intero') + '</button>' : ''}
 ${primary('Fatto')}`,
  )
  $('quality').value = profile.quality
  $('quality').onchange = (e) => {
    profile.quality = e.target.value
    save()
  }
  $('volume').value = Math.round(profile.volume * 100)
  $('vol').textContent = $('volume').value + '%'
  $('volume').oninput = (e) => {
    $('vol').textContent = e.target.value + '%'
    setVolume((profile.volume = e.target.value / 100))
    save()
  }
  if ($('full'))
    $('full').onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
        settings()
      } catch {
        notice('Schermo intero non disponibile.')
      }
    }
  $('go').onclick = close
}
function credits() {
  const licenses = [
    ['three', 'Three.js', 'MIT'],
    ['peerjs', 'PeerJS', 'MIT'],
    ['phosphor', 'Phosphor Icons', 'MIT'],
    ['orbitron', 'Orbitron', 'OFL 1.1'],
    ['rajdhani', 'Rajdhani', 'OFL 1.1'],
    ['barlow', 'Barlow', 'OFL 1.1'],
    ['peerjs-dependencies', 'Dipendenze di PeerJS', 'MIT, ISC, BSD'],
  ]
  dialog(
    'Crediti e note legali',
    `<div class="byline">
      <small>Neon Rush · Moto Battle Arena</small>
      <strong>© 2026 Varisco Nicoló</strong>
      Tutti i diritti riservati.
    </div>
    <p>Puoi giocare e condividere il link a Neon Rush. Per riprodurre, modificare o distribuire il codice o i contenuti originali del gioco serve il consenso dell’autore, salvo i casi previsti dalla legge.</p>
    <h3>Licenze di terze parti</h3>
    <p>Librerie, icone e caratteri restano soggetti alle rispettive licenze.</p>
    <div class="licenses">${licenses
      .map(
        ([file, name, license]) =>
          `<a href="./licenses/${file}.txt" target="_blank" rel="noopener noreferrer">${name}<span>${license}</span></a>`,
      )
      .join('')}</div>
    ${primary('Chiudi')}`,
    close,
    'credits',
  )
  $('go').onclick = close
}
function help() {
  dialog(
    'Come si gioca',
    `
 <p><strong>Gara · GP</strong><br>Un giro cronometrato in solitaria decide la griglia. Vince chi completa per primo i giri previsti. Tieni premuto GAS o W e sterza in ogni curva. Le scie sono solo luminose. I bordi ti fanno rimbalzare. Ogni fila offre scudo a sinistra, turbo al centro e salto con spinta a destra. Lo scudo trasforma un urto in una spinta. Ogni pilota può raccoglierli. Dal primo arrivo restano 30 secondi. Le frecce dorate accelerano la moto.</p>
 <p><strong>Arena</strong><br>Taglia la strada agli avversari. Se una moto tocca la tua scia, esplode e perde una vita. Le scie si dissolvono in <strong>${LIFE} secondi</strong> e restano pericolose finché sono visibili.</p>
 <p>In Arena hai 3 vite di base. L’host può cambiarle. Evita le scie, compresa la tua. Il bordo rosa ti respinge. Le rampe viola ai lati ti lanciano in aria. Dopo ogni rientro hai un breve scudo. Vince l’ultimo pilota in gara.</p>
 <p>In Arena la moto parte a ${KMH.min} km/h. Accelera fino a ${KMH.max} km/h o frena per tornare alla velocità minima.</p>
 <div class="touchGuide">
 <div class="keys">Accelera <kbd>GAS</kbd></div>
 <div class="keys">Sterza <span><kbd>←</kbd><kbd>→</kbd></span></div>
 <div class="keys">Rallenta <kbd>FRENO</kbd></div>
 <div class="keys">Usa energia <span>Tocca il simbolo</span></div>
 </div>
 <div class="keyboardGuide">
 <div class="keys">Accelera <span><kbd>W</kbd> o <kbd>↑</kbd></span></div>
 <div class="keys">Sterza <span><kbd>A</kbd><kbd>D</kbd> o <kbd>←</kbd><kbd>→</kbd></span></div>
 <div class="keys">Usa energia <span><kbd>E</kbd> o <kbd>Clic sinistro</kbd></span></div>
 <div class="keys">Frena <span><kbd>S</kbd> o <kbd>↓</kbd></span></div>
 </div>
 <p>Puoi avere un solo potere. Raccoglilo passando nel cerchio e attivalo con un tocco.</p>
 <div class="powerRule"><b style="color:#32e7ff"><i class="powerIcon" aria-hidden="true" style="--pos:0%"></i> Scudo</b> Ti salva dalla prima scia entro 15 secondi.</div>
 <div class="powerRule"><b style="color:#ffbb32"><i class="powerIcon" aria-hidden="true" style="--pos:50%"></i> Turbo</b> Raggiungi ${KMH.turbo} km/h per 4 secondi.</div>
 <div class="powerRule"><b style="color:#d378ff"><i class="powerIcon" aria-hidden="true" style="--pos:100%"></i> Salto</b> Supera una scia con un salto.</div>

 ${primary('Ho capito')}`,
  )
  $('go').onclick = close
}
function clearInvite() {
  if (location.search) history.replaceState(null, '', location.pathname)
}
function leave(reason) {
  game?.stop()
  game = null
  room?.close()
  room = null
  clearInvite()
  close()
  if (typeof reason === 'string') notice(reason)
}
function confirmLeave() {
  dialog(
    room.host ? 'Chiudi lobby?' : 'Esci dalla lobby?',
    `<p>${room.host ? 'Tutti i piloti verranno disconnessi.' : 'Potrai rientrare con il codice prima della partenza.'}</p>${primary('Conferma')}<button class="line" id="stay">Annulla</button>`,
    lobby,
  )
  $('go').onclick = () => leave()
  $('stay').onclick = lobby
}
function createRoom(host, code) {
  networkState = 'Connessione…'
  if (!host)
    dialog(
      'Connessione…',
      '<p>Ricerca della lobby ' +
        code +
        '</p><button class="line" id="cancel">Annulla</button>',
      () => leave(),
    )
  room = new Room(
    host,
    code,
    { name: profile.name, color: profile.color },
    {
      lobby,
      start,
      frame: (d) => game?.frame(d),
      end: results,
      rematch: updateRematch,
      fail: leave,
      left: (id) => game?.left(id),
      status: (state) => {
        networkState = state
        if ($('net')) $('net').textContent = state
      },
    },
  )
  if (host) {
    room.index = course
    room.race = raceMode
    lobby()
  } else $('cancel').onclick = () => leave()
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    notice('Copiato negli appunti')
  } catch {
    const area = document.createElement('textarea')
    modal.append(area)
    area.value = value
    area.select()
    if (document.execCommand('copy')) {
      notice('Copiato negli appunti')
      area.remove()
    } else notice('Copia il testo selezionato')
  }
}
function addBot(roster) {
  const i = BOT_NAMES.findIndex(
    (name) => !roster.some((p) => p.bot && p.name === name),
  )
  if (i >= 0) addPilot(roster, 'bot' + i, BOT_NAMES[i], null, true)
}
function lobby() {
  const { host, roster, code } = room
  const width = 2 * arenaSize(roster.length)
  const field = room.race ? 'laps' : 'lives'
  const options = Array.from(
    { length: room.race ? 20 : 10 },
    (_, i) =>
      `<option value="${i + 1}" ${room[field] === i + 1 ? 'selected' : ''}>${i + 1}</option>`,
  ).join('')
  const bots = roster.filter((p) => p.bot).length
  dialog(
    'Lobby',
    `
  <div class="invite">
   <button id="number" aria-label="Copia codice"><small>Codice squadra</small><b>${code}</b>${icon('e1ca')}</button>
   <button id="link">${icon('e2e2')} Copia link</button>
  </div>
  <div class="meta"><small id="net">${host ? networkState : 'Connesso'}</small><small id="arenaSize">${room.race ? 'Gara · Qualifica' : 'Arena · ' + width + ' × ' + width + ' m'}</small>
  <div class="rules">
  ${room.race ? `<label class="trackChoice">Circuito<select id="course" ${host ? '' : 'disabled'}>${names.map((name, i) => `<option value="${i}" ${room.index === i ? 'selected' : ''}>${name}</option>`).join('')}</select></label>` : ''}
  <label>Modalità<select id="mode" ${host ? '' : 'disabled'}><option value="arena">Arena</option><option value="race" ${room.race ? 'selected' : ''}>Gara</option></select></label>
  <label>${room.race ? 'Giri' : 'Vite'}<select id="limit" ${host ? '' : 'disabled'}>${options}</select></label>
  <label>Bot<select id="bots" ${host ? '' : 'disabled'}>${Array.from({ length: MAX_PLAYERS - roster.length + bots + 1 }, (_, i) => `<option ${i === bots ? 'selected' : ''}>${i}</option>`).join('')}</select></label>
  </div></div>
  <div class="meta"><h3>Piloti &nbsp; ${roster.length}/${MAX_PLAYERS}</h3>${host ? '<button id="bot">' + icon('e762') + ' Aggiungi bot</button>' : ''}</div>
  <div class="roster">${roster
    .map(
      (
        p,
        i,
      ) => `<div>${avatar(p.color)}<b>${p.name}</b>${p.id === room.id ? '<small>Tu</small>' : ''}
   ${p.id === 'host' ? '<span class="host">' + icon('e614') + ' Host</span>' : p.bot ? '<small>Bot</small>' : ''}
   ${host && i ? '<button class="remove" data-index="' + i + '" aria-label="Rimuovi ' + p.name + '">' + icon('e4f6') + '</button>' : ''}</div>`,
    )
    .join('')}</div>
  ${host ? primary(room.race ? 'Avvia qualifiche' : 'Avvia partita') : '<p>In attesa che l’host avvii la partita…</p>'}
  <button class="line" id="exit">${icon('e42a')} ${host ? 'Chiudi' : 'Lascia'} lobby</button>`,
    confirmLeave,
    'lobby',
  )
  $('number').onclick = () => copy(code)
  $('link').onclick = () =>
    copy(location.origin + location.pathname + '?lobby=' + code)
  $('exit').onclick = confirmLeave
  if (host) {
    if ($('course'))
      $('course').onchange = () => {
        room.index = Number($('course').value)
        room.sync()
      }
    $('mode').onchange = () => {
      room.race = $('mode').value === 'race'
      chooseMode(room.race)
      room.sync()
    }
    $('limit').onchange = () => {
      room[field] = Number($('limit').value)
      room.sync()
    }
    $('bots').onchange = () => {
      const count = Number($('bots').value)
      for (let i = bots; i < count; i++) addBot(roster)
      for (let i = bots; i > count; i--)
        roster.splice(
          roster.findLastIndex((p) => p.bot),
          1,
        )
      room.sync()
    }
    $('bot').disabled = roster.length === MAX_PLAYERS
    $('bot').onclick = () => {
      addBot(roster)
      room.sync()
    }
    modal.querySelectorAll('.remove').forEach(
      (button) =>
        (button.onclick = () => {
          const i = Number(button.dataset.index)
          if (roster[i].bot) {
            roster.splice(i, 1)
            room.sync()
          } else room.remove(roster[i].id, true)
        }),
    )
    $('go').onclick = () => {
      if (roster.length < 2) {
        notice('Invita un pilota o aggiungi un bot.')
        return
      }
      start(roster)
    }
  }
}
function practice() {
  const roster = []
  addPilot(roster, 'host', profile.name, profile.color)
  for (let i = 0; i < 5; i++) addBot(roster)
  start(roster)
}
let lastGrid = -1
function start(roster, grid = randomGrid(lastGrid)) {
  if (room?.host && !room.startRound(grid)) return
  lastGrid = grid
  close()
  clearInvite()
  game = match({
    room,
    id: room?.id || 'host',
    roster,
    grid,
    index: room?.index ?? course,
    race: room?.race ?? raceMode,
    quality: profile.quality,
    onEnd: results,
    notice,
  })
}
function updateRematch() {
  if (!room?.host || room.phase !== 'end') return
  const alone = room.roster.length < 2
  $('rematch').disabled = alone
  $('ready').textContent = alone
    ? 'Invita un pilota dalla lobby'
    : room.requests.size
      ? 'Richieste di rivincita · ' + room.requests.size
      : ''
}
function results(list) {
  game?.stop()
  game = null
  const { title, html, won } = summary(list, room?.id || 'host', room)
  dialog(title, html, null, 'results')
  if (title.length > 12) modal.querySelector('h2').classList.add('longTitle')
  finishSound(won)
  if (room?.host) {
    updateRematch()
    $('returnLobby').onclick = () => {
      room.phase = 'lobby'
      room.sync()
    }
  }
  $('rematch').onclick = () => {
    if (!room) practice()
    else if (room.host) start(room.roster)
    else {
      room.send({ type: 'rematch' })
      $('rematch').disabled = true
      $('ready').textContent = 'Richiesta inviata all’host'
    }
  }
  $('exit').onclick = () => leave()
}
$('profile').onclick = () => options(true)
$('settings').onclick = settings
$('help').onclick = help
$('credits').onclick = credits
$('practice').onclick = () => {
  if (!raceMode) return practice()
  dialog(
    'Circuito',
    names
      .map(
        (name, i) =>
          `<button class="action secondary trackBtn" data-course="${i}">${name}</button>`,
      )
      .join(''),
  )
  modal.querySelectorAll('[data-course]').forEach(
    (btn) =>
      (btn.onclick = () => {
        course = Number(btn.dataset.course)
        practice()
      }),
  )
}
$('create').onclick = () =>
  createRoom(true, String(100000 + Math.floor(Math.random() * 900000)))
$('join').onclick = () => options()
$('pause').onclick = () => {
  if (!game) return
  game.pause(true)
  const resume = () => {
    close()
    game.pause(false)
  }
  dialog(
    room ? 'Menu di gara' : 'Pausa',
    `
 ${(room?.race ?? raceMode) ? `<p><strong>${names[room?.index ?? course]} GP</strong> · Qualifica e gara. Accelera e sterza manualmente. Le scie sono innocue. Le frecce dorate ti danno una spinta.</p>` : ''}
 <p>${room ? 'La partita online continua. ' : 'Partita in pausa. '}<span class="touchGuide">Tieni premuto GAS e sterza con le frecce. Usa FRENO per rallentare. Tocca il simbolo sopra GAS per attivare l’energia.</span><span class="keyboardGuide">W per accelerare, A e D per sterzare, S per frenare. Premi E o fai clic sinistro per usare il potenziamento. Puoi avere una sola energia per volta.</span></p>
 ${primary('Riprendi')}
 ${room ? '' : '<button id="restart" class="line">Ricomincia</button>'}
 <button id="exit" class="line">${room?.host ? 'Esci e chiudi la lobby' : 'Torna al menu'}</button>`,
    resume,
    'pauseMenu',
  )
  $('go').onclick = resume
  if ($('restart'))
    $('restart').onclick = () => {
      game.stop()
      practice()
    }
  $('exit').onclick = () => leave()
}
window.addEventListener('pagehide', () => room?.close())
const invite = new URLSearchParams(location.search).get('lobby')
if (/^\d{6}$/.test(invite)) options(false, invite)

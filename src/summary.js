import { timeText } from './circuit.js'
import { rewards } from './results.js'
import { COLORS, HUES } from './sim.js'

const helmet = new URL('../art/pilot.webp', import.meta.url).href
const icon = (code) => '<i aria-hidden="true">&#x' + code + ';</i>'
const number = (n) => n.toLocaleString('it-IT')
const clock = (seconds) =>
  [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')

function credit(name, xp) {
  try {
    const key = 'neon-rush-xp:' + name
    const saved = Number(localStorage.getItem(key))
    const total = (Number.isSafeInteger(saved) && saved > 0 ? saved : 0) + xp
    localStorage.setItem(key, String(total))
    return total
  } catch {
    return null
  }
}

const sparks = Array.from(
  { length: 42 },
  (_, i) =>
    `<b style="--left:${(i * 37) % 100}%;--offset:-${(i * 1.83) % 4.3}s"></b>`,
).join('')

function podium(list, draw) {
  const leaders = list.filter((p) => !p.retired).slice(0, 3)
  return `<div class="podium" aria-label="Podio">${leaders
    .map(
      (p, i) =>
        `<div class="step medal${p.rank}" style="--tone:${COLORS[p.color]};--hue:${HUES[p.color]}deg;--saturation:${p.color === 19 ? 0 : 1}">
      ${!draw && !i ? icon('e614') : ''}
      <img alt="" src="${helmet}">
      <b>${p.name}</b>
      <span>${p.rank}°</span>
    </div>`,
    )
    .join('')}</div>`
}
function board(list, me) {
  return `<section class="ranking"><h3>Classifica</h3>
    <div class="rows" tabindex="0" aria-label="Classifica completa">
    <table><thead><tr><th>Pos.</th><th>Pilota</th><th>Colpi</th><th>${'grid' in me ? 'Tempo' : 'Vite'}</th></tr></thead>
    <tbody>${list
      .map(
        (
          p,
        ) => `<tr ${me === p ? 'aria-current="true"' : ''} style="--tone:${COLORS[p.color]}">
      <td>${p.retired ? '—' : p.rank + '°'}</td>
      <th scope="row"><span>${p.name}</span>${p.retired ? '<small>Ritiro</small>' : me === p ? '<small>Tu</small>' : ''}</th>
      <td>${p.kills}</td><td>${'grid' in me ? (p.finish ? timeText(p.finish) : 'DNF') : p.lives}</td></tr>`,
      )
      .join('')}
    </tbody></table></div></section>`
}

function stats(me, count, draw) {
  const { xp, awards, points } = rewards(me, draw, count)
  const total = credit(me.name, xp)
  const items = [
    ['ed62', 'Posizione', me.rank + '°', '/ ' + count],
    ['e1d6', 'Colpi inflitti', me.kills],
    ['e916', 'Morti', me.deaths],
    'grid' in me
      ? ['e492', 'Griglia', me.grid + '°']
      : ['e492', 'Sopravvivenza', clock(me.survival)],
    ['e39c', 'Distanza', number(me.distance), 'm'],
    ['e628', 'Velocità max', me.topSpeed, 'km/h'],
    ['e2de', 'Potenziamenti usati', me.powers],
  ]
  if ('grid' in me)
    items.splice(
      6,
      0,
      ['e492', 'Qualifica', timeText(me.qual)],
      ['e492', 'Giro veloce', timeText(me.best)],
      ['e492', 'Tempo gara', timeText(me.finish)],
    )
  return `<section class="performance ${'grid' in me ? 'gpStats' : ''}">
    <div class="statHead"><h3>La tua gara</h3>
    <details class="experience"><summary>+${number(xp)} XP ${icon('e3e8')}</summary>
      <div>${Object.entries(points)
        .map(([label, n]) => label + ' +' + n)
        .join(' · ')}
      ${total === null ? '' : '<br>Totale di ' + me.name + ' su questo browser · ' + number(total) + ' XP'}</div></details>
    </div>
    <dl>${items
      .map(
        ([symbol, label, value, unit]) =>
          `<div>${icon(symbol)}<dt>${label}</dt><dd>${value} ${unit ? '<span>' + unit + '</span>' : ''}</dd></div>`,
      )
      .join('')}</dl>
    <div class="badges"><small>Riconoscimenti</small>
    ${awards.length ? awards.map(([symbol, title, rule]) => `<span title="${rule}">${icon(symbol)}${title}</span>`).join('') : '<span class="none">Nessuno in questa gara</span>'}</div>
  </section>`
}

export function summary(list, id, room) {
  const me = list.find((p) => p.id === id)
  const draw = !list[0].lives
  const won = !draw && me.rank === 1
  const title = draw ? 'Pareggio' : won ? 'Vittoria!' : 'Vince ' + list[0].name
  const guest = room && !room.host
  return {
    title,
    won,
    html: `
    <div class="ceremony">
      <small>${icon('ea38')} Fine gara</small><small>${'grid' in me ? 'GP · ' + timeText(list[0].finish) : 'Neo Tokyo · ' + clock(list[0].survival)}</small>
      <div class="sparks" aria-hidden="true">${sparks}</div>
      ${podium(list, draw)}
    </div>
    <div class="report">${stats(me, list.length, draw)}${board(list, me)}</div>
    <div class="again">
      <button id="exit">${room?.host ? 'Chiudi lobby' : 'Menu principale'}</button>
      ${room?.host ? '<button id="returnLobby">Torna alla lobby</button>' : ''}
      <small role="status" id="ready"></small>
      <button id="rematch" class="action primary">${icon('e038')}${guest ? 'Chiedi rivincita' : 'Rivincita'}</button>
    </div>`,
  }
}

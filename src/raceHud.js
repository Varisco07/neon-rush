import { track, LENGTH, HALF, timeText, LIMIT } from './circuit.js'
import { raceOrder } from './race.js'
import { COLORS } from './sim.js'

const $ = (id) => document.getElementById(id)
const compact = matchMedia('(pointer: coarse), (max-width: 750px)')
const line = Array.from({ length: 220 }, (_, i) => track((i / 220) * LENGTH))
export function route(ctx, scale) {
  ctx.beginPath()
  for (const { x, z } of line) ctx.lineTo(x * scale, z * scale)
  ctx.closePath()
  ctx.lineWidth = HALF * 2 * scale + 3
  ctx.strokeStyle = '#65d9ff'
  ctx.stroke()
  ctx.lineWidth = HALF * 2 * scale
  ctx.strokeStyle = '#15274a'
  ctx.stroke()
  const pole = track(0)
  ctx.fillStyle = 'white'
  ctx.fillRect((pole.x - HALF) * scale, pole.z * scale - 2, 2 * HALF * scale, 4)
}

function row(p, place, value, local) {
  return `<div style="--c:${COLORS[p.color]}" class="${p === local ? 'mine' : ''}"><span>${place} · ${p.name}</span><b>${value}</b></div>`
}
export function raceHud(s, local) {
  const [stage, rank, time] = $('timing').children
  const list = raceOrder(s.riders).filter((p) => !p.retired)
  const position = list.indexOf(local) + 1
  const lap = (p) =>
    Math.max(1, Math.min(s.laps, Math.floor(p.progress / LENGTH) + 1))
  const q = s.qualifying
  const grid = !q && s.t < -3
  const board = $('gridBoard')
  const waiting = q && !!local.finish
  board.hidden = !(grid || waiting)
  if (!board.hidden) {
    const complete = list.filter((p) => p.finish).length
    const key = grid ? 'grid' : complete + '/' + list.length
    if (!board.childElementCount || board.dataset.key !== key) {
      board.dataset.key = key
      board.innerHTML = `<small>NEO TOKYO GP · QUALIFICHE</small>
        <h2>${grid ? 'Griglia di partenza' : 'Tempi provvisori'}</h2>
        <div class="entries">${list
          .map((p, i) =>
            row(
              p,
              grid ? p.grid : i + 1,
              grid
                ? timeText(p.qual)
                : p.finish
                  ? timeText(p.finish)
                  : 'In pista',
              local,
            ),
          )
          .join('')}</div>
        <strong>${grid ? 'Parti ' + local.grid + '° · ' + timeText(local.qual) : 'Giro completato · ' + complete + ' / ' + list.length}</strong>`
      const mine = board.querySelector('.mine')
      if (mine)
        mine.parentNode.scrollTop =
          mine.offsetTop - mine.parentNode.clientHeight / 2
    }
    $('banner').textContent = ''
  }
  stage.textContent = q
    ? 'Qualifica · 1 giro'
    : local.finish
      ? 'Traguardo'
      : 'Giro ' + lap(local) + ' / ' + s.laps
  rank.textContent = q
    ? timeText(local.finish ?? Math.max(0, s.t))
    : position + '° / ' + list.length
  time.textContent = q
    ? local.finish
      ? 'Giro completato'
      : Math.max(0, Math.floor((local.progress / LENGTH) * 100)) + '% del giro'
    : s.t < 0
      ? 'Griglia · ' + local.grid + '°'
      : timeText(local.finish ?? s.t)
  if (s.t >= 0.65) {
    if (local.finish) {
      $('banner').textContent = q ? '' : 'Arrivo · ' + position + '°'
    } else if (!local.wait) {
      $('banner').textContent =
        local.grace > 0
          ? 'Scudo · ' + Math.ceil(local.grace) + ' s'
          : Math.abs(local.lane) > LIMIT - 0.15
            ? 'Rientra in pista'
            : local.kick > 0
              ? 'Spinta!'
              : !q && s.t - local.lapStart < 1.6 && local.best
                ? lap(local) === s.laps
                  ? 'Ultimo giro!'
                  : 'Giro ' + lap(local) + ' / ' + s.laps
                : ''
    }
  }
  $('lights').hidden = grid || s.t >= 0.65
  if (!$('lights').hidden) {
    $('lights').style.setProperty(
      '--lit',
      (s.t >= 0 ? 5 : Math.min(5, Math.floor((3 + s.t) * 2) + 1)) * 20 + '%',
    )
    $('lights').classList.toggle('go', s.t >= 0)
  }
  if (s.t < 0 && !grid)
    $('tip').textContent = q
      ? 'Qualifica · Giro singolo'
      : 'Gara · ' + s.laps + (s.laps === 1 ? ' giro' : ' giri')
  // Update only the visible slice, and only when its content changes.
  if (compact.matches) return
  const start = Math.max(0, Math.min(position - 3, list.length - 5))
  const html = list
    .slice(start, start + 5)
    .map((p, i) =>
      row(
        p,
        start + i + 1,
        p.finish
          ? timeText(p.finish)
          : q
            ? Math.floor((p.progress / LENGTH) * 100) + '%'
            : 'G' + lap(p),
        local,
      ),
    )
    .join('')
  if ($('score').dataset.rows !== html) {
    $('score').innerHTML = html
    $('score').dataset.rows = html
  }
}

import { raceOrder } from './race.js'
// Final snapshot only. Keep the simulation's full precision until after ranking.
export function standings(riders) {
  const race = 'progress' in riders[0]
  const sorted = race
    ? raceOrder(riders)
    : [...riders].sort(
        (a, b) =>
          Number(a.retired) - Number(b.retired) ||
          b.lives - a.lives ||
          b.survival - a.survival ||
          b.kills - a.kills,
      )
  const draw = !sorted[0].lives
  let rank = 0
  return sorted.map((p, i) => {
    const prev = sorted[i - 1]
    if (
      race ||
      !prev ||
      p.retired !== prev.retired ||
      p.lives !== prev.lives ||
      p.survival !== prev.survival ||
      (p.kills !== prev.kills && !(draw && rank === 1))
    )
      rank = i + 1
    return {
      ...(race
        ? { finish: p.finish, qual: p.qual, grid: p.grid, best: p.best }
        : {}),
      id: p.id,
      name: p.name,
      color: p.color,
      lives: p.lives,
      kills: p.kills,
      deaths: p.deaths,
      retired: p.retired,
      rank,
      survival: Math.floor(p.survival + 1e-8),
      distance: Math.round(p.distance),
      topSpeed: Math.round(p.topSpeed * 3.6),
      powers: p.powers,
    }
  })
}

export function rewards(p, draw, count) {
  const awards = []
  const bonus = p.retired ? 0 : [0, draw ? 25 : 50, 25, 10][p.rank] || 0
  if (p.rank === 1 && !draw && !p.retired)
    awards.push(['e67e', 'Campione', 'Vinci la gara'])
  else if (!p.retired && p.rank <= 3 && count >= 3)
    awards.push([
      'e320',
      'Sul podio',
      'Arriva tra i primi tre in una gara con almeno tre piloti',
    ])
  if (p.lives === 3 && !p.deaths)
    awards.push(['e40a', 'Intoccabile', 'Completa la gara senza esplodere'])
  if (p.kills >= 3)
    awards.push(['e1d6', 'Cacciatore', 'Infliggi almeno 3 colpi'])
  if (p.topSpeed >= 300)
    awards.push(['e628', 'Supersonico', 'Raggiungi 300 km/h'])
  if (p.powers >= 3)
    awards.push(['e2de', 'Sovraccarico', 'Usa 3 potenziamenti'])
  if (p.distance >= 2000)
    awards.push(['e838', 'Maratoneta', 'Percorri almeno 2 km'])
  const points = {
    Gara: 25,
    Piazzamento: bonus,
    Colpi: 20 * p.kills,
    Potenziamenti: 5 * p.powers,
  }
  const xp = Object.values(points).reduce((sum, n) => sum + n, 0)
  return { xp, awards, points }
}

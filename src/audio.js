const tracks = [
  ['Midnight Drive', 110, [38, 34, 41, 36], [0, 7, 12, 15, 19, 15, 12, 7]],
  ['Ion Storm', 128, [33, 36, 31, 38], [0, 12, 7, 12, 3, 7, 19, 15]],
  ['Afterglow', 94, [36, 39, 34, 32], [12, 7, 19, 15, 22, 19, 15, 7]],
]
let ctx,
  master,
  motor,
  engineGain,
  current = 0,
  playing = false,
  interval,
  volume = 0.5,
  muted = false
const $ = (id) => document.getElementById(id)
function init() {
  if (!window.AudioContext) return
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return
  }
  ctx = new AudioContext()
  master = ctx.createGain()
  master.gain.value = muted ? 0 : volume
  master.connect(ctx.destination)
  motor = ctx.createOscillator()
  motor.type = 'triangle'
  engineGain = ctx.createGain()
  engineGain.gain.value = 0
  motor.connect(engineGain).connect(master)
  motor.start()
}
export function tone(
  f = 660,
  d = 0.09,
  v = 0.1,
  wave = 'sine',
  end = f * 0.7,
  t = ctx?.currentTime,
) {
  if (!ctx || muted) return
  const o = ctx.createOscillator(),
    gain = ctx.createGain()
  o.type = wave
  o.frequency.setValueAtTime(f, t)
  o.frequency.exponentialRampToValueAtTime(end, t + d)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(v, t + 0.009)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(gain).connect(master)
  o.start(t)
  o.stop(t + d + 0.02)
}
export function engine(speed) {
  if (!ctx) return
  motor.frequency.setTargetAtTime(
    28 + speed * 2.7 + Math.sin(ctx.currentTime * 12) * 2,
    ctx.currentTime,
    0.065,
  )
  engineGain.gain.setTargetAtTime(speed ? 0.075 : 0, ctx.currentTime, 0.08)
}
function music() {
  init()
  clearInterval(interval)
  $('track').textContent = tracks[current][0]
  $('play').innerHTML = playing ? '<i>&#xe39e;</i>' : '<i>&#xe3d0;</i>'
  $('play').ariaLabel = playing ? 'Pausa musica' : 'Riproduci musica'
  $('player').classList.toggle('playing', playing)
  if (!playing || !ctx) return
  if (muted) toggle()
  let step = 0,
    next = ctx.currentTime
  const [, bpm, base, arp] = tracks[current],
    beat = 30 / bpm
  interval = setInterval(() => {
    if (next < ctx.currentTime - 0.3) next = ctx.currentTime
    while (next < ctx.currentTime + 0.12) {
      const f = 440 * 2 ** ((base[(step >> 4) % 4] - 69) / 12)
      if (step % 2 === 0) tone(134, 0.27, 0.25, 'sine', 36, next)
      if (step % 4 === 2) tone(192, 0.15, 0.06, 'triangle', 72, next)
      tone(f, beat * 1.6, 0.105, 'triangle', f, next)
      const melody = 2 * f * 2 ** (arp[step % 8] / 12)
      tone(melody, 0.48, 0.046, 'triangle', melody, next)
      tone(melody, 0.45, 0.019, 'sine', melody, next + beat * 1.5)
      step++
      next += beat
    }
  }, 50)
}
function toggle() {
  muted = !muted
  $('sound').innerHTML = muted ? '<i>&#xe45a;</i>' : '<i>&#xe44a;</i>'
  $('sound').ariaLabel = muted ? 'Attiva audio' : 'Disattiva audio'
  if (master) master.gain.value = muted ? 0 : volume
}
export function setVolume(v) {
  volume = v
  if (muted) toggle()
  if (master) master.gain.value = volume
}
export function setupAudio(v) {
  volume = v
  document.addEventListener(
    'click',
    (e) => {
      init()
      if (e.target.closest('button')) tone()
    },
    true,
  )
  $('sound').onclick = toggle
  $('play').onclick = () => {
    playing = !playing
    music()
  }
  $('next').onclick = () => {
    current = (current + 1) % tracks.length
    playing = true
    music()
  }
  document.querySelector('.wave').innerHTML = [
    7, 12, 19, 10, 24, 16, 8, 14, 20, 10, 6,
  ]
    .map(
      (h, i) =>
        '<b style="--height:' + h + 'px;--delay:-' + i * 0.21 + 's"></b>',
    )
    .join('')
}

export function finishSound(won) {
  if (!ctx || muted) return
  const notes = won ? [330, 494, 659, 831, 988] : [330, 440, 554]
  notes.forEach((f, i) =>
    tone(f, 0.52, 0.09, 'triangle', f, ctx.currentTime + i * 0.095),
  )
}

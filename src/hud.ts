import { clamp } from './play/math.ts'
import { type Ride, type RideEvent } from './play/ride.ts'
import { roundTime } from './play/spots.ts'
import { clock, el, number, preferences } from './ui.ts'

const warning = {
  edge: 'Уйдите от гребня влево',
  outside: 'Вернитесь вправо к волне',
  low: 'Пригнитесь!',
  ceiling: 'Низкий свод!',
  '': '',
}
const touchDevice = () => matchMedia('(pointer:coarse)').matches
function set(id: string, value: string) {
  const item = el(id)
  if (item.textContent !== value) item.textContent = value
}

export function resetHUD(ride: Ride) {
  el('next').hidden = ride.mode === 'free'
  el('time-holder').classList.toggle('free', ride.mode === 'free')
  set('score-title', ride.mode === 'free' ? 'Фрирайд' : 'Очки')
  el('keys').innerHTML = touchDevice()
    ? ride.mode === 'free'
      ? 'Поворачивайте и прыгайте'
      : 'Проходите между жёлтыми буями'
    : '<span><kbd>←</kbd><kbd>→</kbd> Поворот</span><span><kbd>↓</kbd> Пригнуться</span><span><kbd>Пробел</kbd> Прыжок</span>'
  el('reward').replaceChildren()
  el('reward').className = 'reward'
  renderHUD(ride)
}

export function reward(event: RideEvent) {
  const node = el('reward')
  if (event.kind !== 'score' && event.kind !== 'miss') return
  node.replaceChildren()
  if (event.kind === 'score') {
    const points = document.createElement('b')
    points.textContent = '+' + number(event.points)
    node.append(points, event.name)
  } else node.textContent = 'Мимо ворот'
  node.className = 'reward'
  void node.offsetWidth
  node.classList.add('pop')
}

export function renderHUD(ride: Ride) {
  set('score', number(ride.score))
  const timed = ride.mode === 'score'
  const time = el('time-holder')
  const uninterrupted = Math.round(ride.unbroken)
  set(
    'time',
    timed
      ? clock(ride.remaining)
      : uninterrupted < 1000
        ? uninterrupted + ' м'
        : (uninterrupted / 1000).toFixed(1).replace('.', ',') + ' км'
  )
  time.style.setProperty('--time', String(ride.remaining / roundTime))
  time.classList.toggle('ending', timed && ride.remaining <= 10)
  const speed = Math.round(ride.speed * 3.6)
  set('speed', String(speed))
  el('speed').parentElement!.parentElement!.style.setProperty('--speed', String(clamp(speed / 64)))
  el('combo').hidden = ride.combo < 2
  if (ride.combo >= 2) {
    set('multiplier', '×' + ride.combo)
    el('combo').style.setProperty('--combo', String(clamp(ride.comboLeft / 5.3)))
  }
  const gate = ride.upcoming
  if (gate) {
    set('to-gate', Math.ceil(gate.distance - ride.distance) + ' м')
    const meter = el('next')
    const left = clamp((gate.line - gate.width * 0.5 + 5.45) / 8.2)
    meter.style.setProperty('--gate-start', 100 * left + '%')
    meter.style.setProperty('--gate-width', (100 * gate.width) / 8.2 + '%')
    meter.style.setProperty('--player', 100 * clamp((ride.line + 5.45) / 8.2) + '%')
  }
  const notice = el('notice')
  const trouble = ride.trouble && !ride.grace
  let text = ''
  if (ride.wipeout) {
    text = ride.wipeout > 0.68 ? 'Накрыло волной!' : 'Снова на доску'
  } else if (trouble) {
    text = warning[ride.trouble]
  } else if (ride.approachingTube && ride.tuck < 0.54 && preferences.hints) {
    text = touchDevice() ? 'Впереди труба · зажмите ↓' : 'Впереди труба · удерживайте ↓'
  } else if (ride.danger > 0.19) text = 'Держите равновесие'
  notice.hidden = !text
  if (text) {
    notice.classList.toggle('alert', !!trouble)
    set('hint', text)
    notice.style.setProperty('--danger', String(ride.danger))
  }
  el('keys').hidden = !preferences.hints || ride.elapsed > 6 || !!text
}

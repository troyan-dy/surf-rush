import { landscapes } from './assets.ts'
import { type Spot, type Mode, spots } from './play/spots.ts'
import type { CameraMode, Quality } from './graphics/stage.ts'

export const el = (id: string) => document.getElementById(id)!
export const icon = (id: string) => '<svg class="icon" aria-hidden="true"><use href="#i-' + id + '"/></svg>'
export const number = (n: number) => n.toLocaleString('ru-RU')
export const seconds = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
export function clock(value: number) {
  const count = Math.max(0, Math.ceil(value))
  return Math.floor(count / 60) + ':' + String(count % 60).padStart(2, '0')
}

function readValue(key: string) {
  try {
    return localStorage.getItem('surf-rush.' + key)
  } catch {
    return null
  }
}

export function store(key: string, value: string | number) {
  try {
    localStorage.setItem('surf-rush.' + key, String(value))
  } catch {
    /* Storage is optional on file:// */
  }
}

export const preferences = {
  index: Math.max(
    0,
    spots.findIndex((spot) => spot.id === readValue('location'))
  ),
  mode: (readValue('mode') === 'free' ? 'free' : 'score') as Mode,
  camera: (readValue('view') === 'pov' ? 'pov' : 'chase') as CameraMode,
  quality: (['low', 'high'].includes(readValue('quality') || '') ? readValue('quality') : 'auto') as Quality,
  sound: readValue('sound') !== 'off',
  hints: readValue('hints') !== 'off',
}
const records = new Map<string, number>()
function keyFor(spot: Spot, mode: Mode) {
  return (mode === 'score' ? 'record-' : 'distance-') + spot.id
}
export function best(spot: Spot, mode: Mode) {
  const id = keyFor(spot, mode)
  const score = Number(readValue(id))
  return records.get(id) ?? (Number.isFinite(score) && score > 0 ? score : 0)
}
export function saveBest(spot: Spot, mode: Mode, score: number) {
  const id = keyFor(spot, mode)
  records.set(id, score)
  store(id, score)
}

export function showSelection(index = preferences.index, mode = preferences.mode) {
  const s = spots[index]
  el('home').dataset.spot = s.id
  preferences.index = index
  preferences.mode = mode
  store('location', s.id)
  store('mode', mode)
  el('place-name').textContent = s.name + ', ' + s.country
  el('height').textContent = seconds(s.height) + ' м'
  el('level').textContent = s.difficulty
  el('best-label').textContent = mode === 'score' ? 'Личный рекорд' : 'Без падений'
  el('best-unit').textContent = mode === 'score' ? 'очков' : 'м'
  el('best').textContent = number(best(s, mode))
  for (const name of ['score', 'free']) {
    const button = el(name + '-mode')
    button.classList.toggle('active', mode === name)
    button.setAttribute('aria-pressed', String(mode === name))
  }
  for (const [i, button] of Array.from(el('locations').children).entries()) {
    button.classList.toggle('active', i === index)
    button.setAttribute('aria-pressed', String(i === index))
  }
}

export function menu() {
  spots.forEach(({ id, name, country }, index) => {
    const button = document.createElement('button')
    button.title = name + ', ' + country
    button.setAttribute('aria-label', button.title)
    button.className = 'spot'
    const img = document.createElement('img')
    img.src = landscapes[id]
    img.alt = ''
    img.draggable = false
    button.appendChild(img)
    button.insertAdjacentHTML('beforeend', icon('check'))
    button.onclick = () => showSelection(index)
    el('locations').appendChild(button)
  })
  el('score-mode').onclick = () => showSelection(preferences.index, 'score')
  el('free-mode').onclick = () => showSelection(preferences.index, 'free')
  showSelection()
}

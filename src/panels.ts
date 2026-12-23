import { icon, el, number, preferences, seconds } from './ui.ts'
import type { Ride } from './play/ride.ts'
import { spots } from './play/spots.ts'

export type Panel = 'help' | 'pause' | 'results' | 'settings' | 'error'
const action = (id: string, label: string, symbol: string, kind = 'choice') =>
  '<button class="' + kind + '" data-action="' + id + '">' + icon(symbol) + label + '</button>'
const row = (label: string, control: string) =>
  '<div class="detail"><span>' + label + '</span><b>' + control + '</b></div>'
const title = (label: string) => '<h2 id="modal-heading">' + label + '</h2>'
const spotLine = () =>
  '<div class="eyebrow">' +
  icon('pin') +
  spots[preferences.index].name +
  ', ' +
  spots[preferences.index].country +
  '</div>'

function help() {
  const touch = matchMedia('(pointer:coarse)').matches
  return (
    title('Как играть') +
    '<p class="lead">За 90 секунд наберите как можно больше очков. Проходите между жёлтыми буями и связывайте трюки в серии до ×5.</p>' +
    '<div class="details">' +
    row('Поворот', touch ? icon('left') + icon('right') : '<kbd>←</kbd><kbd>→</kbd> или A / D') +
    row('Пригнуться и ускориться', touch ? icon('down') : '<kbd>↓</kbd> или S') +
    row('Прыжок', touch ? icon('jump') : '<kbd>Пробел</kbd>') +
    row('Вращение 360°', 'Поворот + прыжок') +
    row('Захват доски', 'Зажмите ↓ в прыжке') +
    (touch ? '' : row('Камера / пауза', '<kbd>C</kbd> / <kbd>Esc</kbd>')) +
    '</div>' +
    '<p class="tip">' +
    icon('wave') +
    '<span>В трубе держитесь ближе к центру и пригнитесь. Для резкого разворота поднимитесь по волне и поверните обратно до гребня.</span></p>' +
    '<p class="subtle">Во фрирайде нет таймера и буёв. Рекорд — самая длинная дистанция без падений.</p>' +
    action('back', 'Понятно', 'check', 'primary')
  )
}

function settings() {
  const p = preferences
  const toggle = (id: string, on: boolean) =>
    '<button role="switch" aria-label="' +
    (id === 'audio' ? 'Звук' : 'Подсказки') +
    '" class="toggle" aria-checked="' +
    on +
    '" data-action="' +
    id +
    '"><i></i></button>'
  const opt = (key: string, name: string, current: string) =>
    '<option value="' + key + '"' + (key === current ? ' selected' : '') + '>' + name + '</option>'
  return (
    title('Настройки') +
    '<div class="details">' +
    row(
      'Графика',
      '<select id="quality" aria-label="Графика">' +
        opt('auto', 'Авто', p.quality) +
        opt('high', 'Высокая', p.quality) +
        opt('low', 'Экономная', p.quality) +
        '</select>'
    ) +
    row(
      'Камера',
      '<select id="view" aria-label="Камера">' +
        opt('chase', 'Со спины', p.camera) +
        opt('pov', 'От первого лица', p.camera) +
        '</select>'
    ) +
    row('Звук', toggle('audio', p.sound)) +
    row('Подсказки', toggle('hints', p.hints)) +
    '</div>' +
    '<p class="subtle">В режиме «Авто» игра подбирает разрешение, чтобы движение оставалось плавным.</p>' +
    action('back', 'Готово', 'check', 'primary')
  )
}

function results(ride: Ride, record: boolean) {
  const timed = ride.mode === 'score'
  return (
    spotLine() +
    title(timed ? 'Финиш' : 'Итоги сессии') +
    '<div class="total">' +
    (timed
      ? number(ride.score) + '<small> очков</small>'
      : number(Math.round(ride.longestRun)) + '<small> м без падений</small>') +
    '</div>' +
    (record ? '<div class="new-best">' + icon('trophy') + 'Новый рекорд</div>' : '') +
    '<div class="details">' +
    row('Дистанция', number(Math.round(ride.distance)) + ' м') +
    (timed
      ? row('Ворота', ride.passed + ' из ' + ride.attempted)
      : row('Время на воде', Math.floor(ride.elapsed) + ' с') + row('Очки', number(ride.score))) +
    row('Множитель', '×' + ride.bestCombo) +
    row('Прыжки', String(ride.airs)) +
    row('Время в трубе', seconds(ride.timeInTube) + ' с') +
    row('Падения', String(ride.crashes)) +
    '</div>' +
    action('retry', 'Ещё раз', 'back', 'primary') +
    action('exit', 'В меню', 'home', 'minor')
  )
}
function pause(ride: Ride) {
  return (
    spotLine() +
    title('Пауза') +
    action('resume', 'Продолжить', 'play', 'primary') +
    '<div class="options">' +
    action('retry', 'Заново', 'back') +
    action('photo', 'Фоторежим', 'photo') +
    action('help', 'Как играть', 'help') +
    action('settings', 'Настройки', 'settings') +
    action(
      'exit',
      ride.mode === 'free' ? 'Завершить сессию' : 'В меню',
      ride.mode === 'free' ? 'flag' : 'home'
    ) +
    '</div>'
  )
}

export function paintPanel(panel: Panel, ride: Ride | undefined, record = false) {
  let html: string
  switch (panel) {
    case 'help':
      html = help()
      break
    case 'settings':
      html = settings()
      break
    case 'pause':
      html = pause(ride!)
      break
    case 'results':
      html = results(ride!, record)
      break
    case 'error':
      html =
        title('Ошибка запуска') +
        '<p class="lead">Не удалось открыть 3D-сцену. Для игры нужен WebGL 2. Проверьте, включено ли аппаратное ускорение в браузере.</p>' +
        action('back', 'В меню', 'home', 'primary')
  }
  el('dialog-body').innerHTML = html
  el('dialog').dataset.panel = panel
  el('dialog').scrollTop = 0
}

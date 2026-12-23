import { Stage, type Quality, type CameraMode } from './graphics/stage.ts'
import { Controller } from './play/input.ts'
import { Ride, step } from './play/ride.ts'
import { spots } from './play/spots.ts'
import { OceanSound } from './sound.ts'
import { best, el, icon, menu, preferences, saveBest, showSelection, store } from './ui.ts'
import { paintPanel, type Panel } from './panels.ts'
import { renderHUD, resetHUD, reward } from './hud.ts'
import { PhotoMode } from './photo.ts'

type Screen = 'home' | 'loading' | 'playing' | 'paused' | 'results' | 'photo'
const canvas = el('ocean') as HTMLCanvasElement
const dialog = el('dialog') as HTMLDialogElement
const controls = new Controller(canvas)
const sound = new OceanSound()
const p = preferences
let screen: Screen = 'home'
let stage: Stage | undefined
let ride: Ride | undefined
let last = 0,
  accumulator = 0,
  frameID = 0
let record = false
let panel: Panel | undefined
let fromPause = false
const photos: PhotoMode = new PhotoMode(
  redraw,
  leavePhoto,
  () => 'Surf-Rush-' + spots[p.index].id + '-' + Date.now(),
  () => {
    if (!stage || !ride) return Promise.resolve(null)
    return stage.snapshot(ride, photos.pose)
  }
)

function setScreen(state: Screen) {
  screen = state
  document.body.dataset.screen = state
  const scene = state !== 'home' && state !== 'loading'
  document.body.classList.toggle('playing', scene)
  el('home').hidden = scene
  el('hud').hidden = !scene || state === 'photo'
  el('photo').hidden = state !== 'photo'
  canvas.hidden = !scene
  el('utils').hidden = state === 'loading' || state === 'photo'
  el('curtain').hidden = state !== 'loading'
  el('camera').hidden = el('pause').hidden = !scene
  el('settings').hidden = scene
  el('fullscreen').hidden = scene || !document.fullscreenEnabled
  controls.reset()
  sound.active(state === 'playing')
}

function closePanel() {
  if (dialog.open) dialog.close()
  panel = undefined
}

function showPanel(destination: Panel) {
  panel = destination
  paintPanel(destination, ride, record)
  if (!dialog.open) dialog.showModal()
  const primary = dialog.querySelector<HTMLButtonElement>('.primary')
  primary?.focus({ preventScroll: true })
}

function home() {
  cancelAnimationFrame(frameID)
  closePanel()
  record = false
  ride = undefined
  setScreen('home')
  showSelection()
}

function finish() {
  if (!ride) return
  cancelAnimationFrame(frameID)
  const result = ride.mode === 'score' ? ride.score : Math.round(ride.longestRun)
  record = result > best(ride.wave.spot, ride.mode)
  if (record) saveBest(ride.wave.spot, ride.mode, result)
  setScreen('results')
  showPanel('results')
}

function rememberFreeRide() {
  if (ride?.mode !== 'free') return
  const distance = Math.round(ride.longestRun)
  if (distance > best(ride.wave.spot, ride.mode)) saveBest(ride.wave.spot, ride.mode, distance)
}

function pause() {
  if (screen !== 'playing') return
  cancelAnimationFrame(frameID)
  setScreen('paused')
  showPanel('pause')
}

function redraw() {
  if (ride && stage) stage.show(ride, p.camera, screen === 'photo' ? photos.pose : undefined)
}

function enterPhoto() {
  if (screen !== 'playing' && screen !== 'paused') return
  fromPause = screen === 'paused'
  cancelAnimationFrame(frameID)
  closePanel()
  setScreen('photo')
  photos.reset()
}

function leavePhoto() {
  if (fromPause) {
    setScreen('paused')
    showPanel('pause')
  } else resume()
  redraw()
}

function frame(now: number) {
  if (screen !== 'playing' || !ride || !stage) return
  if (document.hidden) {
    pause()
    return
  }
  const dt = Math.max(0, Math.min(0.2, (now - last) / 1000))
  if (dt < 0.00678) {
    frameID = requestAnimationFrame(frame)
    return
  }
  last = now
  accumulator += dt
  while (accumulator >= step && !ride.finished) {
    ride.tick(controls.sample())
    accumulator -= step
  }
  for (const event of ride.events) {
    sound.event(event)
    reward(event)
  }
  ride.events.length = 0
  if (ride.elapsed > 1) stage.monitor(dt)
  stage.show(ride, p.camera)
  sound.update(ride)
  renderHUD(ride)
  if (ride.finished) finish()
  else frameID = requestAnimationFrame(frame)
}

function resume() {
  closePanel()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  sound.wake(p.sound)
  setScreen('playing')
  last = performance.now()
  frameID = requestAnimationFrame(frame)
}

async function start() {
  if (screen === 'loading') return
  rememberFreeRide()
  cancelAnimationFrame(frameID)
  closePanel()
  setScreen('loading')
  sound.wake(p.sound)
  const spot = spots[p.index]
  try {
    stage ??= new Stage(canvas)
    stage.resize(p.quality)
    await stage.prepare(spot)
    ride = new Ride(spot, p.mode)
    record = false
    resetHUD(ride)
    accumulator = 0
    stage.show(ride, p.camera)
    resume()
  } catch (error) {
    console.error(error)
    home()
    showPanel('error')
  }
}

function back() {
  if (panel === 'pause') resume()
  else if (screen === 'paused') showPanel('pause')
  else if (screen === 'results' || panel === 'error') home()
  else closePanel()
}

function soundIcon() {
  const button = el('sound')
  button.innerHTML = icon(p.sound ? 'sound' : 'mute')
  button.setAttribute('aria-pressed', String(p.sound))
  button.title = p.sound ? 'Выключить звук (M)' : 'Включить звук (M)'
}
function toggleSound() {
  p.sound = !p.sound
  store('sound', p.sound ? 'on' : 'off')
  sound.wake(p.sound)
  sound.active(screen === 'playing')
  sound.click()
  soundIcon()
}

function view(mode: CameraMode) {
  p.camera = mode
  store('view', mode)
  if (ride && stage) stage.show(ride, mode)
  el('camera').setAttribute('aria-pressed', String(mode === 'pov'))
}
function toggleCamera() {
  view(p.camera === 'pov' ? 'chase' : 'pov')
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen()
  } catch {
    el('fullscreen').hidden = true
  }
}

menu()
soundIcon()
el('camera').setAttribute('aria-pressed', String(p.camera === 'pov'))
setScreen('home')
el('start').onclick = start
el('help').onclick = () => showPanel('help')
el('settings').onclick = () => showPanel('settings')
el('sound').onclick = toggleSound
el('fullscreen').onclick = fullscreen
el('pause').onclick = pause
el('camera').onclick = toggleCamera
el('close').onclick = back
dialog.addEventListener('cancel', (e) => {
  e.preventDefault()
  back()
})
dialog.addEventListener('click', (e) => {
  const target = (e.target as Element).closest<HTMLElement>('[data-action]')
  if (!target) return
  const action = target.dataset.action
  if (action === 'retry') void start()
  if (action === 'photo') enterPhoto()
  if (action === 'resume') resume()
  if (action === 'exit') {
    if (ride?.mode === 'free' && screen === 'paused') finish()
    else home()
  }
  if (action === 'help' || action === 'settings') showPanel(action)
  if (action === 'back') back()
  if (action === 'audio') {
    toggleSound()
    target.setAttribute('aria-checked', String(p.sound))
  }
  if (action === 'hints') {
    p.hints = !p.hints
    store('hints', p.hints ? 'on' : 'off')
    target.setAttribute('aria-checked', String(p.hints))
  }
})
dialog.addEventListener('change', (e) => {
  const target = e.target as HTMLSelectElement
  if (target.id === 'quality') {
    p.quality = target.value as Quality
    store('quality', p.quality)
    stage?.resize(p.quality)
    if (ride && stage) stage.show(ride, p.camera)
  }
  if (target.id === 'view') view(target.value as CameraMode)
})
document.addEventListener('fullscreenchange', () => {
  const btn = el('fullscreen')
  btn.innerHTML = icon(document.fullscreenElement ? 'window' : 'full')
  btn.title = document.fullscreenElement ? 'Выйти из полноэкранного режима (F)' : 'Во весь экран (F)'
  btn.setAttribute('aria-label', btn.title)
})
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || screen === 'loading') return
  if (screen === 'photo') {
    if ((e.code === 'Escape' || e.code === 'KeyV') && !e.repeat) {
      e.preventDefault()
      leavePhoto()
    } else photos.press(e)
    return
  }
  if (screen === 'playing' && controls.press(e)) return
  if (e.repeat || e.target instanceof HTMLSelectElement) return
  if (e.code === 'KeyM') {
    toggleSound()
    dialog.querySelector('[data-action=audio]')?.setAttribute('aria-checked', String(p.sound))
    return
  }
  if (dialog.open) {
    if (e.code === 'KeyP' && panel === 'pause') resume()
    if (e.code === 'KeyV' && panel === 'pause') enterPhoto()
    if (e.code === 'KeyR' && (panel === 'pause' || panel === 'results')) void start()
    return
  }
  if (e.code === 'KeyF') void fullscreen()
  if (screen === 'playing') {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault()
      pause()
    }
    if (e.code === 'KeyC') toggleCamera()
    if (e.code === 'KeyV') enterPhoto()
    if (e.code === 'KeyR') void start()
  } else if (screen === 'home') {
    if ((e.code === 'Enter' || e.code === 'Space') && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      void start()
    }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      showSelection((p.index + (e.code === 'ArrowRight' ? 1 : -1) + spots.length) % spots.length)
    }
  }
})
window.addEventListener('resize', () => {
  stage?.resize(p.quality)
  if (screen !== 'playing') redraw()
})
window.addEventListener('blur', pause)
window.addEventListener('pagehide', rememberFreeRide)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  pause()
})
canvas.addEventListener('webglcontextrestored', redraw)

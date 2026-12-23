import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

// Drive only the visible page and keyboard / touch controls, on the offline build.
const target = pathToFileURL(process.argv.find((arg) => arg.endsWith('.html')) || 'dist/Surf Rush.html').href
const channel = process.env.CHANNEL || 'chrome'
const folder = 'work/qa/' + channel
await mkdir(folder, { recursive: true })
const issues = [],
  checks = []
const browser = await chromium.launch({
  channel,
  headless: true,
  args: ['--enable-gpu', '--disable-background-timer-throttling'],
})
const note = (s) => {
  checks.push(s)
  console.log('OK', s)
}
async function open(touch = false) {
  const page = await browser.newPage({
    offline: true,
    viewport: touch ? { width: 390, height: 844 } : { width: 1440, height: 810 },
    deviceScaleFactor: touch ? 2 : 1,
    isMobile: touch,
    hasTouch: touch,
  })
  page.setDefaultTimeout(7500)
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) issues.push(m.type() + ': ' + m.text().slice(0, 800))
  })
  page.on('pageerror', (m) => issues.push(m.message))
  page.on('requestfailed', (m) => issues.push(m.url().slice(0, 120)))
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) issues.push('External request ' + req.url())
  })
  await page.goto(target)
  await page.waitForSelector('#locations button')
  await page.evaluate(() => document.fonts.ready)
  return page
}
async function shot(page, name) {
  await page.screenshot({ path: folder + '/' + name + '.jpg', quality: 94 })
}
async function assertScreen(page, screen) {
  await page.locator('body[data-screen="' + screen + '"]').waitFor({ state: 'attached' })
}

async function views(page) {
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [375, 667],
    [768, 1024],
    [834, 920],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [1440, 810],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(90)
    const area = await page.locator('#home button,#utils button:not([hidden]),h1').evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect()
        return { id: n.id || n.title, x: r.x, y: r.y, w: r.width, h: r.height }
      })
    )
    for (const box of area)
      assert.ok(
        box.w > 0 &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.w <= width + 0.5 &&
          box.y + box.h <= height + 0.5,
        JSON.stringify({ box, width, height })
      )
    await shot(page, 'menu-' + width)
  }
  note('Responsive layout, 320 to 1920 CSS px')
}

async function desktop() {
  const page = await open()
  const $ = (s) => page.locator(s)
  const press = (k) => page.keyboard.press(k)
  await views(page)
  assert.equal(await $('#place-name').innerText(), 'Оаху, Гавайи')
  await $('#help').click()
  assert.match(await $('#dialog-body').innerText(), /360/)
  await press('Escape')
  await $('#sound').click()
  assert.equal(await $('#sound').getAttribute('aria-pressed'), 'false')
  await press('m')
  assert.equal(await $('#sound').getAttribute('aria-pressed'), 'true')
  await $('#settings').click()
  await $('#quality').selectOption('low')
  await $('#view').selectOption('pov')
  await $('[data-action=hints]').click()
  await $('[data-action=back]').click()
  await press('ArrowRight')
  assert.equal(await $('#place-name').innerText(), 'Улувату, Бали')
  await page.reload()
  await $('#settings').click()
  assert.equal(await $('#quality').inputValue(), 'low')
  assert.equal(await $('#view').inputValue(), 'pov')
  assert.equal(await $('[data-action=hints]').getAttribute('aria-checked'), 'false')
  await press('Escape')
  if (await $('#fullscreen').isVisible()) {
    await $('#fullscreen').click()
    await page.waitForFunction(() => !!document.fullscreenElement)
    await press('f')
    await page.waitForFunction(() => !document.fullscreenElement)
  }
  await shot(page, 'bali')
  note('Help, sound, full screen where available, locations and persistent settings')
  await $('#start').click()
  await assertScreen(page, 'playing')
  assert.ok(await $('#keys').isHidden())
  assert.ok(await $('#next').isVisible())
  await page.waitForTimeout(450)
  await shot(page, 'pov')
  await press('c')
  await page.keyboard.down('ArrowLeft')
  await page.keyboard.down('s')
  await press('Space')
  await page.waitForTimeout(180)
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(480)
  await page.keyboard.up('s')
  await page.waitForFunction(() => document.querySelector('#score').textContent !== '0')
  await press('Escape')
  await assertScreen(page, 'paused')
  const time = await $('#time').innerText()
  await $('[data-action=photo]').click()
  await assertScreen(page, 'photo')
  assert.ok(await $('#hud').isHidden())
  await page.mouse.move(430, 450)
  await page.mouse.down()
  await page.mouse.move(210, 390, { steps: 10 })
  await page.mouse.up()
  await $('#zoom-in').click()
  await shot(page, 'photo-mode')
  const pending = page.waitForEvent('download')
  await $('#photo-save').click()
  const download = await pending
  await download.saveAs(folder + '/capture.png')
  assert.match(download.suggestedFilename(), /^Surf-Rush-bali-\d+\.png$/)
  await press('Escape')
  await assertScreen(page, 'paused')
  note('Orbit, zoom, clean PNG save, return to pause')
  await $('[data-action=help]').click()
  await press('Escape')
  await $('[data-action=settings]').click()
  await $('#quality').selectOption('high')
  await $('[data-action=hints]').click()
  await $('[data-action=back]').click()
  await page.waitForTimeout(1070)
  assert.equal(await $('#time').innerText(), time)
  await press('p')
  await assertScreen(page, 'playing')
  await page.waitForTimeout(250)
  await shot(page, 'chase')
  await press('r')
  await assertScreen(page, 'playing')
  assert.equal(await $('#score').innerText(), '0')
  await $('#pause').click()
  await $('[data-action=exit]').click()
  await assertScreen(page, 'home')
  note('Offline play, aerial trick, two cameras, pause, nested dialogs, quality change, restart')

  await $('#locations button').nth(2).click()
  await $('#free-mode').click()
  await shot(page, 'arctic')
  await $('#start').click()
  await assertScreen(page, 'playing')
  assert.ok(await $('#next').isHidden())
  await page.keyboard.down('d')
  await page.waitForFunction(() => document.querySelector('#hint').textContent.includes('Накрыло'))
  await page.keyboard.up('d')
  await page.waitForTimeout(685)
  await shot(page, 'underwater')
  await page.waitForTimeout(1550)
  assert.ok(await $('#notice').isHidden())
  await shot(page, 'recovery')
  await $('#pause').click()
  await $('[data-action=exit]').click()
  await assertScreen(page, 'results')
  await page.waitForTimeout(260)
  await shot(page, 'free-end')
  assert.match(await $('#dialog-body').innerText(), /Падения\s+1/)
  await $('[data-action=exit]').click()
  const freeRecord = await $('#best').innerText()
  assert.notEqual(freeRecord, '0')
  await page.reload()
  await assertScreen(page, 'home')
  assert.equal(await $('#best').innerText(), freeRecord)
  await $('#score-mode').click()
  assert.equal(await $('#best').innerText(), '0')
  await $('#free-mode').click()
  await $('#locations button').first().click()
  assert.equal(await $('#best').innerText(), '0')
  await page.close()
  note('Free ride, wipeout and recovery, separate records by location and mode')
}

async function phone() {
  const page = await open(true)
  const session = await page.context().newCDPSession(page)
  const $ = (s) => page.locator(s)
  await $('#start').tap()
  await assertScreen(page, 'playing')
  await page.waitForTimeout(460)
  await shot(page, 'portrait')
  const ctrls = ['left', 'jump', 'tuck']
  const touches = await Promise.all(
    ctrls.map(async (name, id) => {
      const b = await $('[data-control=' + name + ']').boundingBox()
      return { id, x: b.x + b.width * 0.5, y: b.y + b.height * 0.5 }
    })
  )
  const touch = (touchPoints) =>
    session.send('Input.dispatchTouchEvent', {
      type: touchPoints.length ? 'touchStart' : 'touchEnd',
      touchPoints,
    })
  await touch(touches)
  await page.waitForTimeout(275)
  assert.equal(await $('.touch .held').count(), 3)
  await shot(page, 'multitouch')
  await touch([])
  await page.waitForTimeout(140)
  assert.equal(await $('.touch .held').count(), 0)
  await page.waitForFunction(() => Number(document.querySelector('#score').innerText) > 0)
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(370)
  await shot(page, 'landscape')
  await $('#camera').tap()
  await $('#pause').tap()
  await assertScreen(page, 'paused')
  await $('[data-action=resume]').tap()
  await assertScreen(page, 'playing')
  await page.close()
  note('Touch portrait and landscape, three concurrent touches, camera and pause')
}

try {
  await desktop()
  await phone()
  assert.deepEqual(issues, [])
  note('No failed or external requests, no console errors or warnings')
} finally {
  await writeFile(folder + '/checks.json', JSON.stringify({ channel, checks, issues }, null, 2))
  await browser.close()
}

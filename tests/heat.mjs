// One real-time 90-second heat. The driver steers from the on-screen line
// guide and reacts to the same tube warnings a player sees.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { spots } from '../src/play/spots.ts'

const loc = process.argv[2] || 'oahu'
const index = spots.findIndex((s) => s.id === loc)
assert.ok(index >= 0, 'Unknown coast')
const channel = process.env.CHANNEL || 'chrome'
const folder = 'work/qa/' + channel + '/' + loc
await mkdir(folder, { recursive: true })
const browser = await chromium.launch({
  channel,
  headless: true,
  args: ['--enable-gpu', '--disable-background-timer-throttling'],
})
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1440, height: 810 } })
  const issues = []
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) issues.push(m.text().slice(0, 2000))
  })
  page.on('pageerror', (m) => issues.push(m.message))
  page.on('requestfailed', (m) => issues.push(m.url().slice(0, 120)))
  await page.goto(pathToFileURL(process.argv[3] || 'dist/Surf Rush.html').href)
  await page.locator('#locations button').nth(index).click()
  await page.locator('#start').click()
  await page.locator('body[data-screen=playing]').waitFor({ timeout: 8000, state: 'attached' })
  const start = performance.now()
  let left = false,
    right = false,
    down = 0,
    prev = 0,
    jumped = -1.85,
    shot = 0
  const captures = [1.22, 2.7, 4.7, 7.5, 11.6, 13.1, 17, 27, 42.4, 73.4]
  while (performance.now() - start < 115000) {
    const read = await page.evaluate(() => {
      const next = document.querySelector('#next').style
      return {
        player: parseFloat(next.getPropertyValue('--player')),
        gate:
          parseFloat(next.getPropertyValue('--gate-start')) +
          0.5 * parseFloat(next.getPropertyValue('--gate-width')),
        hint: document.querySelector('#notice').hidden ? '' : document.querySelector('#hint').textContent,
        screen: document.body.dataset.screen,
      }
    })
    if (read.screen !== 'playing') break
    const t = (performance.now() - start) / 1000
    const diff = read.gate - read.player
    const delta = read.player - prev
    const goal = diff - delta * 2.7
    prev = read.player
    if (goal < -3 !== left) {
      left = !left
      if (left) await page.keyboard.down('ArrowLeft')
      else await page.keyboard.up('ArrowLeft')
    }
    if (goal > 3 !== right) {
      right = !right
      if (right) await page.keyboard.down('ArrowRight')
      else await page.keyboard.up('ArrowRight')
    }
    if ((read.hint.includes('труба') || read.hint.includes('Пригнитесь')) && !down) {
      down = t + 9.3
      await page.keyboard.down('ArrowDown')
    }
    if (down && t >= down) {
      down = 0
      await page.keyboard.up('ArrowDown')
    }
    if (!down && t - jumped > 4.1) {
      jumped = t
      await page.keyboard.press('Space')
    }
    if (t > captures[shot]) {
      await page.screenshot({ path: folder + '/heat' + shot + '.jpg', quality: 94 })
      shot++
    }
    await page.waitForTimeout(68)
  }
  await page.waitForTimeout(320)
  const summary = {
    seconds: (performance.now() - start) / 1000,
    final: await page.locator('#dialog-body').innerText(),
    issues,
  }
  await page.screenshot({ path: folder + '/finish.jpg', quality: 94 })
  assert.ok(summary.final.includes('ФИНИШ'))
  const score = await page.locator('#score').textContent()
  await page.locator('[data-action=exit]').click()
  await page.reload()
  summary.best = await page.locator('#best').innerText()
  console.log(summary)
  await writeFile(folder + '/heat.json', JSON.stringify(summary, null, 2))
  assert.deepEqual(issues, [])
  assert.notEqual(summary.best, '0')
  assert.equal(summary.best, score)
  assert.ok(summary.seconds >= 89.9 && summary.seconds <= 95)
} finally {
  await browser.close()
}

import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { WebSocket } from 'ws'
import { chromium, firefox, webkit } from 'playwright'
import { openRoom } from './server.mjs'

test('two tabs exchange plain text and reconnect without duplicating a note', { timeout: 90000 },
  t => exchange(t, false))
test('a second server accepts notes while the first restarts', {
  timeout: 90000, skip: Number(process.versions.node.split('.')[0]) < 24,
}, t => exchange(t, true))

async function exchange(t, shared) {
  const folder = mkdtempSync(join(tmpdir(), 'studio-'))
  const options = shared ? { shared: folder } : { folder }
  let room, peer
  t.after(async () => {
    await room?.close()
    await peer?.close()
    rmSync(folder, { recursive: true, force: true })
  })
  room = await openRoom(options)
  if (shared) peer = await openRoom(options)
  const { url } = room
  const engines = { chromium, firefox, webkit }
  const engine = process.env.BLASTO_CHAT_BROWSER || 'chromium'
  assert.ok(Object.hasOwn(engines, engine), 'Choose chromium, firefox or webkit')
  const browser = await engines[engine].launch({
    executablePath: process.env[engine.toUpperCase() + '_PATH'],
    ...(engine === 'chromium' && { chromiumSandbox: true }),
  })
  t.diagnostic(engine + ' ' + browser.version())
  t.after(() => browser.close())
  const errors = []
  const context = await browser.newContext()
  const maya = await context.newPage()
  const owen = await context.newPage()
  await owen.setViewportSize({ width: 360, height: 700 })
  for (const page of [maya, owen]) {
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(page === owen && shared ? peer.url : url)
    await page.getByText('Connected', { exact: true }).waitFor()
  }
  await owen.getByLabel('Posting as').selectOption({ label: 'Owen' })
  async function send(page, text) {
    await page.getByRole('textbox').fill(text)
    await page.getByRole('button', { name: 'Send' }).click()
  }
  const markup = '<b>Blue</b> & white?'
  await send(maya, markup)
  await owen.getByText(markup, { exact: true }).waitFor()
  assert.equal(await owen.locator('bdi > *').count(), 0)
  await send(maya, markup)
  await maya.getByText('You just sent that note.').waitFor()
  assert.equal(await maya.getByRole('textbox').inputValue(), markup)
  await send(owen, 'Yes!')
  await maya.getByText('Yes!', { exact: true }).waitFor()
  await maya.getByRole('textbox').fill('See you tomorrow')
  await room.close()
  await maya.getByText('Connecting…', { exact: true }).waitFor()
  assert.ok(await maya.getByRole('button').isDisabled())

  const restart = () => openRoom({ ...options, port: Number(new URL(url).port) })
  if (!shared) room = await restart()
  const visitorUrl = peer?.url ?? url
  const visitor = new WebSocket(visitorUrl + '/send', { origin: visitorUrl })
  await once(visitor, 'open')
  const reply = once(visitor, 'message')
  visitor.send(JSON.stringify({ author: 'Owen', text: 'The kiln is ready.' }))
  assert.ok(JSON.parse((await reply)[0]).id)
  visitor.close()
  if (shared) {
    await owen.getByText('The kiln is ready.', { exact: true }).waitFor()
    room = await restart()
  }
  for (const page of [maya, owen]) await page.getByText('Connected', { exact: true }).waitFor()
  assert.equal(await maya.getByRole('textbox').inputValue(), 'See you tomorrow')
  await maya.getByRole('textbox').press('Enter')
  await owen.getByText('See you tomorrow', { exact: true }).waitFor()
  for (const page of [maya, owen]) {
    assert.deepEqual(await page.locator('bdi').allTextContents(), [markup, 'Yes!', 'The kiln is ready.', 'See you tomorrow'])
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  }
  assert.deepEqual(errors, [])
}

import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import test from 'node:test'
import { WebSocket } from 'ws'
import { chromium, firefox, webkit } from 'playwright'
import { openRoom } from './server.mjs'

test('two tabs exchange plain text and reconnect without duplicating a note', { timeout: 90000 },
  t => exchange(t, false))
test('a second server accepts notes while the first restarts', {
  timeout: 90000, skip: Number(process.versions.node.split('.')[0]) < 24,
}, t => exchange(t, true))

async function launchBrowser(t) {
  const engines = { chromium, firefox, webkit }
  const engine = process.env.BLASTO_CHAT_BROWSER || 'chromium'
  assert.ok(Object.hasOwn(engines, engine), 'Choose chromium, firefox or webkit')
  const browser = await engines[engine].launch({
    executablePath: process.env[engine.toUpperCase() + '_PATH'],
    ...(engine === 'chromium' && { chromiumSandbox: true }),
  })
  t.diagnostic(engine + ' ' + browser.version())
  t.after(() => browser.close())
  return browser
}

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
  const browser = await launchBrowser(t)
  const errors = []
  const context = await browser.newContext()
  const maya = await context.newPage()
  const owen = await context.newPage()
  await maya.clock.install()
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
  assert.ok(await maya.getByRole('button', { name: 'Send' }).isDisabled())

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
    await page.getByText('See you tomorrow', { exact: true }).waitFor()
    assert.deepEqual(await page.locator('bdi').allTextContents(), [markup, 'Yes!', 'The kiln is ready.', 'See you tomorrow'])
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  }
  // Lose a real receipt after the server saved the note. Keep both feeds live.
  await maya.waitForFunction(() => !document.querySelector('#draft').readOnly)
  await maya.evaluate(() => {
    socket.onmessage = event => event.target.close()
  })
  await send(maya, 'At noon?')
  await maya.getByText('Check the room before sending again.').waitFor()
  await owen.getByText('At noon?', { exact: true }).waitFor()
  await send(owen, 'Perfect.')
  await maya.getByText('Perfect.', { exact: true }).waitFor()
  assert.equal(await maya.getByRole('textbox').inputValue(), 'At noon?')
  await maya.getByText('Connected', { exact: true }).waitFor()
  const sends = []
  maya.on('websocket', ws => ws.on('framesent', event => sends.push(JSON.parse(event.payload))))
  const original = await maya.evaluate(() => pending.sendId)
  await maya.reload()
  await maya.getByText('Connected', { exact: true }).waitFor()
  await maya.getByText('Perfect.', { exact: true }).waitFor()
  assert.equal(await maya.getByRole('textbox').inputValue(), 'At noon?')
  assert.equal(await maya.getByLabel('Posting as').inputValue(), 'Maya')
  await maya.getByText('Check the room before sending again.').waitFor()
  assert.deepEqual(sends, [])
  // The server must still see an invalid control character in a retry.
  await send(maya, '\tAt noon?')
  await maya.getByText('Send one line of plain text.').waitFor()
  assert.equal(await maya.getByRole('textbox').inputValue(), '\tAt noon?')
  // Changing only spaces around the note should recover the lost receipt.
  await send(maya, '\u00a0At noon?  ')
  await maya.waitForFunction(() => document.querySelector('#draft').value === '')
  assert.equal(sends.length, 2)
  assert.equal(sends[0].sendId, original)
  assert.equal(sends[1].sendId, original)
  await maya.reload()
  await maya.getByText('Connected', { exact: true }).waitFor()
  assert.equal(await maya.getByRole('textbox').inputValue(), '')
  assert.equal(sends.length, 2)
  await send(maya, 'See you then.')
  for (const page of [maya, owen]) {
    await page.getByText('See you then.', { exact: true }).waitFor()
    assert.deepEqual((await page.locator('bdi').allTextContents()).slice(4), ['At noon?', 'Perfect.', 'See you then.'])
  }
  // Keep a receipt without closing the socket. An open connection can still
  // stop replying. Later, deliver the old receipt while another send is pending.
  await maya.waitForFunction(() => !document.querySelector('#draft').readOnly)
  await maya.evaluate(() => {
    const receive = socket.onmessage
    socket.onmessage = event => { window.lateReply = () => receive(event) }
  })
  await send(maya, 'Save a seat?')
  await maya.waitForFunction(() => window.lateReply !== undefined)
  await owen.getByText('Save a seat?', { exact: true }).waitFor()
  await send(owen, 'Seat A1.')
  await maya.getByText('Seat A1.', { exact: true }).waitFor()
  assert.equal(await maya.getByRole('textbox').isEditable(), false)
  await maya.clock.fastForward(10_000)
  assert.equal(await maya.getByRole('textbox').isEditable(), true)
  await maya.getByText('Check the room before sending again.').waitFor()
  await maya.getByText('Connected', { exact: true }).waitFor()
  assert.equal(await maya.getByRole('textbox').inputValue(), 'Save a seat?')
  await maya.getByRole('button', { name: 'Send' }).click()
  await maya.waitForFunction(() => document.querySelector('#draft').value === '')
  await maya.evaluate(() => {
    const receive = socket.onmessage
    socket.onmessage = event => { window.newReply = () => receive(event) }
  })
  await send(maya, 'Thank you!')
  await maya.waitForFunction(() => window.newReply !== undefined)
  await maya.evaluate(() => window.lateReply())
  assert.equal(await maya.getByRole('textbox').inputValue(), 'Thank you!')
  assert.equal(await maya.getByRole('textbox').isEditable(), false)
  await maya.evaluate(() => window.newReply())
  assert.equal(await maya.getByRole('textbox').inputValue(), '')
  for (const page of [maya, owen]) {
    await page.getByText('Thank you!', { exact: true }).waitFor()
    assert.deepEqual((await page.locator('bdi').allTextContents()).slice(7),
      ['Save a seat?', 'Seat A1.', 'Thank you!'])
  }
  assert.deepEqual(errors, [])
}

test('read earlier notes through live updates and a fresh snapshot', { timeout: 60000 }, async t => {
  const room = await openRoom()
  t.after(() => room.close())
  const browser = await launchBrowser(t)
  const page = await browser.newPage({ viewport: { width: 360, height: 700 } })
  await page.goto(room.url)
  await page.getByText('Connected', { exact: true }).waitFor()
  const log = page.getByRole('log')
  const draft = page.getByRole('textbox')
  const latest = page.getByRole('button', { name: 'Jump to latest' })
  const writer = new WebSocket(room.url + '/send', { origin: room.url })
  t.after(() => writer.terminate())
  await once(writer, 'open')
  const label = n => 'Note ' + n + (n % 2 ? ' · blue glaze'.repeat(7) : '')
  async function post(n) {
    if (n > 1 && n % 8 === 1) await wait(1050)
    const reply = once(writer, 'message')
    writer.send(JSON.stringify({ author: 'Owen', text: label(n) }))
    assert.ok(JSON.parse((await reply)[0]).id)
  }
  const seen = n => page.getByText(label(n), { exact: true }).waitFor()
  const gap = () => log.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop)
  const offset = () => page.getByText('Note 6', { exact: true }).evaluate(text =>
    text.closest('li').getBoundingClientRect().top - text.closest('ol').getBoundingClientRect().top)

  for (let i = 1; i <= 19; i++) await post(i)
  await seen(19)
  assert.ok(Math.abs(await gap()) <= 2)
  await draft.fill('Still writing')
  await log.evaluate(el => {
    el.scrollTop += el.children[5].getBoundingClientRect().top - el.getBoundingClientRect().top + 10
  })
  const before = await offset()
  await post(20)
  await seen(20)
  assert.ok(Math.abs(await offset() - before) <= 1, 'keep the reading position')
  await post(21)
  await seen(21)
  assert.equal(await log.locator('li').count(), 20)
  assert.ok(Math.abs(await offset() - before) <= 1, 'account for removal of a wrapped note')

  // A fresh connection without an event cursor receives the whole room.
  await page.evaluate(() => feed.close())
  await post(22)
  await page.evaluate(() => receive())
  await seen(22)
  assert.ok(Math.abs(await offset() - before) <= 1, 'find the same note in the snapshot')
  assert.equal(await draft.inputValue(), 'Still writing')
  assert.ok(await draft.evaluate(el => document.activeElement === el))
  await latest.press('Enter')
  assert.ok(Math.abs(await gap()) <= 2)
  assert.ok(await log.evaluate(el => document.activeElement === el))
  await post(23)
  await seen(23)
  assert.ok(Math.abs(await gap()) <= 2)
  assert.ok(await latest.isHidden())

  // The first visible note is now the one that will expire.
  await log.evaluate(el => { el.scrollTop = 12 })
  await post(24)
  await seen(24)
  assert.equal(await log.evaluate(el => el.scrollTop), 0)
  assert.equal(await log.locator('bdi').first().textContent(), label(5))
  await latest.click()
  assert.ok(Math.abs(await gap()) <= 2)
  assert.equal(await draft.inputValue(), 'Still writing')
})

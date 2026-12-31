import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { WebSocket } from 'ws'
import { chromium } from 'playwright'
import { openRoom } from './server.mjs'

test('two tabs exchange plain text and reconnect without duplicating a note', { timeout: 90000 }, async t => {
  const folder = mkdtempSync(join(tmpdir(), 'studio-'))
  let room = await openRoom({ folder })
  const { url } = room
  t.after(async () => {
    await room.close()
    rmSync(folder, { recursive: true, force: true })
  })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  t.after(() => browser.close())
  const errors = []
  const context = await browser.newContext()
  const maya = await context.newPage()
  const owen = await context.newPage()
  await owen.setViewportSize({ width: 360, height: 700 })
  for (const page of [maya, owen]) {
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(url)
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

  room = await openRoom({ folder, port: Number(new URL(url).port) })
  const visitor = new WebSocket(url + '/send', { origin: url })
  await once(visitor, 'open')
  const reply = once(visitor, 'message')
  visitor.send(JSON.stringify({ author: 'Owen', text: 'The kiln is ready.' }))
  assert.ok(JSON.parse((await reply)[0]).id)
  visitor.close()
  for (const page of [maya, owen]) await page.getByText('Connected', { exact: true }).waitFor()
  assert.equal(await maya.getByRole('textbox').inputValue(), 'See you tomorrow')
  await maya.getByRole('textbox').press('Enter')
  await owen.getByText('See you tomorrow', { exact: true }).waitFor()
  for (const page of [maya, owen]) {
    assert.deepEqual(await page.locator('bdi').allTextContents(), [markup, 'Yes!', 'The kiln is ready.', 'See you tomorrow'])
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
  }
  assert.deepEqual(errors, [])
})

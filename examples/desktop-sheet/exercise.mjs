import assert from 'node:assert/strict'

export async function checkEdits(page) {
  const text = selector => page.locator(selector).textContent()
  const focused = () => page.evaluate(() => document.activeElement.id)
  const ready = () => page.locator('#save:enabled').waitFor({ timeout: 15000 })
  await ready()
  assert.equal(await text('#total'), '$324.50')
  assert.equal(await text('#count'), '33')
  assert.equal(await focused(), 'B1')
  await page.keyboard.type('9')
  assert.equal(await text('#D1'), '$130.50')
  assert.equal(await text('#total'), '$368.00')
  await page.keyboard.press('Enter')
  assert.equal(await focused(), 'B2')
  await page.keyboard.press('ArrowRight')
  assert.equal(await focused(), 'C2')
  assert.match(await text('#formula'), /D2 = B2 × C2/)
  await page.keyboard.type('8.999')
  assert.equal(await text('#total'), '—')
  assert.equal(await text('#D2'), '—')
  assert.equal(await page.locator('#C2').getAttribute('aria-invalid'), 'true')
  assert.match(await text('[role=status]'), /C2.*decimal/)
  assert.ok(await page.locator('#save').isDisabled())
  await page.keyboard.press('Escape')
  assert.equal(await text('#total'), '$368.00')
  await page.keyboard.press('Shift+Enter')
  assert.equal(await focused(), 'C1')
  await page.keyboard.type('0.01')
  assert.equal(await text('#D1'), '$0.09')
  assert.equal(await text('#amount'), '$237.59')
  await page.keyboard.press('Tab')
  assert.equal(await focused(), 'A2')
  await page.keyboard.type('<b>Aster</b>')
  await page.keyboard.press('Control+s')
  assert.equal(await text('#state'), 'Saved locally')
  await page.reload()
  await ready()
  assert.equal(await page.locator('#A2').inputValue(), '<b>Aster</b>')
  assert.equal(await page.locator('tbody b').count(), 0)
  assert.equal(await text('#total'), '$237.59')
  await page.locator('#restore').click()
  assert.equal(await text('#total'), '$324.50')
  assert.equal(await text('#state'), 'Unsaved')
  await checkPaste(page)
}

// Supply only the event's plain text. Never read or write the device clipboard.
async function checkPaste(page) {
  const paste = async (id, text) => {
    const cell = page.locator('#' + id)
    await cell.focus()
    return cell.evaluate((input, value) => {
      const event = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'clipboardData', {
        value: { getData: type => type === 'text/plain' ? value : '' },
      })
      input.dispatchEvent(event)
      return event.defaultPrevented
    }, text)
  }
  const values = () => page.locator('tbody input').evaluateAll(inputs => inputs.map(input => input.value))
  const text = selector => page.locator(selector).textContent()
  const before = await values()
  assert.equal(await paste('A1', 'Lilies'), false)
  for (const [id, block, reason] of [
    ['B1', '2\t10.00\n3\t4.555', /C2.*decimal/],
    ['A2', 'Tulips\t2\nLilies', /rectangle/],
    ['C6', '9\t2', /A1:C6/],
    ['B6', '1\n2', /A1:C6/],
    ['A1', 'a'.repeat(512) + '\t2', /too large/],
  ]) {
    assert.equal(await paste(id, block), true)
    assert.match(await text('[role=status]'), reason)
    assert.deepEqual(await values(), before)
    assert.equal(await text('#total'), '$324.50')
  }
  assert.equal(await paste('B1', '2\t10.00\r\n3\t4.50\r\n'), true)
  assert.equal(await text('#formula'), 'D1 = B1 × C1 = $20.00')
  assert.equal(await text('#D2'), '$13.50')
  assert.equal(await text('#count'), '24')
  assert.equal(await text('#total'), '$193.00')
  assert.equal(await text('#state'), 'Unsaved')
  await page.keyboard.press('Escape')
  assert.equal(await text('#total'), '$233.00')
  assert.equal(await paste('A1', '<b>Tulips</b>\nLilies'), true)
  assert.equal(await page.locator('tbody b').count(), 0)
  assert.deepEqual((await values()).slice(0, 6), ['<b>Tulips</b>', '6', '10.00', 'Lilies', '3', '4.50'])
  await page.locator('#C1').fill('bad')
  await paste('B1', '2\n3')
  assert.equal(await text('#D1'), '—')
  assert.equal(await text('#D2'), '$13.50')
  assert.ok(await page.locator('#save').isDisabled())
  await paste('C1', '10.00\n4.50')
  assert.equal(await text('#total'), '$193.00')
  assert.ok(await page.locator('#save').isEnabled())
  await page.reload()
  await page.locator('#save:enabled').waitFor()
  assert.equal(await text('#total'), '$237.59')
  await page.locator('#restore').click()
}

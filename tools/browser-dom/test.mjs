import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import test from 'node:test'
import { chromium, firefox, webkit } from 'playwright'

test('bind browser calls to typed controls and a media query', { timeout: 180000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'blasto-dom-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const compiler = process.env.BLASTO || 'blasto'
  execFileSync(compiler, ['test', 'example/booking.blasto'], { stdio: 'inherit' })
  const files = new Map()
  const scripts = new Map()
  // Each page imports its own generated kit and checks against its declarations.
  function addPage(path, html, script, source, names) {
    const folder = join(dir, path)
    const kit = join(folder, 'kit')
    execFileSync(compiler, ['build', source, '--emit=browser', '--release',
      ...names.flatMap(name => ['--function', name]), '-o', kit], { stdio: 'inherit' })
    copyFileSync('index.d.mts', join(folder, 'index.d.mts'))
    const entry = basename(script, '.mts')
    copyFileSync(script, join(folder, entry + '.mts'))
    scripts.set(path + entry + '.mjs', join(folder, entry))
    files.set(path, readFileSync(html))
    files.set(path + 'index.mjs', readFileSync('index.mjs'))
    files.set(path + 'kit/blasto.mjs', readFileSync(join(kit, 'blasto.mjs')))
    files.set(path + 'kit/program.wasm', readFileSync(join(kit, 'program.wasm')))
  }
  const calendar = '../../examples/calendar-money/form'
  addPage('/', 'example/index.html', 'example/main.mts', 'example/booking.blasto',
    ['booking', 'itinerary', 'meet', 'picnic', 'nextTicket', 'gate'])
  addPage('/shop/', calendar + '.html', calendar + '.mts', calendar + '.blasto', ['pickupTime', 'orderBy'])
  addPage('/drinks/', 'example/search.html', 'example/search.mts', '../../examples/menu-search.blasto', ['search'])
  addPage('/guests/', 'example/guests.html', 'example/guests.mts', 'example/guests.blasto', ['guestCount', 'groupCount'])
  copyFileSync('typecheck.mts', join(dir, 'typecheck.mts'))
  execFileSync(process.execPath, [
    'node_modules/typescript/bin/tsc', '--strict', '--target', 'es2022', '--module', 'nodenext',
    join(dir, 'typecheck.mts'), ...Array.from(scripts.values(), entry => entry + '.mts'),
  ], { stdio: 'inherit' })
  for (const [path, entry] of scripts) files.set(path, readFileSync(entry + '.mjs'))

  const server = createServer(({ url }, response) => {
    if (!files.has(url)) return response.writeHead(404).end()
    const type = url.endsWith('/') ? 'text/html' : url.endsWith('.wasm') ? 'application/wasm' : 'text/javascript'
    response.writeHead(200, { 'Content-Type': type }).end(files.get(url))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const engine = process.env.BLASTO_DOM_BROWSER || 'chromium'
  const engines = { chromium, firefox, webkit }
  assert.ok(Object.hasOwn(engines, engine), 'Choose chromium, firefox or webkit')
  const browser = await engines[engine].launch({
    executablePath: process.env[engine.toUpperCase() + '_PATH'],
    ...(engine === 'chromium' && { chromiumSandbox: true }),
  })
  t.diagnostic(engine + ' ' + browser.version())
  t.after(() => browser.close())
  // A conversion from UTC midnight to local time here would select the previous day.
  const page = await browser.newPage({ timezoneId: 'America/Los_Angeles' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const result = page.locator('#rows')
  async function expect(text) {
    await result.filter({ hasText: text }).waitFor()
    assert.equal(await result.textContent(), text)
  }

  const origin = 'http://127.0.0.1:' + server.address().port
  await page.goto(origin + '/guests/')
  const list = page.getByLabel('Guest list')
  const count = page.locator('#count')
  const prompt = 'Choose a UTF-8 list up to 1,000 bytes.'
  async function choose(bytes, expected) {
    await list.setInputFiles({ name: 'names.txt', mimeType: 'text/plain', buffer: Buffer.from(bytes) })
    await count.filter({ hasText: expected }).waitFor({ timeout: 5000 })
    assert.equal(await count.textContent(), expected)
  }
  await count.filter({ hasText: prompt }).waitFor({ timeout: 5000 })
  const uploads = []
  const record = request => uploads.push(request.url())
  page.on('request', record)
  await choose('\uFEFFMia\r\n\n茶\rMia', '3 guests')
  await choose('é'.repeat(500), '1 guest')
  await choose('é'.repeat(500) + 'a', prompt)
  await choose('', '0 guests')
  await choose([0xc3, 0x28], prompt)
  await choose('Mia\nJo\n', '2 guests')
  await page.getByRole('button', { name: 'Clear list' }).click()
  await count.filter({ hasText: prompt }).waitFor({ timeout: 5000 })
  const lists = page.getByLabel('Team lists')
  const total = page.locator('#total')
  const groupPrompt = 'Choose up to three UTF-8 lists totaling at most 1,000 bytes.'
  async function chooseGroup(files, expected) {
    await lists.setInputFiles(files.map(bytes => ({
      name: 'names.txt', mimeType: 'text/plain', buffer: Buffer.from(bytes),
    })))
    await total.filter({ hasText: expected }).waitFor({ timeout: 5000 })
    assert.equal(await total.textContent(), expected)
  }
  await total.filter({ hasText: groupPrompt }).waitFor({ timeout: 5000 })
  await chooseGroup(['Mia', 'Jo\nMia', '\uFEFF  '], '3 guests')
  await chooseGroup(['Mia', [0xc3, 0x28]], groupPrompt)
  await chooseGroup(['é'.repeat(498), 'Jo', 'Bo'], '3 guests')
  await chooseGroup(['é'.repeat(498), 'Jo', 'Mia'], groupPrompt)
  await chooseGroup([''], '0 guests')
  await chooseGroup(['', '', '', ''], groupPrompt)
  await chooseGroup(['Bo'], '1 guest')
  await choose('Mia\nJo', '2 guests')
  await page.getByRole('button', { name: 'Clear teams' }).click()
  await total.filter({ hasText: groupPrompt }).waitFor({ timeout: 5000 })
  assert.equal(await count.textContent(), '2 guests')
  page.off('request', record)
  assert.deepEqual(uploads, [])

  // Finish the old file last, then clear and dispose during later reads.
  const reads = await page.evaluate(async () => {
    const { bindAsyncOutput, bindOutput } = await import('./index.mjs')
    const form = document.querySelector('form')
    const output = document.querySelector('output')
    const input = document.createElement('input')
    input.type = 'file'
    input.id = 'other'
    form.append(input)
    const calls = []
    const delayed = []
    const options = {
      output: 'count', invalid: 'Invalid', pending: 'Reading',
      calculate: async text => { calls.push(text); return text },
    }
    const source = { kind: 'fileText', id: 'other', maxBytes: 4 }
    for (const maxBytes of [undefined, '4', 0, 1.5, 1048577]) {
      try {
        bindOutput({ ...options, inputs: [{ ...source, maxBytes }] })
        throw new Error('Accepted a bad file limit')
      } catch (e) {
        if (!(e instanceof TypeError)) throw e
      }
    }
    const active = bindOutput({ ...options, inputs: [source] })
    function select(text) {
      const transfer = new DataTransfer()
      transfer.items.add(new File([text], 'list.txt'))
      input.files = transfer.files
      input.files[0].arrayBuffer = () => new Promise(resolve => {
        delayed.push(() => resolve(new TextEncoder().encode(text).buffer))
      })
      input.dispatchEvent(new Event('change'))
    }
    const tick = () => new Promise(resolve => setTimeout(resolve, 0))
    input.disabled = true
    select('skip')
    input.disabled = false
    input.setCustomValidity('Choose again')
    select('skip')
    input.setCustomValidity('')
    select('large')
    const states = [output.value, delayed.length]
    select('old')
    select('new')
    states.push(output.value)
    delayed[1]()
    await tick()
    delayed[0]()
    await tick()
    states.push(output.value)
    select('gone')
    input.value = ''
    delayed[2]()
    await tick()
    states.push(output.value)
    select('last')
    active.dispose()
    output.value = 'Closed'
    delayed[3]()
    await tick()
    states.push(output.value)
    input.value = ''
    const stopped = []
    const next = bindAsyncOutput({
      ...options, inputs: [source],
      calculate(signal, text) {
        calls.push(text)
        signal.addEventListener('abort', () => stopped.push(text))
        return text
      },
    })
    select('one')
    delayed[4]()
    await tick()
    states.push(output.value)
    select('two')
    states.push(stopped.length)
    next.dispose()
    delayed[5]()
    await tick()

    // Reset just the drink while a separate form is reading the guest
    // list. The file is still selected but the old drink is gone.
    const drinks = document.createElement('form')
    drinks.innerHTML = '<input id="choice" value="tea">'
    document.body.append(drinks)
    drinks.querySelector('input').value = 'coffee'
    select('Mia')
    const order = bindOutput({
      ...options, inputs: [source, { kind: 'text', id: 'choice' }],
      calculate(name, drink) {
        calls.push(name + ' ordered ' + drink)
        return drink
      },
    })
    drinks.reset()
    delayed.at(-1)()
    await tick()
    delayed.at(-1)()
    await tick()
    states.push(output.value)
    order.dispose()
    drinks.remove()
    return { states, calls, stopped }
  })
  assert.deepEqual(reads, {
    states: ['Invalid', 0, 'Reading', 'new', 'Invalid', 'Closed', 'one', 1, 'tea'],
    calls: ['new', 'one', 'Mia ordered tea'], stopped: ['one'],
  })

  // Control completion order independently of the chooser order.
  const groups = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.id = 'teams'
    document.body.append(input)
    const calls = []
    const delayed = []
    const output = document.getElementById('total')
    const source = { kind: 'fileTexts', id: input.id, maxBytes: 4, maxFiles: 2 }
    const options = {
      output: 'total', invalid: 'Invalid', pending: 'Reading',
      calculate: texts => { calls.push(texts); return texts.join('|') },
    }
    for (const invalid of [
      ...[undefined, '2', 0, 1.5, 17].map(maxFiles => ({ ...source, maxFiles })),
      { ...source, maxBytes: 0 }, { ...source, id: 'list' }, { ...source, kind: 'fileText' },
    ]) {
      try {
        bindOutput({ ...options, inputs: [invalid] })
        throw new Error('Accepted an invalid picker')
      } catch (e) {
        if (!(e instanceof TypeError)) throw e
      }
    }
    const binding = bindOutput({ ...options, inputs: [source] })
    function select(...texts) {
      const transfer = new DataTransfer()
      for (const text of texts) {
        const file = new File([text ?? ''], 'same.txt')
        file.arrayBuffer = () => {
          if (text === null) return Promise.reject(new Error('Read failed'))
          return new Promise(resolve => {
            delayed.push(() => resolve(new TextEncoder().encode(text).buffer))
          })
        }
        transfer.items.add(file)
      }
      input.files = transfer.files
      input.dispatchEvent(new Event('change'))
    }
    const tick = () => new Promise(resolve => setTimeout(resolve, 0))
    select('abc', 'de')
    select('a', 'b', 'c')
    const states = [output.value, delayed.length]
    select('old')
    select('AB', 'CD')
    delayed[2]()
    await tick()
    states.push(output.value)
    delayed[1]()
    await tick()
    delayed[0]()
    await tick()
    states.push(output.value)
    select('a', 'b')
    const reverse = new DataTransfer()
    reverse.items.add(input.files[1])
    reverse.items.add(input.files[0])
    input.files = reverse.files
    delayed[3]()
    delayed[4]()
    await tick()
    states.push(output.value)
    select('ok', null)
    delayed[5]()
    await tick()
    states.push(output.value)
    select('last')
    binding.dispose()
    output.value = 'Closed'
    delayed[6]()
    await tick()
    return { states, calls, final: output.value }
  })
  assert.deepEqual(groups, {
    states: ['Invalid', 0, 'Reading', 'AB|CD', 'Invalid', 'Invalid'], calls: [['AB', 'CD']], final: 'Closed',
  })

  await page.goto(origin + '/drinks/')
  const search = page.getByRole('searchbox', { name: 'Drink name' })
  const drink = page.locator('#drink')
  await drink.filter({ hasText: 'Mint tea' }).waitFor()
  // The browser can send its final input before or after compositionend.
  const interim = await search.evaluate(field => {
    field.dispatchEvent(new CompositionEvent('compositionstart'))
    field.value = 'é'.repeat(31)
    field.dispatchEvent(new InputEvent('input', { isComposing: true }))
    const before = document.querySelector('#drink').value
    field.value = 'café'
    field.dispatchEvent(new InputEvent('input', { isComposing: true }))
    field.dispatchEvent(new CompositionEvent('compositionend'))
    return before
  })
  assert.equal(interim, 'Mint tea')
  await drink.filter({ hasText: 'Café latte' }).waitFor()
  await search.fill(' café ')
  await search.press('Enter')
  assert.equal(await drink.textContent(), 'Café latte')
  await search.fill('')
  assert.equal(await drink.textContent(), 'Enter a name')
  await search.fill('é'.repeat(30))
  assert.equal(await drink.textContent(), 'No match')
  await search.fill('é'.repeat(30) + 'a')
  assert.equal(await drink.textContent(), 'Enter up to 60 UTF-8 bytes.')
  await page.getByRole('button', { name: 'Start over' }).click()
  await drink.filter({ hasText: 'Mint tea' }).waitFor()
  assert.equal(await search.inputValue(), 'tea')

  const composition = await page.evaluate(async () => {
    const { bindAsyncOutput } = await import('./index.mjs')
    const form = document.createElement('form')
    form.innerHTML = '<textarea id="word">tea</textarea><input id="iced" type="checkbox"><output id="answer"></output>'
    document.body.append(form)
    const [word, iced, answer] = form.elements
    const calls = []
    const tick = () => new Promise(resolve => setTimeout(resolve, 10))
    const binding = bindAsyncOutput({
      inputs: [{ kind: 'text', id: 'word' }, { kind: 'checked', id: 'iced' }],
      output: 'answer', invalid: 'Invalid', pending: 'Waiting',
      calculate: (signal, value, cold) => new Promise(resolve => calls.push({ signal, value, cold, resolve })),
    })
    function begin() {
      word.dispatchEvent(new CompositionEvent('compositionstart'))
      word.value = 'ちゃ'
      word.dispatchEvent(new InputEvent('input', { isComposing: true }))
    }
    function end() {
      word.value = '茶'
      word.dispatchEvent(new CompositionEvent('compositionend'))
    }

    calls[0].signal.addEventListener('abort', () => binding.refresh())
    begin()
    const aborted = calls[0].signal.aborted
    calls[0].resolve('Too late')
    iced.click()
    binding.refresh()
    await tick()
    const states = [answer.value, calls.length]
    end()
    word.dispatchEvent(new InputEvent('input'))
    await tick()
    calls[1].resolve('Iced tea')
    await tick()
    states.push(answer.value, calls.length)

    begin()
    form.addEventListener('reset', event => event.preventDefault(), { once: true })
    form.reset()
    await tick()
    states.push(calls.length)
    form.reset()
    await tick()
    states.push(calls.length)

    // A reset finishes in a later task. It cannot end the next composition.
    begin()
    form.reset()
    begin()
    await tick()
    states.push(calls.length)
    end()
    await tick()
    states.push(calls.length)

    // A binding that missed the start can also see only the input flags.
    word.value = 'c'
    word.dispatchEvent(new InputEvent('input', { isComposing: true }))
    word.value = 'café'
    word.dispatchEvent(new InputEvent('input'))
    begin()
    end()
    binding.dispose()
    await tick()
    form.remove()
    return { aborted, states, inputs: calls.map(({ value, cold }) => [value, cold]) }
  })
  assert.deepEqual(composition, {
    aborted: true, states: ['Waiting', 1, 'Iced tea', 2, 2, 3, 3, 4],
    inputs: [['tea', false], ['茶', true], ['tea', false], ['茶', false], ['café', false]],
  })

  const readings = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const field = document.createElement('input')
    const output = document.createElement('output')
    field.id = 'contact'
    output.id = 'value'
    document.body.append(field, output)
    const results = []
    for (const [kind, value, bad] of [
      ['search', '  TeA  ', ''],
      ['email', '  guest@example.test  ', 'guest'],
      ['url', ' https://example.test/ ', 'example'],
      ['tel', '+01 234', 'abc'],
    ]) {
      field.type = kind
      field.required = true
      if (kind === 'tel') field.pattern = '[+0-9 ]+'
      field.value = value
      let calls = 0
      const binding = bindOutput({
        calculate: text => { calls++; return text },
        inputs: [{ kind, id: field.id }], output: output.id, invalid: 'Invalid',
      })
      results.push(output.value)
      field.value = bad
      field.dispatchEvent(new Event('input'))
      results.push(output.value, calls)
      binding.dispose()
    }
    return results
  })
  assert.deepEqual(readings, [
    '  TeA  ', 'Invalid', 1, 'guest@example.test', 'Invalid', 1,
    'https://example.test/', 'Invalid', 1, '+01 234', 'Invalid', 1,
  ])

  await page.goto(origin + '/shop/')
  const pickup = page.locator('#pickup')
  const due = page.getByLabel('Desired pickup')
  const deadline = page.locator('#deadline')
  const clock = page.getByLabel('Order time')
  const orderDate = page.getByLabel('Order date')
  await pickup.filter({ hasText: 'Pickup 2028-03-01 00:20' }).waitFor()
  assert.equal(await deadline.textContent(), 'Order by 2028-02-29 23:45')
  await due.fill('2028-02-29T00:34')
  assert.equal(await deadline.textContent(), 'Order by 2028-02-28 23:59')
  assert.equal(await pickup.textContent(), 'Pickup 2028-03-01 00:20')
  await due.fill('')
  assert.equal(await deadline.textContent(), 'Choose a pickup date and time.')
  await due.fill('2028-03-12T02:30')
  assert.equal(await deadline.textContent(), 'Order by 2028-03-12 01:55')
  await clock.fill('23:24')
  assert.equal(await pickup.textContent(), 'Pickup 2028-02-29 23:59')
  await orderDate.fill('9999-12-31')
  await clock.fill('23:25')
  assert.equal(await pickup.textContent(), 'Date out of range.')
  await clock.evaluate(input => {
    input.required = false
    input.step = '1'
    input.value = '00:01:30'
    input.dispatchEvent(new Event('input'))
  })
  assert.equal(await pickup.textContent(), 'Invalid time.')
  await clock.fill('')
  assert.equal(await pickup.textContent(), 'Choose a date and time.')
  await orderDate.fill('1900-02-28')
  await clock.fill('23:45')
  assert.equal(await pickup.textContent(), 'Pickup 1900-03-01 00:20')
  await page.getByRole('button', { name: 'Start over' }).click()
  await pickup.filter({ hasText: 'Pickup 2028-03-01 00:20' }).waitFor()

  await deadline.filter({ hasText: 'Order by 2028-02-29 23:45' }).waitFor()

  await page.goto(origin)
  await expect('Mia needs one row')
  const day = page.getByLabel('Tour date in 2028')
  const entrance = page.locator('#entrance')
  assert.equal(await entrance.textContent(), 'North gate on 2028-02-28')
  for (const input of ['', '2027-12-31', '2029-01-01']) {
    await day.fill(input)
    assert.equal(await entrance.textContent(), 'Choose a date in 2028.')
  }
  await day.fill('2028-02-29')
  assert.equal(await entrance.textContent(), 'South gate on 2028-02-29')
  const ticket = page.getByLabel('Last ticket number')
  const next = page.locator('#next')
  assert.equal(await next.textContent(), '42')
  // Reject a negative ticket, a next ticket that would overflow and a value outside u64.
  for (const input of ['', '1.5', '1e2', '0x10', ' 7', '-1', '18446744073709551615', '18446744073709551616']) {
    await ticket.fill(input)
    assert.equal(await next.textContent(), 'Check the last ticket number.')
  }
  await ticket.fill('18446744073709551614')
  assert.equal(await next.textContent(), '18446744073709551615')
  await ticket.fill('9007199254740993')
  assert.equal(await next.textContent(), '9007199254740994')
  const meeting = page.locator('#meeting')
  assert.equal(await meeting.textContent(), 'Meet at 8:45')
  await page.getByLabel('11:00 am').check()
  assert.equal(await meeting.textContent(), 'Meet at 10:45')
  // A sold-out departure can remain checked after it becomes unavailable.
  await page.locator('#late').evaluate(button => {
    button.disabled = true
    button.dispatchEvent(new Event('change', { bubbles: true }))
  })
  assert.equal(await meeting.textContent(), 'Choose a departure.')
  await page.locator('#late').evaluate(button => {
    button.disabled = false
    button.dispatchEvent(new Event('change', { bubbles: true }))
  })
  assert.equal(await meeting.textContent(), 'Meet at 10:45')
  const stops = page.getByLabel('Tour stops')
  const route = page.locator('#route')
  assert.equal(await route.textContent(), 'Market')
  await stops.selectOption(['Pier', 'Market'])
  assert.equal(await route.textContent(), 'Market → Pier')
  // A stop can close while it is still selected.
  await stops.evaluate(menu => {
    menu.options[2].disabled = true
    menu.dispatchEvent(new Event('change'))
  })
  assert.equal(await route.textContent(), 'Market')
  await stops.selectOption([])
  assert.equal(await route.textContent(), 'No stops')
  await stops.evaluate(menu => {
    menu.required = true
    menu.dispatchEvent(new Event('change'))
  })
  assert.equal(await route.textContent(), 'Check your stops.')
  await stops.selectOption('Garden')
  assert.equal(await route.textContent(), 'Garden')
  const bag = page.locator('#bag')
  assert.equal(await bag.textContent(), 'Water')
  await page.getByLabel('Water').uncheck()
  assert.equal(await bag.textContent(), 'Nothing packed')
  await page.getByLabel('Apple').check()
  await page.getByLabel('Sandwich').check()
  assert.equal(await bag.textContent(), 'Sandwich, Apple')
  await page.getByLabel('Include a guide').check()
  await expect('Mia needs two rows')
  const guests = page.getByLabel('Guests')
  for (const input of ['', '0', '8', '1.5']) {
    await guests.fill(input)
    await expect('Enter a name and 1 to 7 guests.')
  }
  // Even without the HTML maximum, the u8 argument still has a checked range.
  await guests.evaluate(input => input.removeAttribute('max'))
  await guests.fill('256')
  await expect('Enter a name and 1 to 7 guests.')
  await guests.fill('3')
  const markup = '<img src=x onerror=alert(1)>'
  await page.getByLabel('Organizer').fill(markup)
  await expect(markup + ' needs one row')
  assert.equal(await result.locator('*').count(), 0)
  await page.setViewportSize({ width: 400, height: 800 })
  await expect('1 row')
  await page.setViewportSize({ width: 800, height: 600 })
  await expect(markup + ' needs one row')

  await page.getByRole('button', { name: 'Start over' }).click()
  assert.equal(await guests.inputValue(), '4')
  assert.equal(await page.getByLabel('Organizer').inputValue(), 'Mia')
  assert.equal(await page.getByLabel('Include a guide').isChecked(), false)
  await expect('Mia needs one row')
  assert.equal(await entrance.textContent(), 'North gate on 2028-02-28')
  assert.equal(await meeting.textContent(), 'Meet at 8:45')
  assert.equal(await next.textContent(), '42')
  assert.equal(await bag.textContent(), 'Water')

  const dates = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const input = document.createElement('input')
    input.type = 'date'
    input.id = 'visit'
    input.min = '2028-02-27'
    input.step = '2'
    const output = document.createElement('output')
    output.id = 'visitDay'
    document.body.append(input, output)
    const calls = []
    const binding = bindOutput({
      calculate(value) { calls.push(value); return value },
      inputs: [{ kind: 'date', id: 'visit' }], output: 'visitDay', invalid: 'Invalid',
    })
    const shown = [output.value]
    for (const value of ['2028-02-30', '2028-02-28', '2028-02-29', '']) {
      input.value = value
      binding.refresh()
      shown.push(output.value)
    }
    binding.dispose()
    input.remove()
    output.remove()
    return { calls, shown }
  })
  assert.deepEqual(dates, {
    calls: ['2028-02-29'],
    shown: ['Invalid', 'Invalid', 'Invalid', '2028-02-29', 'Invalid'],
  })

  const local = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const input = document.createElement('input')
    input.type = 'datetime-local'
    input.id = 'slot'
    input.min = '2028-02-29T00:00'
    input.max = '2028-03-01T00:00'
    input.step = '900'
    const output = document.createElement('output')
    output.id = 'chosen'
    document.body.append(input, output)
    const calls = []
    const binding = bindOutput({
      calculate(value) { calls.push(value); return value },
      inputs: [{ kind: 'datetime-local', id: 'slot' }], output: 'chosen', invalid: 'Invalid',
    })
    const shown = [output.value]
    for (const value of ['2028-02-30T00:00', '2028-02-28T23:45', '2028-03-01T00:15',
      '2028-02-29T00:14', '2028-02-29T00:15', '']) {
      input.value = value
      binding.refresh()
      shown.push(output.value)
    }
    input.step = '1'
    input.value = '2028-02-29T23:59:30'
    input.dispatchEvent(new Event('input'))
    shown.push(output.value)
    binding.dispose()
    input.remove()
    output.remove()
    return { calls, shown }
  })
  assert.deepEqual(local, {
    calls: ['2028-02-29T00:15', '2028-02-29T23:59:30'],
    shown: ['Invalid', 'Invalid', 'Invalid', 'Invalid', 'Invalid', '2028-02-29T00:15',
      'Invalid', '2028-02-29T23:59:30'],
  })

  const integers = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const input = document.createElement('input')
    input.id = 'amount'
    const output = document.createElement('output')
    output.id = 'balance'
    document.body.append(input, output)
    const calls = []
    let finish
    const binding = bindOutput({
      inputs: [{ kind: 'bigint', id: 'amount' }], output: 'balance', invalid: 'Invalid',
      calculate(value) {
        calls.push([typeof value, String(value)])
        if (value === 0n) return new Promise(resolve => { finish = resolve })
        return value
      },
    })
    const values = []
    for (const text of ['-9223372036854775808', '000', '+2', '7 ', '000000000000000000001']) {
      input.value = text
      input.dispatchEvent(new Event('input'))
      values.push(output.value)
    }
    finish(3n)
    await Promise.resolve()
    values.push(output.value)
    binding.dispose()
    input.remove()
    output.remove()
    return { values, calls }
  })
  assert.deepEqual(integers, {
    values: ['-9223372036854775808', 'Loading…', 'Invalid', 'Invalid', 'Invalid', 'Invalid'],
    calls: [['bigint', '-9223372036854775808'], ['bigint', '0']],
  })

  const departures = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const box = document.createElement('div')
    box.innerHTML = `<form id="bus">
      <input type="radio" id="morning" name="bus[time]" value="am">
      <input type="radio" id="no-name">
      <input type="checkbox" name="bus[time]" checked>
    </form>
    <form><input type="radio" name="bus[time]" id="train" value="other"></form>
    <output id="departure"></output>`
    document.body.append(box)
    const calls = []
    const output = box.querySelector('output')
    const results = []
    const options = {
      inputs: [{ kind: 'radio', id: 'morning' }],
      output: 'departure', invalid: 'Choose',
      calculate: value => { calls.push(value); return '[' + value + ']' },
    }
    try {
      bindOutput({ ...options, inputs: [{ kind: 'radio', id: 'no-name' }] })
      results.push('accepted')
    } catch (error) {
      results.push(error.name)
    }
    const binding = bindOutput(options)
    results.push(output.value)
    box.querySelector('#morning').click()
    box.querySelector('#train').click()
    results.push(output.value)
    const late = document.createElement('input')
    late.type = 'radio'
    late.name = 'bus[time]'
    late.setAttribute('form', 'bus')
    late.value = ''
    box.append(late)
    late.click()
    results.push(output.value)
    late.setCustomValidity('Closed')
    binding.refresh()
    results.push(output.value)
    late.setCustomValidity('')
    late.value = 'pm'
    binding.refresh()
    results.push(output.value)
    box.querySelector('form').reset()
    await new Promise(resolve => setTimeout(resolve, 0))
    results.push(output.value)
    binding.dispose()
    late.click()
    results.push(output.value)
    box.remove()
    return { results, calls }
  })
  assert.deepEqual(departures, {
    results: ['TypeError', 'Choose', '[am]', '[]', 'Choose', '[pm]', 'Choose', 'Choose'],
    calls: ['am', '', 'pm'],
  })

  assert.equal(await route.textContent(), 'Market')
  const choices = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const form = document.createElement('form')
    form.innerHTML = `<fieldset>
      <input type="radio" id="first-time" name="time" value="am" checked>
      <select id="place">
        <option value="" selected>Meet here</option>
        <optgroup label="Waterfront"><option>Pier</option></optgroup>
      </select>
    </fieldset>
    <input type="radio" name="time" value="pm">
    <output id="visit"></output>`
    document.body.append(form)
    const menu = form.querySelector('select')
    const group = form.querySelector('optgroup')
    const fieldset = form.querySelector('fieldset')
    const first = form.querySelector('#first-time')
    const late = form.querySelector('[value="pm"]')
    const output = form.querySelector('output')
    const calls = []
    const binding = bindOutput({
      inputs: [{ kind: 'radio', id: 'first-time' }, { kind: 'select', id: 'place' }],
      output: 'visit', invalid: 'Choose',
      calculate(time, place) { calls.push([time, place]); return time + '/' + place },
    })
    const results = [output.value]
    function refresh() {
      binding.refresh()
      results.push(output.value)
    }
    late.setCustomValidity('Check the schedule')
    refresh()
    late.setCustomValidity('')
    menu.selectedIndex = -1
    refresh()
    menu.selectedIndex = 1
    menu.options[1].disabled = true
    refresh()
    menu.options[1].disabled = false
    group.disabled = true
    refresh()
    group.disabled = false
    fieldset.disabled = true
    refresh()
    late.checked = true
    refresh()
    first.setCustomValidity('Closed')
    first.disabled = true
    fieldset.disabled = false
    refresh()
    menu.disabled = true
    refresh()
    binding.dispose()
    form.remove()
    return { calls, results }
  })
  assert.deepEqual(choices, {
    calls: [['am', ''], ['pm', 'Pier']],
    results: ['am/', ...Array(6).fill('Choose'), 'pm/Pier', 'Choose'],
  })

  const bags = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const box = document.createElement('div')
    box.innerHTML = `<form id="van">
      <input type="checkbox" id="tea" name="bag[]" value="🍵" checked>
      <input type="checkbox" id="empty" name="bag[]" value="">
      <input type="radio" id="other-kind" name="bag[]" value="other">
      <fieldset disabled><input type="checkbox" name="bag[]" value="skip" checked></fieldset>
    </form>
    <form><input type="checkbox" id="other-bag" name="bag[]" value="other"></form>
    <output id="packed"></output>`
    document.body.append(box)
    const tea = box.querySelector('#tea')
    const empty = box.querySelector('#empty')
    const output = box.querySelector('output')
    const calls = []
    const results = []
    const binding = bindOutput({
      inputs: [{ kind: 'checkboxes', id: 'tea' }], output: 'packed', invalid: 'Invalid',
      calculate(values) { calls.push(values); return values.length },
    })
    box.querySelector('#other-bag').click()
    box.querySelector('#other-kind').click()
    empty.click()
    const extra = document.createElement('input')
    extra.type = 'checkbox'
    extra.name = 'bag[]'
    extra.value = '🍵'
    extra.setAttribute('form', 'van')
    box.append(extra)
    extra.click()
    results.push(output.value)
    extra.required = true
    extra.click()
    results.push(output.value)
    extra.disabled = true
    tea.setCustomValidity('Unavailable')
    binding.refresh()
    results.push(output.value)
    tea.disabled = true
    binding.refresh()
    results.push(output.value)
    empty.click()
    results.push(output.value)
    binding.dispose()
    empty.click()
    box.remove()
    return { calls, results }
  })
  assert.deepEqual(bags, {
    calls: [['🍵'], ['🍵', ''], ['🍵', '', '🍵'], [''], []],
    results: ['3', 'Invalid', 'Invalid', '1', '0'],
  })

  const chosen = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const snapshots = []
    const menu = document.createElement('select')
    menu.id = 'drinks'
    menu.multiple = true
    menu.add(new Option('Tea', '🍵', true, true))
    menu.add(new Option('More tea', '🍵', true, true))
    const output = document.createElement('output')
    output.id = 'list'
    document.body.append(menu, output)
    const binding = bindOutput({
      inputs: [{ kind: 'selected', id: 'drinks' }], output: 'list', invalid: 'Invalid',
      calculate(values) { snapshots.push(values); return values.length },
    })
    menu.options[0].selected = false
    binding.refresh()
    binding.dispose()
    menu.selectedIndex = -1
    menu.dispatchEvent(new Event('change'))
    return [snapshots, output.value]
  })
  assert.deepEqual(chosen, [[['🍵', '🍵'], ['🍵']], '1'])

  const availability = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const form = document.createElement('form')
    form.innerHTML = `<fieldset>
      <select id="visits" name="visit" multiple>
        <option selected disabled>Station</option>
        <optgroup disabled label="Waterfront">
          <option selected>Pier</option>
          <option selected value="">Walk</option>
        </optgroup>
      </select>
    </fieldset><output id="visiting"></output>`
    document.body.append(form)
    const menu = form.querySelector('select')
    const group = form.querySelector('optgroup')
    const output = form.querySelector('output')
    const calls = []
    const binding = bindOutput({
      inputs: [{ kind: 'selected', id: 'visits' }], output: 'visiting', invalid: 'Invalid',
      calculate(values) { calls.push(values); return values.length },
    })
    const results = [output.value]
    function refresh() {
      binding.refresh()
      results.push(output.value)
    }
    menu.required = true
    refresh()
    group.disabled = false
    refresh()
    menu.disabled = true
    refresh()
    menu.disabled = false
    form.querySelector('fieldset').disabled = true
    menu.required = false
    refresh()
    form.querySelector('fieldset').disabled = false
    menu.options[0].disabled = false
    refresh()
    binding.dispose()
    form.remove()
    return { calls, results }
  })
  assert.deepEqual(availability, {
    calls: [[], ['Pier', ''], [], ['Station', 'Pier', '']],
    results: ['0', 'Invalid', '2', 'Invalid', '0', '3'],
  })

  // The input belongs to a different form than the output. A reset on
  // either form should refresh once, even with multiple controls.
  const resets = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const box = document.createElement('div')
    box.innerHTML = `<form id="options"></form>
      <input id="first" form="options" value="One">
      <input id="last" form="options" value="Two">
      <form><output id="total">Starting</output></form>`
    document.body.append(box)
    const first = box.querySelector('#first')
    const total = box.querySelector('#total')
    const calls = []
    let finish
    const binding = bindOutput({
      output: 'total', invalid: 'Invalid',
      inputs: [{ kind: 'text', id: 'first' }, { kind: 'text', id: 'last' }],
      calculate(a, b) {
        calls.push(a)
        if (a === 'Wait') return new Promise(resolve => { finish = resolve })
        return a + b
      },
    })
    const tick = () => new Promise(resolve => setTimeout(resolve, 0))
    const results = []
    first.value = 'Wait'
    binding.refresh()
    first.form.addEventListener('reset', e => e.preventDefault(), { once: true })
    first.form.reset()
    await tick()
    results.push(total.value)
    first.form.reset()
    await tick()
    finish('Too late')
    await tick()
    results.push(total.value)
    total.form.reset()
    await tick()
    results.push(total.value)
    first.form.reset()
    binding.dispose()
    await tick()
    first.form.reset()
    await tick()
    return { calls, results }
  })
  assert.deepEqual(resets, {
    calls: ['One', 'Wait', 'One', 'One'],
    results: ['Loading…', 'OneTwo', 'OneTwo'],
  })

  // A promise can settle after the controls reset but before the next
  // timer. Never publish the old success or failure in that interval.
  const resetReplies = await page.evaluate(async () => {
    const { bindOutput, bindAsyncOutput } = await import('./index.mjs')
    const form = document.createElement('form')
    form.innerHTML = '<input id="drink" value="tea"><output id="price">Start</output>'
    document.body.append(form)
    const field = form.querySelector('input')
    const output = form.querySelector('output')
    const results = []
    for (const bind of [bindOutput, bindAsyncOutput]) {
      for (const mode of ['reset', 'cancel', 'refresh']) {
        for (const fail of [false, true]) {
          const calls = []
          const replies = []
          field.value = 'coffee'
          const binding = bind({
            inputs: [{ kind: 'text', id: 'drink' }],
            output: 'price', invalid: 'Unavailable', pending: 'Waiting',
            calculate(...args) {
              const drink = args.at(-1)
              calls.push(drink)
              if (drink === 'tea') return 'Tea'
              return new Promise((resolve, reject) => {
                replies.push(() => fail ? reject(new Error('Sold out')) : resolve('Coffee'))
              })
            },
          })
          form.addEventListener('reset', event => {
            if (mode === 'cancel') event.preventDefault()
            if (mode === 'refresh') binding.refresh()
          }, { once: true })
          form.reset()
          for (const reply of replies) reply()
          await Promise.resolve()
          const early = output.value
          await new Promise(resolve => setTimeout(resolve, 0))
          results.push({ mode, fail, early, final: output.value, calls })
          binding.dispose()
        }
      }
    }
    form.remove()
    return results
  })
  for (const { mode, fail, early, final, calls } of resetReplies) {
    if (mode === 'cancel') {
      assert.equal(final, fail ? 'Unavailable' : 'Coffee')
      assert.deepEqual(calls, ['coffee'])
    } else {
      assert.equal(early, 'Start')
      assert.equal(final, 'Tea')
      assert.deepEqual(calls, mode === 'refresh' ? ['coffee', 'coffee', 'tea'] : ['coffee', 'tea'])
    }
  }

  const cancellation = await page.evaluate(async () => {
    const { bindAsyncOutput } = await import('./index.mjs')
    const form = document.createElement('form')
    form.innerHTML = '<input id="place" required value="York"><output id="trip"></output>'
    document.body.append(form)
    const field = form.querySelector('input')
    const result = form.querySelector('output')
    const calls = []
    const aborted = []
    const binding = bindAsyncOutput({
      inputs: [{ kind: 'text', id: 'place' }],
      output: 'trip', invalid: 'Choose a city', pending: 'Waiting',
      calculate(signal, city) {
        signal.addEventListener('abort', () => aborted.push(city))
        return new Promise((resolve, reject) => calls.push({ signal, city, resolve, reject }))
      },
    })
    const tick = () => new Promise(resolve => setTimeout(resolve, 0))
    function edit(value) {
      field.value = value
      field.dispatchEvent(new Event('input'))
    }
    const states = [result.value]
    edit('Rome')
    calls[1].resolve('Rome')
    calls[0].reject(new Error('Late failure'))
    await tick()
    states.push(result.value)
    binding.refresh()
    edit('')
    calls[2].resolve('Late success')
    await tick()
    states.push(result.value)
    edit('Lima')
    form.addEventListener('reset', event => event.preventDefault(), { once: true })
    form.reset()
    await tick()
    states.push(calls[3].signal.aborted)
    form.reset()
    await tick()
    states.push(calls[3].signal.aborted, result.value)

    // An abort listener can refresh synchronously. Only the newest read runs.
    calls[4].signal.addEventListener('abort', () => edit('Oslo'))
    edit('Skip')
    calls[5].signal.addEventListener('abort', () => binding.dispose())
    edit('Closed')
    binding.dispose()
    binding.refresh()
    result.value = 'Done'
    calls[5].resolve('Too late')
    await tick()
    states.push(result.value)
    form.remove()
    return { states, aborted, cities: calls.map(call => call.city),
      signals: new Set(calls.map(call => call.signal)).size }
  })
  assert.deepEqual(cancellation, {
    states: ['Waiting', 'Rome', 'Choose a city', false, true, 'Waiting', 'Done'],
    cities: ['York', 'Rome', 'Rome', 'Lima', 'York', 'Oslo'],
    aborted: ['York', 'Rome', 'Rome', 'Lima', 'York', 'Oslo'],
    signals: 6,
  })

  const checks = await page.evaluate(async () => {
    const { bindOutput } = await import('./index.mjs')
    const select = document.createElement('select')
    select.id = 'city'
    select.add(new Option('York'))
    select.add(new Option('Rome'))
    const output = document.createElement('output')
    output.id = 'answer'
    document.body.append(select, output)
    const options = { output: 'answer', invalid: '<invalid>', inputs: [{ kind: 'select', id: 'city' }] }
    const results = []
    const requests = []
    const binding = bindOutput({
      ...options,
      calculate: city => new Promise((resolve, reject) => requests.push({ city, resolve, reject })),
    })
    results.push(output.value)
    select.value = 'Rome'
    select.dispatchEvent(new Event('change'))
    requests[1].resolve(requests[1].city)
    await Promise.resolve()
    requests[0].reject(new Error('late failure'))
    await Promise.resolve()
    results.push(output.value)
    binding.refresh()
    requests[2].reject(new Error('private details'))
    await Promise.resolve()
    results.push(output.value, output.childElementCount)
    binding.refresh()
    binding.dispose()
    binding.dispose()
    output.value = 'Closed'
    requests[3].resolve('late result')
    select.dispatchEvent(new Event('change'))
    binding.refresh()
    await Promise.resolve()
    results.push(output.value, requests.length)
    for (const bad of [
      { output: 'name' },
      { output: 'missing' },
      { inputs: [{ kind: 'selected', id: 'city' }] },
      { inputs: [{ kind: 'select', id: 'stops' }] },
      { inputs: [{ kind: 'checked', id: 'guests' }] },
      { inputs: [{ kind: 'bigint', id: 'guests' }] },
      { inputs: [{ kind: 'search', id: 'name' }] },
      { inputs: [{ kind: 'email', id: 'name' }] },
      { inputs: [{ kind: 'url', id: 'name' }] },
      { inputs: [{ kind: 'tel', id: 'name' }] },
      { inputs: [{ kind: 'date', id: 'name' }] },
      { inputs: [{ kind: 'time', id: 'day' }] },
      { inputs: [{ kind: 'datetime-local', id: 'day' }] },
      { inputs: [{ kind: 'datetime-local', id: 'name' }] },
      { inputs: [{ kind: 'radio', id: 'guide' }] },
      { inputs: [{ kind: 'checkboxes', id: 'guide' }] },
      { inputs: [{ kind: 'checkboxes', id: 'early' }] },
      { inputs: [{ kind: 'number', id: 'missing' }] },
    ]) {
      try {
        bindOutput({ ...options, calculate: () => 'wrong', ...bad })
        results.push('accepted')
      } catch (error) {
        results.push(error.name)
      }
    }
    return results
  })
  assert.deepEqual(checks, [
    'Loading…', 'Rome', '<invalid>', 0, 'Closed', 4,
    ...Array(18).fill('TypeError'),
  ])
  await page.route('**/*.wasm', route => route.abort())
  await page.reload()
  await expect('Could not load seating.')
  assert.equal(await route.textContent(), 'Could not load stops.')
  assert.equal(await bag.textContent(), 'Could not load picnic items.')
  await page.getByRole('button', { name: 'Start over' }).click()
  assert.equal(await meeting.textContent(), 'Could not load the meeting time.')
  assert.equal(await entrance.textContent(), 'Could not load the gate.')
  assert.equal(await next.textContent(), 'Could not load ticket numbers.')
  await page.goto(origin + '/shop/')
  await pickup.filter({ hasText: 'Could not load pickup times.' }).waitFor()
  await page.getByRole('button', { name: 'Start over' }).click()
  assert.equal(await pickup.textContent(), 'Could not load pickup times.')
  assert.equal(await deadline.textContent(), 'Could not load order times.')
  await page.goto(origin + '/drinks/')
  await drink.filter({ hasText: 'Could not load the menu.' }).waitFor()
  await page.goto(origin + '/guests/')
  await count.filter({ hasText: 'Could not load the guest counter.' }).waitFor({ timeout: 5000 })
  assert.deepEqual(errors, [])
})

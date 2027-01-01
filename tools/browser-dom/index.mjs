async function readText(file) {
  const bytes = await file.arrayBuffer()
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
}

function source({ kind, id, query, maxBytes, maxFiles }) {
  if (kind === 'media') {
    if (typeof query !== 'string' || !query.trim()) throw new TypeError('Expected a media query')
    const media = window.matchMedia(query)
    return { target: media, event: 'change', read: () => media.matches }
  }
  if (typeof id !== 'string' || !id) throw new TypeError('Expected a control id')
  const target = document.getElementById(id)
  const input = target instanceof HTMLInputElement
  if (kind === 'number' && input && ['number', 'range'].includes(target.type)) {
    return { target, event: 'input', read: () => target.valueAsNumber }
  }
  const multiple = kind === 'fileTexts'
  if ((kind === 'fileText' || multiple) && input && target.type === 'file' && target.multiple === multiple) {
    const limit = multiple ? maxFiles : 1
    if (!Number.isInteger(limit) || limit < 1 || limit > 16) {
      throw new TypeError('Expected a limit of 1 to 16 files')
    }
    if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > 1048576) {
      throw new TypeError('Expected a file limit of 1 to 1048576 bytes')
    }
    return {
      target, event: 'change',
      read() {
        if (target.matches(':disabled') || target.multiple !== multiple) return undefined
        const files = target.files
        if (!files?.length || files.length > limit) return undefined
        // Snapshot the bounded selection before any asynchronous reads.
        const selected = Array.from(files)
        const bytes = selected.reduce((sum, file) => sum + file.size, 0)
        return bytes <= maxBytes ? selected : undefined
      },
      decode(files) {
        // Decode separately so a partial character cannot span files.
        return multiple ? Promise.all(files.map(readText)) : readText(files[0])
      },
      current(files) {
        const now = this.read()
        return now?.length === files.length && files.every((file, i) => file === now[i])
      },
    }
  }
  if (kind === 'bigint' && input && target.type === 'text') {
    return {
      target, event: 'input',
      read() {
        // Read the digits directly. A Number can round before BigInt sees it.
        const digits = target.value
        return /^-?[0-9]{1,20}$/.test(digits) ? BigInt(digits) : undefined
      },
    }
  }
  if ((input && target.type === kind && ['text', 'search', 'email', 'url', 'tel'].includes(kind)) ||
      (kind === 'text' && target instanceof HTMLTextAreaElement)) {
    return { target, event: 'input', read: () => target.value }
  }
  if ((kind === 'date' || kind === 'time' || kind === 'datetime-local') && input && target.type === kind) {
    // Pass the browser's normalized text. Date conversions can change the day or hour.
    return { target, event: 'input', read: () => target.value || undefined }
  }
  if (kind === 'checked' && input && target.type === 'checkbox') {
    return { target, event: 'change', read: () => target.checked }
  }
  if (kind === 'radio' || kind === 'checkboxes') {
    const type = kind === 'radio' ? 'radio' : 'checkbox'
    if (!input || target.type !== type || !target.name) {
      throw new TypeError(`Expected a named ${type} with id "${id}"`)
    }
    const { name, form } = target
    // A choice can live outside its form. Another form can use the same name.
    const member = node => node instanceof HTMLInputElement && node.type === type &&
      node.name === name && node.form === form
    return {
      target, event: 'change', member, validatesGroup: true,
      read() {
        const values = []
        for (const node of document.getElementsByName(name)) {
          // A fieldset can disable a choice without setting node.disabled.
          if (!member(node) || node.matches(':disabled')) continue
          if (!node.validity.valid) return undefined
          if (node.checked) values.push(node.value)
        }
        // A checked radio can have an empty string as its actual value.
        return kind === 'radio' ? values[0] : values
      },
    }
  }
  if (target instanceof HTMLSelectElement && kind === (target.multiple ? 'selected' : 'select')) {
    return {
      target, event: 'change',
      read() {
        // selectedOptions includes closed choices. Check inherited disabled
        // states too, from a fieldset on the menu or an optgroup on an option.
        const values = []
        if (!target.matches(':disabled')) {
          for (const option of target.selectedOptions) {
            if (!option.matches(':disabled')) values.push(option.value)
          }
        }
        // A single menu needs a choice, even if its value is an empty string.
        if (kind === 'select') return values[0]
        return target.required && !values.length ? undefined : values
      },
    }
  }
  throw new TypeError(`Expected a ${kind} control with id "${id}"`)
}

export function bindOutput(options) {
  return bind(options, false)
}

export function bindAsyncOutput(options) {
  return bind(options, true)
}

function bind({ calculate, inputs, output, invalid, pending = 'Loading…' }, cancellable) {
  if (typeof output !== 'string' || !output) throw new TypeError('Expected an output id')
  const result = document.getElementById(output)
  if (!(result instanceof HTMLOutputElement)) throw new TypeError(`Expected an output with id "${output}"`)
  if (typeof calculate !== 'function' || typeof invalid !== 'string' || typeof pending !== 'string') {
    throw new TypeError('Expected a calculation and plain text messages')
  }
  // Check all bindings before adding the first listener.
  const fields = inputs.map(source)
  const controller = new AbortController()
  const { signal } = controller
  const composing = new Map()
  let commitTimer
  let latest
  let pendingReset

  function begin(event) {
    // Block every way to read this binding before notifying abort listeners.
    composing.set(event.currentTarget, { implicit: event.type === 'input' })
    clearTimeout(commitTimer)
    const previous = latest
    latest = undefined
    if (cancellable) previous?.abort()
  }

  function input(event) {
    // A binding can start listening partway through a composition.
    if (event.isComposing) {
      if (!composing.has(event.currentTarget)) begin(event)
      return
    }
    // If we only saw the input flag, an ordinary input also ends that pause.
    if (composing.get(event.currentTarget)?.implicit) composing.delete(event.currentTarget)
    refresh()
  }

  function end(event) {
    if (!composing.delete(event.currentTarget) || composing.size) return
    // Some browsers commit with a final input after compositionend.
    // Use that read if it arrives this turn, otherwise read on the next turn.
    commitTimer = setTimeout(refresh, 0)
  }

  function refresh() {
    clearTimeout(commitTimer)
    if (signal.aborted || composing.size) return
    // Only the most recent read may publish a result, including a failure.
    const previous = latest
    const request = cancellable ? new AbortController() : {}
    latest = request
    if (cancellable) {
      // Abort listeners can refresh or dispose this binding synchronously.
      previous?.abort()
      if (signal.aborted || request !== latest) return
    }
    function run(args) {
      return cancellable ? calculate(request.signal, ...args) : calculate(...args)
    }
    function ifCurrent(action) {
      if (signal.aborted || request !== latest) return
      // A reply can arrive before we know whether the reset was cancelled.
      // Check again after the reset, including any newer reset in the meantime.
      if (pendingReset) return pendingReset.then(() => ifCurrent(action))
      return action()
    }
    function show(value) {
      ifCurrent(() => {
        const scalar = typeof value === 'string' || typeof value === 'boolean' ||
          typeof value === 'bigint' || Number.isFinite(value)
        result.value = scalar ? String(value) : invalid
      })
    }

    try {
      const args = []
      for (const field of fields) {
        const value = field.read()
        if (!field.validatesGroup && field.target.validity?.valid === false) return show(invalid)
        if (value === undefined || Number.isNaN(value)) return show(invalid)
        args.push(value)
      }
      // Validate every control before reading any file contents. A reset can
      // clear the selection before its scheduled refresh runs.
      if (fields.some(field => field.decode)) {
        show(pending)
        Promise.all(fields.map((field, i) => field.decode ? field.decode(args[i]) : args[i]))
          .then(values => ifCurrent(() => {
            if (fields.some((field, i) => field.decode && !field.current(args[i]))) return invalid
            return run(values)
          })).then(show, () => show(invalid))
        return
      }
      const value = run(args)
      if (typeof value?.then === 'function') {
        show(pending)
        Promise.resolve(value).then(show, () => show(invalid))
      } else {
        show(value)
      }
    } catch {
      show(invalid)
    }
  }

  const forms = new Set([result.form])
  for (const { target, event, member } of fields) {
    if (member) {
      // Any group member can change, including one added after binding.
      document.addEventListener(event, e => {
        if (member(e.target)) refresh()
      }, { signal, capture: true })
    } else if (event === 'input') {
      target.addEventListener('compositionstart', begin, { signal })
      target.addEventListener('input', input, { signal })
      target.addEventListener('compositionend', end, { signal })
    } else {
      target.addEventListener(event, refresh, { signal })
    }
    if (target.form) forms.add(target.form)
  }
  // A reset fires before the browser restores controls and output values.
  // Wait for the default action and any later listener that cancels it.
  for (const form of forms) {
    form?.addEventListener('reset', event => {
      // Only end compositions that this reset interrupted. Another form
      // can still be composing, or a new edit may start before this runs.
      const interrupted = Array.from(composing).filter(([target]) => target.form === form)
      const done = new Promise(resolve => setTimeout(resolve, 0))
      // A later reset listener can refresh while the old values are still
      // in the form. Hold that reply until the default action finishes too.
      pendingReset = done
      done.then(() => {
        if (pendingReset === done) pendingReset = undefined
        if (signal.aborted || event.defaultPrevented) return
        for (const [target, start] of interrupted) {
          if (composing.get(target) === start) composing.delete(target)
        }
        refresh()
      })
    }, { signal })
  }
  refresh()
  function dispose() {
    controller.abort()
    clearTimeout(commitTimer)
    composing.clear()
    if (cancellable) latest?.abort()
  }
  return { refresh, dispose }
}

function source({ kind, id, query }) {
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
  if (kind === 'text' && ((input && target.type === 'text') || target instanceof HTMLTextAreaElement)) {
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
    if (kind === 'checkboxes') {
      return {
        target, event: 'change', member, validatesGroup: true,
        read() {
          const values = []
          for (const node of document.getElementsByName(name)) {
            // A disabled fieldset can disable a checkbox without setting node.disabled.
            if (!member(node) || node.matches(':disabled')) continue
            if (!node.validity.valid) return undefined
            if (node.checked) values.push(node.value)
          }
          return values
        },
      }
    }
    return {
      target, event: 'change', member,
      read() {
        for (const node of document.getElementsByName(name)) {
          if (member(node) && node.checked && node.validity.valid) return node.value
        }
        // A checked radio may have an empty string as its actual value.
        return undefined
      },
    }
  }
  if (kind === 'select' && target instanceof HTMLSelectElement && !target.multiple) {
    return { target, event: 'change', read: () => target.value }
  }
  if (kind === 'selected' && target instanceof HTMLSelectElement && target.multiple) {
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
        return target.required && !values.length ? undefined : values
      },
    }
  }
  throw new TypeError(`Expected a ${kind} control with id "${id}"`)
}

export function bindOutput({ calculate, inputs, output, invalid, pending = 'Loading…' }) {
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
  let latest

  function refresh() {
    if (signal.aborted) return
    // Only the most recent read may publish a result, including a failure.
    const request = {}
    latest = request
    function show(value) {
      if (signal.aborted || request !== latest) return
      const scalar = typeof value === 'string' || typeof value === 'boolean' ||
        typeof value === 'bigint' || Number.isFinite(value)
      result.value = scalar ? String(value) : invalid
    }

    try {
      const args = []
      for (const field of fields) {
        const value = field.read()
        if (!field.validatesGroup && field.target.validity?.valid === false) return show(invalid)
        if (value === undefined || Number.isNaN(value)) return show(invalid)
        args.push(value)
      }
      const value = calculate(...args)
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
    } else {
      target.addEventListener(event, refresh, { signal })
    }
    if (target.form) forms.add(target.form)
  }
  // A reset fires before the browser restores controls and output values.
  // Wait for the default action and any later listener that cancels it.
  for (const form of forms) {
    form?.addEventListener('reset', event => {
      setTimeout(() => {
        if (!event.defaultPrevented) refresh()
      }, 0)
    }, { signal })
  }
  refresh()
  return { refresh, dispose: () => controller.abort() }
}

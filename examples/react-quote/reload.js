// Read the revision from this page, even if a newer build is already available.
const revision = new URL(document.querySelector('script[src^="/app.js?"]').src).search.slice(1)
const fields = ['guests', 'extra']
const root = document.getElementById('app')
const input = name => root.querySelector('input[type="number"][name="' + name + '"]')

// Carry only edited numbers to the next build in this tab. Leave names,
// searches and server replies behind. Never overwrite another history user.
function remember(next) {
  if (history.state !== null) return
  const values = {}
  for (const name of fields) {
    const field = input(name)
    if (field && field.value !== field.defaultValue && field.validity.valid &&
        Number.isSafeInteger(field.valueAsNumber)) {
      values[name] = field.valueAsNumber
    }
  }
  if (Object.keys(values).length) history.replaceState({ lunchPreview: { next, values } }, '')
}

function restore() {
  const saved = history.state?.lunchPreview
  if (!saved) return
  history.replaceState(null, '')
  if (saved.next !== revision) return

  // React can mount the form after the deferred scripts have run.
  const observer = new MutationObserver(apply)
  function apply() {
    if (!root.firstElementChild) return
    observer.disconnect()
    for (const name of fields) {
      const field = input(name)
      const value = saved.values?.[name]
      if (!field || !Number.isSafeInteger(value)) continue
      // Use the value setter so React tracks the restored edit too.
      field.value = String(value)
      if (!field.validity.valid) field.value = field.defaultValue
    }
  }
  observer.observe(root, { childList: true })
  apply()
}

async function check() {
  try {
    const response = await fetch('/revision', { cache: 'no-store' })
    const next = response.ok && await response.text()
    if (next && next !== revision) {
      try { remember(next) } catch { /* Reload even if history is unavailable. */ }
      location.reload()
      return
    }
  } catch {
    // Retry after a temporary loss of the local connection.
  }
  setTimeout(check, 750)
}

try { restore() } catch { /* Use the new form defaults. */ }
check()

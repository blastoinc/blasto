// Read the revision from this page, even if a newer build is already available.
const revision = new URL(document.querySelector('script[src^="/app.js?"]').src).search.slice(1)

async function check() {
  try {
    const response = await fetch('/revision', { cache: 'no-store' })
    if (response.ok && await response.text() !== revision) {
      location.reload()
      return
    }
  } catch {
    // Retry after a temporary loss of the local connection.
  }
  setTimeout(check, 750)
}

check()

import { bindOutput } from './index.mjs'
import { Blasto } from './kit/blasto.mjs'

// Pressing Enter should keep the current result on screen.
document.querySelector('form')?.addEventListener('submit', event => event.preventDefault())

try {
  const menu = await Blasto.load()
  bindOutput({
    calculate: menu.search,
    inputs: [{ kind: 'search', id: 'term' }],
    output: 'drink',
    invalid: 'Enter up to 60 UTF-8 bytes.',
  })
} catch {
  const drink = document.querySelector<HTMLOutputElement>('#drink')
  if (drink) drink.value = 'Could not load the menu.'
}

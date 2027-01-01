import { seating } from './seating'

export const runtime = 'nodejs'

export default async function Page({ searchParams }) {
  const { guests = '4' } = await searchParams
  const valid = typeof guests === 'string' && /^[1-8]$/.test(guests)
  const rows = valid
    ? (await seating(Number(guests))) ?? 'Seating unavailable. Try again.'
    : 'Enter one number from 1 to 8.'

  return (
    <main>
      <h1>Plan the seating</h1>
      <p>Check how many rows a group of 1 to 8 guests needs.</p>
      <form action="/">
        <label htmlFor="guests">Guests</label>
        <input id="guests" name="guests" type="number" min="1" max="8"
               defaultValue={valid ? guests : ''} required />
        <button>Check rows</button>
      </form>
      <output htmlFor="guests">{rows}</output>
    </main>
  )
}

import { seating } from './seating'

export const runtime = 'nodejs'

export default async function Page({ searchParams }) {
  const { guests, rows, error } = await seating((await searchParams).guests)

  return (
    <main>
      <h1>Plan the seating</h1>
      <p>Check how many rows a group of 1 to 8 guests needs.</p>
      <form action="/">
        <label htmlFor="guests">Guests</label>
        <input id="guests" name="guests" type="number" min="1" max="8"
               defaultValue={guests ?? ''} required />
        <button>Check rows</button>
      </form>
      <output htmlFor="guests">{error ?? rows}</output>
    </main>
  )
}

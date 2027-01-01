import { seating } from '../../seating'

export const runtime = 'nodejs'

export async function GET(request) {
  const values = request.nextUrl.searchParams.getAll('guests')
  const { status, guests, rows, error } = await seating(values.length > 1 ? values : values[0])
  return Response.json(error ? { error } : { guests, rows }, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}

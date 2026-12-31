import { table } from '../../tools/sql-builder/index.mts'

export const bookings = table('bookings', {
  slot: 'integer', guest: 'text', people: 'integer', blocks: 'integer', createdAt: 'text',
})
export const receipts = table('receipts', { confirmation: 'integer', requestId: 'text', slot: 'integer' })

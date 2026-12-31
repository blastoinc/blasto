// A deliberately small SQLite vocabulary. Only schema names enter the SQL.
// Every value, including a page limit, is a separate positional parameter.
type Values = { integer: number, text: string }
type Schema = Record<string, keyof Values>
type Column<S> = keyof S & string
type Row<S extends Schema> = {
  readonly [K in keyof S]: Values[S[K]]
}
type Cursor<S extends Schema> = {
  [K in Column<S>]: { readonly orderBy: K, readonly after: Row<S>[K], readonly offset?: never }
}[Column<S>]
type Page<S extends Schema> = { readonly direction?: 'asc' | 'desc' } & (
  | { readonly orderBy: Column<S>, readonly offset?: number, readonly after?: never }
  | Cursor<S>
)

function quote(name: string) {
  if (typeof name !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_]{0,62}$/.test(name)) {
    throw new TypeError('Expected a simple SQL identifier')
  }
  return '"' + name + '"'
}

export function table<const S extends Schema>(name: string, schema: S) {
  const target = quote(name)
  const fields = { ...schema }
  const names = Object.keys(fields)
  if (!names.length || names.length > 32 || new Set(names.map(n => n.toLowerCase())).size !== names.length) {
    throw new TypeError('Expected 1 to 32 distinct columns')
  }
  for (const field of names) {
    if (!['integer', 'text'].includes(fields[field])) throw new TypeError('Unknown column type')
  }
  const columns = names.map(quote).join(', ')

  function column(field: string) {
    if (typeof field !== 'string' || !Object.hasOwn(fields, field)) throw new TypeError('Unknown column')
    return quote(field)
  }

  function valueFor(key: string, value: unknown) {
    if (fields[key] === 'integer' && typeof value === 'number' && Number.isSafeInteger(value)) return value
    if (fields[key] === 'text' && typeof value === 'string' && value.length <= 4096 &&
        !value.includes('\0') && value.isWellFormed()) return value
    throw new TypeError('Invalid value for ' + key)
  }

  function bind(record: unknown, full: boolean) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) throw new TypeError('Expected a row')
    const keys = Object.keys(record)
    if (full && keys.length !== names.length) throw new TypeError('Expected every column')
    for (const key of keys) column(key)
    const values = (full ? names : keys).map(key => valueFor(key, (record as Record<string, unknown>)[key]))
    return { keys, values }
  }

  return {
    insert(row: Row<S>, ignoreConflict?: Column<S>) {
      const { values } = bind(row, true)
      const conflict = ignoreConflict === undefined ? '' : ' ON CONFLICT (' + column(ignoreConflict) + ') DO NOTHING'
      const sql = 'INSERT INTO ' + target + ' (' + columns + ') VALUES (' + names.map(() => '?').join(', ') + ')'
      return { sql: sql + conflict, params: values }
    },
    select(filter: Partial<Row<S>>, limit: number, page?: Page<S>) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('Limit must be 1 through 100')
      const { keys, values } = bind(filter, false)
      const conditions = keys.map(k => column(k) + ' = ?')
      let order = ''
      let offset: number | undefined
      if (page !== undefined) {
        const { orderBy, direction = 'asc' } = page
        if (direction !== 'asc' && direction !== 'desc') throw new TypeError('Expected asc or desc direction')
        const key = column(orderBy)
        order = ' ORDER BY ' + key + (direction === 'desc' ? ' DESC' : ' ASC')
        if ('after' in page) {
          if ('offset' in page) throw new TypeError('Choose either after or offset')
          conditions.push(key + (direction === 'desc' ? ' < ?' : ' > ?'))
          values.push(valueFor(orderBy, page.after))
        } else {
          const { offset: skip = 0 } = page
          offset = skip
          if (!Number.isSafeInteger(offset) || offset < 0) throw new RangeError('Expected a nonnegative integer offset')
        }
      }
      const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : ''
      const sql = 'SELECT ' + columns + ' FROM ' + target + where + order + ' LIMIT ?'
      if (offset === undefined) return { sql, params: [...values, limit] }
      return { sql: sql + ' OFFSET ?', params: [...values, limit, offset] }
    },
    decode(row: unknown): Row<S> {
      const { values } = bind(row, true)
      return Object.fromEntries(names.map((key, i) => [key, values[i]])) as Row<S>
    },
  }
}

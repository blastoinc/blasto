// A deliberately small SQLite vocabulary. Only schema names enter the SQL.
// Every value, including a page limit, is a separate positional parameter.
import type { DatabaseSync } from 'node:sqlite'

type Values = { integer: number, text: string }
type Schema = Record<string, keyof Values>
type Column<S> = keyof S & string
type TextColumn<S extends Schema> = {
  [K in Column<S>]: S[K] extends 'text' ? K : never
}[Column<S>]
type Row<S extends Schema> = {
  readonly [K in keyof S]: Values[S[K]]
}
type Cursor<V> = { readonly after: V, readonly offset?: never }
type Offset = { readonly offset?: number, readonly after?: never }
type SingleCursor<S extends Schema> = {
  [K in Column<S>]: { readonly orderBy: K } & Cursor<Row<S>[K]>
}[Column<S>]
type Direction = 'asc' | 'desc'
type SinglePage<S extends Schema> = { readonly thenBy?: never, readonly thenDirection?: never } & (
  | ({ readonly orderBy: Column<S> } & Offset)
  | SingleCursor<S>
)
// Each distinct column pair determines the types of the two cursor values.
type PairPage<S extends Schema> = {
  [K in Column<S>]: {
    [T in Exclude<Column<S>, K>]: { readonly orderBy: K, readonly thenBy: T, readonly thenDirection?: Direction } & (
      | Offset
      | Cursor<readonly [Row<S>[K], Row<S>[T]]>
    )
  }[Exclude<Column<S>, K>]
}[Column<S>]
type RangeFilter<S extends Schema> = {
  [K in Column<S>]: { readonly column: K, readonly min: Row<S>[K], readonly max: Row<S>[K] }
}[Column<S>]
type ChoiceFilter<S extends Schema> = {
  [K in Column<S>]: { readonly column: K, readonly values: ReadonlyArray<Row<S>[K]> }
}[Column<S>]
type Page<S extends Schema> = {
  readonly direction?: Direction
  readonly range?: RangeFilter<S>
  readonly oneOf?: ChoiceFilter<S>
} & (SinglePage<S> | PairPage<S>)

function sortOrder(direction: Direction) {
  if (direction === 'asc') return { suffix: ' ASC', compare: ' > ' }
  if (direction === 'desc') return { suffix: ' DESC', compare: ' < ' }
  throw new TypeError('Expected asc or desc direction')
}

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
  // Node 24.15 truncates text at NUL. Let decode reject it before it can
  // look like a valid empty string or a shorter label.
  const projection = names.map(name => {
    const field = quote(name)
    return fields[name] === 'text'
      ? `CASE WHEN instr(${field}, char(0)) THEN NULL ELSE ${field} END AS ${field}`
      : field
  }).join(', ')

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

  function decode(row: unknown): Row<S> {
    const { values } = bind(row, true)
    return Object.fromEntries(names.map((key, i) => [key, values[i]])) as Row<S>
  }

  return {
    // Inspect the schema on the caller's connection, including uncommitted DDL.
    assertSchema(db: DatabaseSync) {
      const tables = db.prepare('SELECT schema, name, type, strict FROM pragma_table_list(?) LIMIT 2').all(name)
      const [actual] = tables
      if (tables.length !== 1 || actual.schema !== 'main' || actual.name !== name ||
          actual.type !== 'table' || actual.strict !== 1) {
        throw new Error(`Expected one STRICT table named ${name} in the main database`)
      }
      const columns = db.prepare(
        "SELECT name, type, [notnull], pk, hidden FROM pragma_table_xinfo(?, 'main') LIMIT 33"
      ).all(name)
      const singleKey = columns.filter(c => c.pk !== 0).length === 1
      for (const key of names) {
        const field = columns.find(c => c.name === key)
        const type = fields[key].toUpperCase()
        // SQLite can report notnull=0 for an INTEGER PRIMARY KEY (the rowid).
        const rowid = singleKey && field?.pk === 1 && field.type === 'INTEGER'
        if (!field || field.hidden !== 0 || field.type !== type || (!rowid && field.notnull !== 1)) {
          throw new Error(`Expected a writable non-null ${type} column at ${name}.${key}`)
        }
      }
      if (columns.length !== names.length) throw new Error(`Unexpected columns in ${name}`)
    },
    insert(row: Row<S>, ignoreConflict?: Column<S>) {
      const { values } = bind(row, true)
      const conflict = ignoreConflict === undefined ? '' : ' ON CONFLICT (' + column(ignoreConflict) + ') DO NOTHING'
      const sql = 'INSERT INTO ' + target + ' (' + columns + ') VALUES (' + names.map(() => '?').join(', ') + ')'
      return { sql: sql + conflict, params: values }
    },
    prepareExactLookup(db: DatabaseSync, field: TextColumn<S>) {
      const key = column(field)
      if (fields[field] !== 'text') throw new TypeError('Expected a text column')
      // Read at most two matches so a duplicate never picks an arbitrary row.
      const query = db.prepare('SELECT ' + projection + ' FROM ' + target +
        ' WHERE ' + key + ' COLLATE BINARY = ? LIMIT 2')
      return (value: string): Row<S> | undefined => {
        const rows = query.all(valueFor(field, value))
        if (rows.length > 1) throw new Error('Exact lookup matched multiple rows')
        return rows.length ? decode(rows[0]) : undefined
      }
    },
    select(filter: Partial<Row<S>>, limit: number, page?: Page<S>) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError('Limit must be 1 through 100')
      const { keys, values } = bind(filter, false)
      const conditions = keys.map(k => column(k) + ' = ?')
      let order = ''
      let offset: number | undefined
      if (page !== undefined) {
        const { orderBy, thenBy, direction = 'asc', thenDirection, range, oneOf } = page
        if (range !== undefined) {
          if (!range || typeof range !== 'object' || Array.isArray(range)) throw new TypeError('Expected a range')
          const { column: field, min, max } = range
          conditions.push(column(field) + ' BETWEEN ? AND ?')
          values.push(valueFor(field, min), valueFor(field, max))
        }
        if (oneOf !== undefined) {
          if (!oneOf || typeof oneOf !== 'object' || Array.isArray(oneOf)) throw new TypeError('Expected a choice list')
          const { column: field, values: choices } = oneOf
          const key = column(field)
          if (!Array.isArray(choices)) throw new TypeError('Expected an array of choices')
          const count = choices.length
          if (count > 100) throw new RangeError('Expected at most 100 choices')
          for (let i = 0; i < count; i++) {
            if (!Object.hasOwn(choices, i)) throw new TypeError('Missing choice')
            values.push(valueFor(field, choices[i]))
          }
          // An empty selection matches nothing. Omitting the filter would match everything.
          conditions.push(count ? key + ' IN (' + Array(count).fill('?').join(', ') + ')' : '0')
        }
        if (thenBy === undefined && thenDirection !== undefined) throw new TypeError('thenDirection requires thenBy')
        const first = sortOrder(direction)
        const second = thenDirection === undefined ? first : sortOrder(thenDirection)
        const key = column(orderBy)
        // Sort by the original columns. A CASE alias loses their collation,
        // so it could put a cursor on the wrong side of the next page.
        order = ' ORDER BY ' + target + '.' + key + first.suffix
        const tie = thenBy === undefined ? undefined : column(thenBy)
        if (tie === key) throw new TypeError('Choose two different order columns')
        if (tie !== undefined) order += ', ' + target + '.' + tie + second.suffix
        if ('after' in page) {
          if ('offset' in page) throw new TypeError('Choose either after or offset')
          const { after } = page
          if (thenBy === undefined) {
            conditions.push(key + first.compare + '?')
            values.push(valueFor(orderBy, after))
          } else {
            if (!Array.isArray(after) || after.length !== 2) throw new TypeError('Expected two values after a row')
            const firstValue = valueFor(orderBy, after[0])
            const secondValue = valueFor(thenBy, after[1])
            if (first.compare === second.compare) {
              conditions.push('(' + key + ', ' + tie + ')' + first.compare + '(?, ?)')
              values.push(firstValue, secondValue)
            } else {
              // A row comparison cannot reverse just the tie. Keep both branches under the filters.
              conditions.push('(' + key + first.compare + '? OR (' + key + ' = ? AND ' + tie + second.compare + '?))')
              values.push(firstValue, firstValue, secondValue)
            }
          }
        } else {
          const { offset: skip = 0 } = page
          offset = skip
          if (!Number.isSafeInteger(offset) || offset < 0) throw new RangeError('Expected a nonnegative integer offset')
        }
      }
      const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : ''
      const sql = 'SELECT ' + projection + ' FROM ' + target + where + order + ' LIMIT ?'
      if (offset === undefined) return { sql, params: [...values, limit] }
      return { sql: sql + ' OFFSET ?', params: [...values, limit, offset] }
    },
    decode,
  }
}

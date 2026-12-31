'use client'

import Seating from '../../react/Seating.jsx'
import { loadSeating } from '../../seating.js'

export default function Page() {
  // Fast Refresh replaces the loader. React keeps the count and loads the new rule.
  return <Seating load={loadSeating} />
}

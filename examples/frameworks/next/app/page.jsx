'use client'

import Seating from '../../react/Seating.jsx'
import { loadSeating } from '../../seating.js'

export default function Page() {
  return <Seating load={loadSeating} />
}

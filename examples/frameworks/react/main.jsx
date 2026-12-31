import React from 'react'
import { createRoot } from 'react-dom/client'
import Seating from './Seating.jsx'
import '../style.css'

const root = createRoot(document.getElementById('app'))
const render = () => root.render(<Seating />)
render()

// The plugin updates the function in place. Recalculate with the current guest count.
if (import.meta.hot) import.meta.hot.on('vite:afterUpdate', render)

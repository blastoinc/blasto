'use client'

import { useSyncExternalStore } from 'react'

const loading = Object.freeze({ status: 'loading' })
const serverSnapshot = () => loading

// Each bridge shares a single load, including across Strict Mode remounts.
export function createBlasto(module) {
  const listeners = new Set()
  let state

  function publish(next) {
    state = Object.freeze(next)
    for (const listener of listeners) listener()
  }

  function load() {
    if (state && state.status !== 'load-error') return
    publish(loading)
    Promise.resolve().then(() => module.load()).then(
      api => publish({ status: 'ready', api }),
      error => publish({ status: 'load-error', error, retry: load }),
    )
  }

  function subscribe(listener) {
    listeners.add(listener)
    if (!state) load()
    return () => listeners.delete(listener)
  }

  const snapshot = () => state ?? loading

  function useBlasto() {
    return useSyncExternalStore(subscribe, snapshot, serverSnapshot)
  }

  function component({ calculate, render, fallback }) {
    return function BlastoComponent(props) {
      const current = useBlasto()
      if (current.status !== 'ready') return fallback(current, props)
      let value
      try {
        value = calculate(current.api, props)
      } catch (error) {
        return fallback({ status: 'calculation-error', error }, props)
      }
      return render(value, props)
    }
  }

  return { useBlasto, component }
}

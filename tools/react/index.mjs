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

  function preload() {
    // Repeated hints share the first attempt. Only retry restarts a failed load.
    if (!state) load()
  }

  // Vite updates the functions behind the same API object. Give React a
  // fresh snapshot so mounted readers can use them with their current props.
  function refresh() {
    if (state?.status === 'ready') publish({ ...state })
  }

  function subscribe(listener) {
    listeners.add(listener)
    preload()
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
        if (typeof value?.then === 'function') {
          // Observe rejected promises, including promises from an iframe.
          // Never run a custom thenable supplied by the calculation.
          try {
            Promise.prototype.then.call(value, undefined, () => {})
          } catch {
            // A thenable can have a then method without being a Promise.
          }
          throw new TypeError('calculate must return a synchronous result')
        }
      } catch (error) {
        return fallback({ status: 'calculation-error', error }, props)
      }
      return render(value, props)
    }
  }

  return { useBlasto, component, preload, refresh }
}

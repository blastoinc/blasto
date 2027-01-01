'use client'

import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from 'react'

const loading = Object.freeze({ status: 'loading' })
const serverSnapshot = () => loading
const calculating = Object.freeze({ status: 'calculating' })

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

  // Share the module, but give each mounted hook its own work and cancellation.
  function createAsyncHook(calculate) {
    return function useCalculation(input) {
      if (input !== null && !['string', 'boolean', 'number', 'bigint'].includes(typeof input)) {
        throw new TypeError('Expected a scalar calculation input or null')
      }
      const current = useBlasto()
      const [attempt, retry] = useReducer(n => n + 1, 0)
      const [answer, setAnswer] = useState()
      // Even A -> B -> A needs a fresh result. A bridge refresh also changes
      // the snapshot, even when Vite keeps the same API object.
      const task = useMemo(() => ({ current, input, attempt }), [current, input, attempt])

      useEffect(() => {
        if (task.current.status !== 'ready') return
        const controller = new AbortController()
        const { signal } = controller
        async function run() {
          // Skip a setup already cleaned up by Strict Mode.
          await Promise.resolve()
          if (signal.aborted) return
          try {
            const value = await calculate(task.current.api, task.input, signal)
            if (!signal.aborted) setAnswer({ task, state: { status: 'ready', value } })
          } catch (error) {
            if (signal.aborted) return
            const retryCurrent = () => { if (!signal.aborted) retry() }
            setAnswer({ task, state: { status: 'calculation-error', error, retry: retryCurrent } })
          }
        }
        void run()
        return () => controller.abort()
      }, [task])

      if (current.status !== 'ready') return current
      return answer?.task === task ? answer.state : calculating
    }
  }

  return { useBlasto, component, preload, refresh, createAsyncHook }
}

import { useEffect, useLayoutEffect, useRef } from 'react'
import { create } from 'zustand'
import { askUnfold } from './connection/unfold-client'
import { useUnfoldNow, useUnfoldFollowed } from './connection/use-unfold'

type Action =
  | 'folder_open'
  | 'folder_close'
  | 'folder_menu'
  | 'folder_create'
  | 'project'
  | 'session'
  | 'chat'
  | 'cli'
  | 'input_frame'
  | 'long_frame'
  | 'startup'
  | 'output_frame'
type Outcome = 'ok' | 'failed' | 'cancelled' | 'timeout'
type Sample = { action: Action; outcome: Outcome; ms: number }
type Choice = { revision: string; enabled: boolean }
export const useDesktopChoice = create<{ choice: Choice | null; busy: boolean; failed: boolean }>(
  () => ({ choice: null, busy: false, failed: false })
)
let pending: Sample[] = []
let generation = 0
let sending = false
let delivery: ReturnType<typeof setTimeout> | undefined

function discard() {
  clearTimeout(delivery)
  delivery = undefined
  pending = []
}

function scheduleDelivery() {
  if (!sending && !delivery && pending.length) {
    delivery = setTimeout(() => {
      delivery = undefined
      void flush()
    }, 15000)
  }
}
let firstMount: number | undefined
let startupReported = false

function add(action: Action, ms: number, outcome: Outcome = 'ok') {
  if (
    useUnfoldNow.getState().state?.spaces?.length ||
    !useDesktopChoice.getState().choice?.enabled ||
    document.hidden ||
    pending.length >= 50
  ) {
    return
  }
  pending.push({ action, outcome, ms: Math.min(120000, Math.max(0, Math.round(ms))) })
  scheduleDelivery()
}

export function desktopAction(action: Action) {
  const epoch = generation
  if (!useDesktopChoice.getState().choice?.enabled) {
    return () => {}
  }
  const began = performance.now()
  let done = false
  const finish = (outcome: Outcome = 'ok') => {
    if (done || epoch !== generation) {
      return
    }
    done = true
    clearTimeout(timer)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (epoch === generation) {
          add(action, performance.now() - began, outcome)
        }
      })
    )
  }
  const timer = setTimeout(() => finish('timeout'), 30000)
  return finish
}

async function flush() {
  const choice = useDesktopChoice.getState().choice
  if (useUnfoldNow.getState().state?.spaces?.length) {
    discard()
    return
  }
  if (sending || !choice?.enabled || !pending.length) {
    return
  }
  sending = true
  const epoch = generation
  try {
    await askUnfold('desktop-samples', { revision: choice.revision, samples: pending.splice(0) })
  } catch {
    if (epoch === generation) {
      void refreshChoice()
    }
  } finally {
    sending = false
    scheduleDelivery()
  }
}

async function refreshChoice(input: { revision: string; enabled: boolean } | null = null) {
  const epoch = ++generation
  discard()
  useDesktopChoice.setState({ choice: null, busy: true, failed: false })
  try {
    const choice = await askUnfold('desktop-choice', input)
    if (epoch !== generation) {
      return
    }
    useDesktopChoice.setState({ choice, busy: false })
    if (!input && choice.enabled && !startupReported && firstMount !== undefined) {
      startupReported = true
      add('startup', firstMount)
    }
  } catch {
    if (epoch === generation) {
      useDesktopChoice.setState({ choice: null, failed: true, busy: false })
    }
  }
}

export function changeDesktopChoice(enabled: boolean) {
  const current = useDesktopChoice.getState()
  if (current.choice && !current.busy) {
    void refreshChoice({ revision: current.choice.revision, enabled })
  } else if (!current.busy) {
    void refreshChoice()
  }
}

export function useDesktopOutputFrame(visible: boolean, count: number) {
  const last = useRef(-Infinity)
  const previous = useRef(count)
  useLayoutEffect(() => {
    const changed = count > previous.current
    previous.current = count
    if (visible && changed && !document.hidden && performance.now() - last.current >= 1000) {
      last.current = performance.now()
      desktopAction('output_frame')()
    }
  }, [visible, count])
}

let followers = 0
function followAccount(account: string | null) {
  firstMount ??= performance.now()
  if (!account) {
    return
  }
  if (++followers === 1) {
    void refreshChoice()
  }
  return () => {
    if (--followers === 0) {
      generation++
      discard()
      useDesktopChoice.setState({ choice: null, busy: false, failed: false })
    }
  }
}

export function useDesktopMeasurements() {
  useUnfoldFollowed()
  const account = useUnfoldNow(({ state }) => {
    const connection = state?.connection
    return !state?.spaces?.length && connection?.phase === 'ready' && !connection.demo
      ? JSON.stringify([connection.server, connection.user])
      : null
  })
  useEffect(() => followAccount(account), [account])
  return Boolean(account)
}

export function useDesktopFrameSamples() {
  const enabled = useDesktopChoice((state) => state.choice?.enabled)
  useEffect(() => {
    if (!enabled) {
      return
    }
    let last = -Infinity
    const input = (event: Event) => {
      if (!event.isTrusted || performance.now() - last < 1000 || document.hidden) {
        return
      }
      last = performance.now()
      desktopAction('input_frame')()
    }
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        add('long_frame', entry.duration)
      }
    })
    if (PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) {
      observer.observe({ type: 'long-animation-frame' })
    }
    window.addEventListener('input', input, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('input', input, true)
    }
  }, [enabled])
}

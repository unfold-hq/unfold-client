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
type Account = { server: string; user: string }
type Channel = {
  account: Account
  choice?: Choice
  failed?: boolean
  pending: Sample[]
  sending?: boolean
  delivery?: ReturnType<typeof setTimeout>
}

const channels = new Map<string, Channel>()
const useChannels = create<{ list: Channel[] }>(() => ({ list: [] }))
const publish = () => useChannels.setState({ list: [...channels.values()] })
let firstMount: number | undefined
let startupReported = false

function current(channel: Channel) {
  return channels.get(channel.account.server) === channel
}

function channelFor(server?: string) {
  const state = useUnfoldNow.getState().state
  if (!state) {
    return
  }
  const target = server ?? (state.spaces?.length ? undefined : state.connection.server)
  const channel = target ? channels.get(target) : undefined
  return channel?.choice?.enabled ? channel : undefined
}

async function flush(channel: Channel) {
  channel.delivery = undefined
  if (!current(channel) || !channel.choice?.enabled || channel.sending || !channel.pending.length) {
    return
  }
  channel.sending = true
  try {
    await askUnfold('space-desktop-samples', {
      ...channel.account,
      revision: channel.choice.revision,
      samples: channel.pending.splice(0)
    })
  } catch {
    if (current(channel)) {
      void refresh(channel.account)
    }
  } finally {
    channel.sending = false
    schedule(channel)
  }
}

function schedule(channel: Channel) {
  if (current(channel) && !channel.sending && !channel.delivery && channel.pending.length) {
    channel.delivery = setTimeout(() => void flush(channel), 15000)
  }
}

function add(channel: Channel | undefined, action: Action, ms: number, outcome: Outcome = 'ok') {
  if (
    !channel ||
    !current(channel) ||
    !channel.choice?.enabled ||
    document.hidden ||
    channel.pending.length >= 50
  ) {
    return
  }
  channel.pending.push({ action, outcome, ms: Math.min(120000, Math.max(0, Math.round(ms))) })
  schedule(channel)
}

export function desktopAction(action: Action, server?: string) {
  const channel = channelFor(server)
  if (!channel) {
    return () => {}
  }
  const began = performance.now()
  let done = false
  const finish = (outcome: Outcome = 'ok') => {
    if (done) {
      return
    }
    done = true
    clearTimeout(timer)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (channelFor(server) === channel) {
          add(channel, action, performance.now() - began, outcome)
        }
      })
    )
  }
  const timer = setTimeout(() => finish('timeout'), 30000)
  return finish
}

function discard(channel: Channel) {
  clearTimeout(channel.delivery)
  channel.pending.length = 0
  channels.delete(channel.account.server)
}

async function refresh(account: Account, change: Choice | null = null) {
  const old = channels.get(account.server)
  if (old) {
    discard(old)
  }
  const channel: Channel = { account, pending: [] }
  channels.set(account.server, channel)
  publish()
  try {
    const choice = await askUnfold('space-desktop-choice', { ...account, change })
    if (!current(channel)) {
      return
    }
    const resolved = { ...channel, choice }
    channels.set(account.server, resolved)
    if (!change && channelFor() === resolved && !startupReported && firstMount !== undefined) {
      startupReported = true
      add(resolved, 'startup', firstMount)
    }
  } catch {
    if (!current(channel)) {
      return
    }
    channels.set(account.server, { ...channel, failed: true })
  }
  publish()
}

export function changeDesktopChoice(channel: Channel, enabled?: boolean) {
  if (!current(channel)) {
    return
  }
  if (enabled === undefined) {
    void refresh(channel.account)
  } else if (channel.choice) {
    void refresh(channel.account, { revision: channel.choice.revision, enabled })
  }
}

function syncAccounts() {
  const { state } = useUnfoldNow.getState()
  const accounts = new Map<string, Account>()
  for (const { connection } of state ? [state, ...(state.spaces ?? [])] : []) {
    if (connection.phase === 'ready' && !connection.demo) {
      accounts.set(connection.server, { server: connection.server, user: connection.user })
    }
  }
  let removed = false
  for (const channel of channels.values()) {
    if (accounts.get(channel.account.server)?.user !== channel.account.user) {
      discard(channel)
      removed = true
    }
  }
  if (removed) {
    publish()
  }
  for (const account of accounts.values()) {
    if (!channels.has(account.server)) {
      void refresh(account)
    }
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
let stop: (() => void) | undefined
function followAccounts() {
  firstMount ??= performance.now()
  if (++followers === 1) {
    stop = useUnfoldNow.subscribe(syncAccounts)
    syncAccounts()
  }
  return () => {
    if (--followers === 0) {
      stop?.()
      for (const channel of channels.values()) {
        discard(channel)
      }
      publish()
    }
  }
}

export function useDesktopMeasurements() {
  useUnfoldFollowed()
  useEffect(followAccounts, [])
  return useChannels((state) => state.list)
}

export function useDesktopFrameSamples() {
  const single = useUnfoldNow(({ state }) => Boolean(state && !state.spaces?.length))
  const enabled = useChannels(({ list }) => list.length === 1 && list[0]?.choice?.enabled) && single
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
        add(channelFor(), 'long_frame', entry.duration)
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

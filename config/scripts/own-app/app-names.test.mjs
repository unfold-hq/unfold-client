import { describe, expect, it } from 'vitest'
import { replaceBundleIdInBinary, replaceUpstreamNames } from './app-names.mjs'

describe('replaceUpstreamNames', () => {
  it.each([
    ["Orca can't open this", "Unfold can't open this"],
    [
      '/Applications/Orca.app/Contents/MacOS/Orca',
      '/Applications/Unfold.app/Contents/MacOS/Unfold'
    ],
    ['Orca-managed worktrees', 'Unfold-managed worktrees'],
    ['Open Orca Mobile and scan the code', 'Open Unfold Remote and scan the code'],
    [
      String.raw`/^\/stablyai\/orca\/releases\/tag\/([^/]+)$/`,
      String.raw`/^\/unfold-hq\/unfold-client\/releases\/tag\/([^/]+)$/`
    ],
    ['https://github.com/StablyAI/Orca', 'https://github.com/unfold-hq/unfold-client'],
    ['Orca Helper (GPU).app', 'Unfold Helper (GPU).app'],
    ['com.stablyai.orca.dev', 'dev.unfoldhq.desk.dev'],
    [
      "join(home, 'Library', 'Application Support', 'orca')",
      "join(home, 'Library', 'Application Support', 'unfold-desktop')"
    ],
    [
      "join(process.env.APPDATA?.trim() || home, 'Orca')",
      "join(process.env.APPDATA?.trim() || home, 'unfold-desktop')"
    ],
    [
      'https://github.com/stablyai/orca/releases',
      'https://github.com/unfold-hq/unfold-client/releases'
    ]
  ])('renames %s', (before, after) => {
    expect(replaceUpstreamNames(before)).toBe(after)
  })

  it.each([
    'OrcaAccountPane',
    'orca worktree create',
    'ORCA_CLI_COMMAND',
    'orca://open',
    'github.com/stablyai/orca/pull/7054',
    'see stablyai/orca#4812',
    '`https://github.com/stablyai/orca/pull/${number}`',
    'X-Orca-Agent-Hook-Token',
    'Orca-Checkpoint-Lfs-Filters'
  ])('keeps %s, because plugins, agents or the history depend on it', (text) => {
    expect(replaceUpstreamNames(text)).toBe(text)
  })
})

describe('replaceBundleIdInBinary', () => {
  it('replaces every occurrence and keeps the length', () => {
    const before = Buffer.from('\0com.stablyai.orca\0\x01com.stablyai.orca.dev\0')
    const after = replaceBundleIdInBinary(before)
    expect(after).toHaveLength(before.length)
    expect(after.toString()).toBe('\0dev.unfoldhq.desk\0\x01dev.unfoldhq.desk.dev\0')
  })
})

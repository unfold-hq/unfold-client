import { expect, it } from 'vitest'
import { shellCommandDraft } from './shell-command-draft'

it('removes just the Markdown newline and refuses terminal controls and hidden line breaks', () => {
  expect(shellCommandDraft('bash', 'mise run codex-check\n')).toBe('mise run codex-check')
  expect(shellCommandDraft('sh', 'echo ok\n\n')).toBeNull()
  for (const control of [
    '\r',
    '\n',
    '\t',
    '\x1b[201~',
    '\x03',
    '\x7f',
    '\u0085',
    '\u2028',
    '\u202e'
  ]) {
    expect(shellCommandDraft('zsh', `echo ok${control}echo hidden\n`)).toBeNull()
  }
})

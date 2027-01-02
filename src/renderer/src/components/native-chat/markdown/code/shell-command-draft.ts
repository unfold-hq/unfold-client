import { withoutRenderedCodeNewline } from '@/lib/clipboard/clipboard-line-endings'

const shellLanguages = new Set([
  'bash',
  'sh',
  'shell',
  'zsh',
  'fish',
  'powershell',
  'pwsh',
  'cmd',
  'bat',
  'batch'
])

export function shellCommandDraft(language: string | undefined, code: string): string | null {
  if (!language || !shellLanguages.has(language.toLowerCase())) {
    return null
  }
  const line = withoutRenderedCodeNewline(code)
  return line.trim() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(line) ? line : null
}

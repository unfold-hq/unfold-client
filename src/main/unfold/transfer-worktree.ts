import { mkdtemp, mkdir, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { runProcess } from '@orca/process-host'
import type { TransferPreview } from '#shared/unfold/transfer'
import { resolveSelectedLocalCommand } from '../command-path/command-path-resolver'

async function git(cwd: string, args: string[], input?: string) {
  const env = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    USERPROFILE: process.env.USERPROFILE,
    SystemRoot: process.env.SystemRoot,
    GIT_TERMINAL_PROMPT: '0',
    GIT_LITERAL_PATHSPECS: '1'
  }
  const result = await runProcess({
    program: await resolveSelectedLocalCommand('git', { env, cwd }),
    args: [
      '--no-pager',
      '-c',
      'core.hooksPath=/dev/null',
      '-c',
      'core.autocrlf=false',
      '-c',
      'core.eol=lf',
      ...args
    ],
    cwd,
    env,
    input,
    timeoutMs: 30000,
    maxOutputBytes: 256 * 1024,
    killOnOutputLimit: true,
    captureStdoutAsBytes: true
  })
  if (
    result.timedOut ||
    result.stdoutTruncated ||
    !result.stdoutBytes ||
    (result.code !== 0 && !(args.includes('--no-index') && result.code === 1))
  ) {
    throw new Error('Transfer Git command failed')
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(result.stdoutBytes)
}

export async function verifyRepository(repo: string, data: TransferPreview) {
  const changes = [data.staged, data.working, data.untracked].join('\n')
  if (
    /^(Binary files |GIT binary patch|[^+\n-].* (120000|160000)$)/m.test(changes) ||
    data.paths.some(
      (file) =>
        !file ||
        /[\\:]/.test(file) ||
        Array.from(file).some((c) => c.charCodeAt(0) < 32) ||
        /(^|\/)(\.git|\.env|\.ssh|\.npmrc|\.netrc|id_rsa|credentials|secrets?)|\.(pem|key|p12)$/i.test(
          file
        ) ||
        file.split('/').some((part) => !part || part === '.' || part === '..')
    )
  ) {
    throw new Error('Unsupported transfer')
  }
  const origin = (await git(repo, ['remote', 'get-url', 'origin'])).trim()
  const base = (await git(repo, ['rev-parse', '--verify', `${data.base}^{commit}`])).trim()
  if (origin !== data.origin || base !== data.base) {
    throw new Error('Transfer repository mismatch')
  }
}

export async function restoreWorktree(repo: string, parent: string, data: TransferPreview) {
  await verifyRepository(repo, data)
  await mkdir(parent, { recursive: true, mode: 0o700 })
  const path = await realpath(await mkdtemp(join(parent, 'pickup-')))
  await git(repo, ['worktree', 'add', '--detach', '--', path, data.base])
  for (const part of ['staged', 'working', 'untracked'] as const) {
    if (data[part]) {
      await git(
        path,
        ['apply', '--whitespace=nowarn', ...(part === 'staged' ? ['--index'] : []), '-'],
        data[part]
      )
    }
  }
  await verifyWorktree(path, data)
  return path
}

export async function verifyWorktree(path: string, data: TransferPreview) {
  await verifyRepository(path, data)
  const diff = [
    '-c',
    'diff.context=3',
    '-c',
    'diff.mnemonicPrefix=false',
    'diff',
    '--no-ext-diff',
    '--no-textconv',
    '--no-color',
    '--no-renames',
    '--full-index',
    '--src-prefix=a/',
    '--dst-prefix=b/',
    '--ignore-submodules=none',
    '--diff-algorithm=myers'
  ]
  const extra = (await git(path, ['ls-files', '--others', '--exclude-standard', '-z']))
    .split('\0')
    .filter(Boolean)
    .sort()
  const names = async (args: string[]) =>
    (await git(path, ['diff', ...args, '--name-only', '--no-renames', '-z']))
      .split('\0')
      .filter(Boolean)
  const paths = [
    ...new Set([...(await names(['--cached'])), ...(await names([])), ...extra])
  ].sort()
  if (
    JSON.stringify(paths) !== JSON.stringify(data.paths) ||
    (await git(path, ['rev-parse', 'HEAD'])).trim() !== data.base ||
    (await git(path, ['ls-files', '-u']))
  ) {
    throw new Error('Transfer contents differ')
  }
  let untracked = ''
  for (const file of extra) {
    untracked += await git(path, [...diff, '--no-index', '--', '/dev/null', file])
    if (untracked.length > data.untracked.length) {
      throw new Error('Unexpected untracked file')
    }
  }
  if (
    untracked !== data.untracked ||
    (await git(path, [...diff, '--cached'])) !== data.staged ||
    (await git(path, diff)) !== data.working
  ) {
    throw new Error('Transfer verification failed')
  }
}

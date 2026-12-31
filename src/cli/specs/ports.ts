import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '#shared/cli/cli-argument-boundary'

export const PORTS_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['ports'],
    summary: 'List the listening ports Unfold detected for a workspace',
    rootHelp: { section: 'Worktrees' },
    usage: 'orca ports [--worktree <selector>] [--all] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'worktree', 'all'],
    notes: [
      'Defaults to the Unfold workspace that contains the current directory.',
      'Scans the host the workspace runs on and lists the ports Unfold tied to it, by process working directory (match=cwd) or command line (match=command).',
      '--all lists every listener found on that host, including other workspaces and processes Unfold could not tie to one. A native folder workspace needs --all, because Unfold does not tie ports to folders.',
      'url is the address the dev server printed in an Unfold terminal; it is missing when Unfold did not see one.',
      'JSON rows have port, connectHost, protocol and kind (workspace, container or external), and pid and processName when Unfold knows them. Only workspace rows have owner, whose confidence is cwd or command, and advertisedUrl, the url above.',
      'When unavailableReason is set, the host could not be scanned; that does not mean nothing is listening. SSH workspaces opened directly from this app report it for now, while a workspace on a managed Unfold server is scanned there.'
    ],
    examples: [
      'orca ports',
      'orca ports --worktree branch:feature/login --json',
      'orca ports --all',
      "orca ports --json | jq -r '.result.ports[0].advertisedUrl'"
    ]
  }
]

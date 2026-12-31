import { ORCA_DISABLE_BUN_AOT_RUNTIME_ENV } from '#shared/runtime/desktop-bun-aot-runtime'

export function turnOffDownloadedRuntime(env: NodeJS.ProcessEnv): void {
  env[ORCA_DISABLE_BUN_AOT_RUNTIME_ENV] = '1'
}

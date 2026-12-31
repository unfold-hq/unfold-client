import {
  findKilledPlugin,
  type PluginKillList,
  type PluginKillListEntry
} from '../../../shared/plugins/catalog/plugin-kill-list'
import { PluginKillListStore } from './plugin-kill-list-store'

export class PluginKillListService {
  private readonly store: PluginKillListStore
  private currentList: PluginKillList | null = null
  private loadPromise: Promise<void> | null = null

  constructor(options: { pluginsDataDir: string; store?: PluginKillListStore }) {
    this.store = options.store ?? new PluginKillListStore(options.pluginsDataDir)
  }

  async initialize(): Promise<void> {
    this.loadPromise ??= this.store
      .read()
      .then((killList) => {
        this.currentList = killList
      })
      .catch((error) => {
        console.warn('[plugins] ignoring invalid cached plugin safety list:', error)
        this.currentList = null
      })
    await this.loadPromise
  }

  onChanged(_listener: () => void): () => void {
    return () => {}
  }

  find(pluginKey: string): PluginKillListEntry | null {
    return this.currentList ? findKilledPlugin(this.currentList, pluginKey) : null
  }

  reason(pluginKey: string): string | null {
    return this.find(pluginKey)?.reason ?? null
  }

  snapshot(): PluginKillList | null {
    return this.currentList
  }

  async refresh(): Promise<PluginKillList> {
    await this.initialize()
    return this.currentList ?? { version: 1, generatedAt: '1970-01-01T00:00:00Z', plugins: [] }
  }

  syncPeriodicRefresh(_enabled: boolean): void {}

  dispose(): void {}
}

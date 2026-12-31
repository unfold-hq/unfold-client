export class PluginInstallStatsService {
  onChanged(_listener: () => void): () => void {
    return () => {}
  }

  async getInstallCounts(): Promise<Record<string, number>> {
    return {}
  }
}

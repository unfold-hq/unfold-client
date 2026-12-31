import { Share } from 'react-native'

export async function shareReport(title: string, report: string): Promise<{ ok: boolean }> {
  const { action } = await Share.share({ title, message: report })
  return { ok: action === Share.sharedAction }
}

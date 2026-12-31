/** The tabs beside the workspace that follow the selected project, and what changed by pointing. */
export const UNFOLD_TABS = [
  'unfold-work',
  'unfold-tickets',
  'unfold-context',
  'unfold-changes'
] as const
export type UnfoldTab = (typeof UNFOLD_TABS)[number]

export const isUnfoldTab = (tab: string): tab is UnfoldTab =>
  UNFOLD_TABS.some((known) => known === tab)

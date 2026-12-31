import { useMemo } from 'react'
import { FolderTree, MessageCircle } from 'lucide-react'
import { RepoMarkView } from '@/components/repo/RepoMark'
import {
  explicitRepoMarkColor,
  repoMarkKey,
  resolveRepoMarkAppearances
} from '#shared/repository/appearance/repo-mark-appearance'
import {
  AUTO_REPO_COLORS,
  DEFAULT_REPO_BADGE_COLOR
} from '#shared/repository/appearance/repo-badge-color'
import { SectionHeaderIcon } from '../../sidebar/worktree-list/rows/SectionHeaderIcon'
import type { SidebarProject, UnfoldProject } from './project-rows'

/** The project's own picture, or the letters of the name it stands under. */
export function ProjectMark({
  project: { heading, unfold }
}: {
  project: SidebarProject
}): React.JSX.Element {
  if (unfold && !heading?.repo?.repoIcon) {
    return <UnfoldProjectMark unfold={unfold} badgeColor={heading?.repo?.badgeColor} />
  }
  return heading ? (
    <SectionHeaderIcon
      repo={heading.repo}
      showsRepoColor={heading.repo !== undefined}
      visual={heading.visual ?? { icon: FolderTree, tone: 'text-foreground' }}
    />
  ) : (
    <MessageCircle className="size-4 shrink-0 text-muted-foreground" />
  )
}

/** By its id, so a project keeps its colour whatever else is added to the app. */
function colorOf({ id }: UnfoldProject): string {
  const sum = [...id].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0, 0)
  return AUTO_REPO_COLORS[sum % AUTO_REPO_COLORS.length] ?? DEFAULT_REPO_BADGE_COLOR
}

export function UnfoldProjectMark({
  unfold,
  badgeColor
}: {
  unfold: UnfoldProject
  badgeColor?: string
}): React.JSX.Element | null {
  const appearance = useMemo(() => {
    const color = explicitRepoMarkColor(badgeColor) ?? colorOf(unfold)
    const named = { id: unfold.id, displayName: unfold.name, badgeColor: color, addedAt: 0 }
    return resolveRepoMarkAppearances([named]).get(repoMarkKey(named))
  }, [unfold, badgeColor])
  return appearance ? <RepoMarkView appearance={appearance} size="md" /> : null
}

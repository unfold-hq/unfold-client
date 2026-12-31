import { useCallback, useState } from 'react'
import { lazyWithPreload } from '@/app-shell/startup/lazy-with-retry'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { SidebarLoadingStatus } from '../../sidebar/SidebarLoadingStatus'
import { useHeldWorkspaceRevealRequest } from '../../sidebar/worktree-list/navigation/use-workspace-reveal-body-redirect'

const ProjectSidebar = lazyWithPreload(() => import('./ProjectSidebar'))

export function ProjectSidebarSection({ visible }: { visible: boolean }): React.JSX.Element {
  // Holds "Reveal current" until the list has loaded and listens for it.
  const [listening, setListening] = useState(false)
  const releaseReveal = useHeldWorkspaceRevealRequest(listening ? null : 'projects')
  const handleRevealReady = useCallback(() => {
    setListening(true)
    releaseReveal()
  }, [releaseReveal])
  return (
    <RecoverableRenderErrorBoundary boundaryId="sidebar.projectView" surface="sidebar">
      <ProjectSidebar.WithFallback
        recoveryEnabled={visible}
        visible={visible}
        onRevealReady={handleRevealReady}
        fallback={<SidebarLoadingStatus section="workspaces" delayMs={350} />}
      />
    </RecoverableRenderErrorBoundary>
  )
}

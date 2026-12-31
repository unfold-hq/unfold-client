import type { Repo } from '#shared/repository/repo-types'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { RepositoryMcpSection } from '../settings/repository/mcp/RepositoryMcpSection'

export function ProjectAccessSettings({ repo }: { repo: Repo | undefined }): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {repo && (
          <Button
            size="xs"
            variant="outline"
            onClick={() => {
              appStoreActions.openSettingsTarget({ pane: 'repo', repoId: repo.id })
              appStoreActions.openSettingsPage()
            }}
          >
            {t('unfold.context.settings', 'Repositories & folders')}
          </Button>
        )}
        <Button
          size="xs"
          variant="outline"
          onClick={() => {
            appStoreActions.openSettingsTarget({ pane: 'integrations', repoId: null })
            appStoreActions.openSettingsPage()
          }}
        >
          {t('unfold.context.integrations', 'Integrations')}
        </Button>
      </div>
      {repo && <RepositoryMcpSection key={repo.id} repo={repo} />}
    </>
  )
}

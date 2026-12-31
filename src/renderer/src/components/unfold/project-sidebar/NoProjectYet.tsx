import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { signInToUnfold } from '../connection/unfold-panel-route'
import { useUnfoldNow } from '../connection/use-unfold'
import { AddFolderButton } from './AddFolderButton'

/** The first thing to do in an app without projects. */
export function NoProjectYet(): React.JSX.Element {
  const t = useTranslate()
  const signedOut = useUnfoldNow(
    ({ state }) => state !== null && state.connection.phase !== 'ready'
  )
  return (
    <div className="flex flex-col items-start gap-2.5 px-4 py-1 text-xs leading-relaxed text-muted-foreground">
      {signedOut
        ? t(
            'unfold.sidebar.signedOut',
            'Sign in to Unfold and your projects stand here. You can also add a folder with code.'
          )
        : t('unfold.sidebar.noProject', 'Add a folder with your code. Its sessions stand here.')}
      <div className="flex flex-wrap gap-1.5">
        {signedOut ? (
          <Button size="xs" onClick={signInToUnfold}>
            <Send />
            {t('unfold.signIn', 'Sign in to Unfold')}
          </Button>
        ) : null}
        <AddFolderButton />
      </div>
    </div>
  )
}

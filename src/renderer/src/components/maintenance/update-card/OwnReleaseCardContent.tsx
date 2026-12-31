import { Button } from '../../ui/button'
import { NoticeCloseButton } from '../../ui/notice-close-button'
import { useTranslate } from '@/i18n/use-translate'

export function OwnReleaseCardContent({
  version,
  onOpenPage,
  onClose
}: {
  version: string
  onOpenPage: () => void
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-2.5 p-3.5">
      <NoticeCloseButton
        label={t('auto.components.UpdateCard.318d3b4bc7', 'Dismiss update')}
        onClick={onClose}
      />
      <h3 className="text-sm font-semibold">
        {t('auto.components.UpdateCard.9abc59f814', 'Update Available')}
      </h3>
      <p className="text-sm text-muted-foreground">
        {t(
          'ownRelease.available',
          'Unfold {{version}} is out. Download it and install it over this one. Your settings stay.',
          { version }
        )}
      </p>
      <Button
        variant="default"
        size="sm"
        onClick={onOpenPage}
        className="mt-0.5 w-full cursor-pointer"
      >
        {t('ownRelease.openPage', 'Open the download page')}
      </Button>
    </div>
  )
}

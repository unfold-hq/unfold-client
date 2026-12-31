import type React from 'react'
import type { RefObject } from 'react'
import type { Button } from '@/components/ui/button'
import type { ArtifactRequestSource } from './artifact-publish-flow'

type ArtifactPublishButtonProps = {
  sourceKey: string
  createRequest: ArtifactRequestSource
  className?: string
  /** For a toolbar whose other buttons use a different style. */
  variant?: React.ComponentProps<typeof Button>['variant']
  size?: React.ComponentProps<typeof Button>['size']
  disabled?: boolean
} & (
  | { anchorRef?: never; open?: never; onOpenChange?: never }
  | {
      anchorRef?: RefObject<HTMLButtonElement | null>
      open: boolean
      onOpenChange: (open: boolean) => void
    }
)

export function ArtifactPublishButton(_props: ArtifactPublishButtonProps): null {
  return null
}

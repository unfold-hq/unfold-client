import React, { useState } from 'react'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { restartOrcaFromUi } from '@/lib/app-restart/restart-orca-from-ui'
import type { HelpMenuItems } from './HelpMenuItems'

export type SetupMilestones = { done: number; total: number }

/** Help's menu rows, so the same Help can open from its own button or as a More submenu. */
export type HelpMenuController = {
  itemProps: React.ComponentProps<typeof HelpMenuItems>
}

/** `grouped`: links in one group, then updates + restart (the rail's account menu, which has its own groups above). */
export type HelpMenuDividers = 'default' | 'grouped'

export function useHelpMenuController(
  milestones: SetupMilestones | null,
  dividers: HelpMenuDividers = 'default'
): HelpMenuController {
  const t = useTranslate()
  const [isRestartingOrca, setIsRestartingOrca] = useState(false)
  const lastShowOnboardingAtRef = React.useRef(0)
  const mountedRef = useMountedRef()

  // Owned here, not by the menu items: selecting Restart closes the menu and unmounts the items,
  // so a failure handled there would never clear isRestartingOrca or show the error.
  const handleRestartOrca = (): void => {
    if (isRestartingOrca) {
      return
    }
    setIsRestartingOrca(true)
    restartOrcaFromUi(t, {
      canReport: () => mountedRef.current,
      onFailed: () => setIsRestartingOrca(false)
    })
  }

  return {
    itemProps: {
      milestones,
      dividers,
      isRestartingOrca,
      onRestartOrca: handleRestartOrca,
      lastShowOnboardingAtRef
    }
  }
}

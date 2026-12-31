import { useEffect } from 'react'
import type { PlaneAction, PlaneApi, PlaneNews, PlaneWords } from '#shared/unfold/plane'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { useDocumentDarkTheme } from '@/hooks/theme/use-document-dark-theme'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useLatestHandler } from '@/lib/use-latest-handler'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { bringToMiddle } from '../agents/stage'
import { keepList } from '../aside/list-choice'
import { askUnfold } from '../connection/unfold-client'
import { useWorkRevision } from '../connection/use-unfold'
import {
  keepStep,
  markSeen,
  pulled,
  stopTelling,
  usePlane,
  waitingOf,
  type FollowedWork
} from './plane-state'
import { sayIt } from './say-it'
import { usePlaneTarget } from './use-plane-target'

function wordsOf(t: Translate): PlaneWords {
  return {
    pull: t('unfold.plane.pull', 'Drag this onto something on your screen'),
    ask: t('unfold.plane.ask', 'What should change here?'),
    hint: t('unfold.plane.hint', 'This date was yesterday. Show the day it really comes.'),
    project: t('unfold.plane.project', 'Project'),
    list: t('unfold.plane.list', 'List'),
    start: t('unfold.plane.start', 'Start agents'),
    onlyTicket: t('unfold.plane.onlyTicket', 'Only a ticket'),
    neverMind: t('unfold.plane.neverMind', 'Never mind'),
    goesAlong: t('unfold.plane.goesAlong', 'Goes along with the ticket'),
    leaveOut: t('unfold.plane.leaveOut', 'Leave it out'),
    staysOut: t('unfold.plane.staysOut', 'No picture goes along'),
    putBack: t('unfold.plane.putBack', 'Add the picture'),
    blocked: t(
      'unfold.plane.blocked',
      'Your Mac does not let Unfold see the screen, so no picture goes along.'
    ),
    allow: t('unfold.plane.allow', 'Open settings'),
    pictureOf: t('unfold.plane.pictureOf', 'The part of your screen you pointed at')
  }
}

function waitingNews(waiting: readonly FollowedWork[], t: Translate): PlaneNews | null {
  const [first] = waiting
  if (!first) {
    return null
  }
  const key = `${first.step} ${waiting.map(({ id }) => id).join(' ')}`
  if (first.step === 'asks') {
    return {
      key,
      title: t('unfold.plane.asks', '{{ticket}} needs you', { ticket: first.name }),
      text: first.asks,
      stays: true
    }
  }
  return {
    key,
    title: t('unfold.plane.ready', '{{count}} are ready, look?', {
      count: waiting.length,
      defaultValue_one: 'Ready, look?'
    }),
    text: waiting.map(({ name, title }) => (name === title ? name : `${name} ${title}`)).join(', '),
    stays: true
  }
}

/** Reads where the followed work stands whenever the board changes. */
function useFollowedWork(): readonly FollowedWork[] {
  const followed = usePlane((state) => state.followed)
  const ids = followed.map(({ id }) => id).join(' ')
  const revision = useWorkRevision()
  useEffect(() => {
    if (!ids) {
      return
    }
    for (const id of ids.split(' ')) {
      void askUnfold('work', { id })
        .then(keepStep)
        .catch(() => undefined)
    }
  }, [ids, revision])
  return followed
}

/** Keeps the plane outside the app saying what this window knows; unmounting takes it away. */
export function PlanePublisher({ plane }: { plane: PlaneApi }): null {
  const t = useTranslate()
  const dark = useDocumentDarkTheme()
  const spot = useAppStoreKey('settings', (settings) => settings?.planeSpot ?? null)
  const { target, team } = usePlaneTarget()
  const passing = usePlane((state) => state.passing)
  const waiting = waitingOf(useFollowedWork())
  const news = passing ?? waitingNews(waiting, t)

  const look = (key: string): void => {
    if (passing?.key === key) {
      stopTelling(key)
      if (passing.url) {
        // The person is in another app, so the ticket does not open inside this one.
        openAppHttpLink(passing.url, { destination: 'system' })
      }
      return
    }
    const [first] = waiting
    if (first) {
      markSeen(waiting.map(({ id }) => id))
      appStoreActions.setActiveView('terminal')
      bringToMiddle(first.id)
      void plane.comeForward()
    }
  }
  const act = useLatestHandler((action: PlaneAction): void => {
    switch (action.kind) {
      case 'pulled':
        pulled()
        break
      case 'project':
        usePlane.setState({ project: action.id })
        break
      case 'list':
        keepList(target.project, action.id)
        break
      case 'said':
        void sayIt({ said: action.said, target, team }, (problem) =>
          plane.settle(action.card, problem)
        )
        break
      case 'look':
        look(action.key)
        break
      case 'moved':
        void appStoreActions.updateSettings({ planeSpot: action.spot })
        break
      case 'hide':
        void appStoreActions.updateSettings({ planeHidden: true })
        break
    }
  })
  useEffect(() => {
    const stop = plane.onAction(act)
    return () => {
      stop()
      void plane.present(null)
    }
  }, [plane, act])

  const shown = JSON.stringify({
    dark,
    language: document.documentElement.lang || 'en',
    spot,
    news: news && { key: news.key, title: news.title, text: news.text, stays: news.stays },
    target,
    words: wordsOf(t)
  })
  useEffect(() => {
    plane
      .present(JSON.parse(shown))
      .catch((error: unknown) => console.warn('[plane] was not shown', error))
  }, [plane, shown])
  return null
}

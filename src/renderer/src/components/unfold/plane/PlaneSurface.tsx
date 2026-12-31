import { useEffect, useState } from 'react'
import { showsProjectView } from '#shared/unfold/project-view-settings'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useUnfoldFollowed, useUnfoldNow } from '../connection/use-unfold'
import { PlanePublisher } from './PlanePublisher'

/** The plane at the edge of the screen, once Unfold can take what somebody points at. */
export default function PlaneSurface(): React.JSX.Element | null {
  const plane = window.api.unfold?.plane
  const wanted = useAppStoreKey(
    'settings',
    (settings) => showsProjectView(settings) && settings?.planeHidden !== true
  )
  const [supported, setSupported] = useState(false)
  useEffect(() => {
    void plane?.isSupported().then(setSupported)
  }, [plane])
  const shown = wanted && supported
  useUnfoldFollowed(shown)
  const ready = useUnfoldNow(
    ({ state }) => state?.connection.phase === 'ready' && state.projects.length > 0
  )
  return plane && shown && ready ? <PlanePublisher plane={plane} /> : null
}

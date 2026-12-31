import './components/unfold/plane/plane-window.css'
import { createRoot } from 'react-dom/client'
import type { PlaneRole } from '#shared/unfold/plane'
import { PlaneDock } from './components/unfold/plane/window/PlaneDock'
import { PlaneSky } from './components/unfold/plane/window/PlaneSky'

const root = document.getElementById('root')
if (!root) {
  throw new Error('Plane window root element not found.')
}

const pages: Record<PlaneRole, () => Promise<React.JSX.Element>> = {
  dock: () => Promise.resolve(<PlaneDock />),
  news: () => Promise.resolve(<PlaneDock />),
  sky: () => Promise.resolve(<PlaneSky />),
  // The only one that needs the app's own controls, and with them its stylesheet.
  card: async () => {
    const { PlaneCard } = await import('./components/unfold/plane/window/PlaneCard')
    return <PlaneCard />
  }
}

const isRole = (name: string): name is PlaneRole => name in pages

const role = window.location.hash.slice(1)
const page = isRole(role) ? pages[role] : pages.dock
void page().then((shown) => createRoot(root).render(shown))

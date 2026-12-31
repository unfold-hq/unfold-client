import { defineFixture } from '../../../component-fixtures/component-fixture'
import {
  NO_PROJECT_THREAD,
  OPEN_THREADS
} from '../../sidebar/threads/unified/unified-thread-list-fixture-data'
import {
  NO_UNIFIED_THREADS,
  useUnifiedThreads
} from '../../sidebar/threads/unified/unified-threads-store'
import { RunningSessions } from './RunningSessions'

const sessions = (active: boolean, expand: boolean) =>
  defineFixture({
    width: 660,
    setup() {
      useUnifiedThreads.setState({
        ...NO_UNIFIED_THREADS,
        threads: active
          ? [...OPEN_THREADS, NO_PROJECT_THREAD]
          : OPEN_THREADS.filter((thread) => thread.currentAgentState !== 'working')
      })
    },
    render: () => (
      <div className="h-72 w-72 bg-background">
        <RunningSessions projects={[]} onOpen={() => {}} />
      </div>
    ),
    interact: async (frame) => {
      if (expand) {
        frame.querySelector('button')?.click()
      }
    }
  })

export const running = sessions(true, true)
export const idle = sessions(false, false)

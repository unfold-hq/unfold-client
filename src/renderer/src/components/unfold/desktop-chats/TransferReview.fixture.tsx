import { defineFixture } from '../../../component-fixtures/component-fixture'
import { TransferReview } from './TransferReview'

export const incoming = defineFixture({
  width: 360,
  render: () => (
    <div className="bg-background p-3">
      <TransferReview
        busy={false}
        expires={Date.UTC(2027, 0, 1, 16, 30)}
        accept={() => undefined}
        cancel={() => undefined}
        data={{
          origin: 'https://example.org/team/project.git',
          base: 'f00ba41234',
          paths: ['src/orders.ts', 'test/orders.ts'],
          staged: '',
          working: '',
          untracked: '',
          notes: {
            conversation: 'We reviewed partial refunds for split orders.',
            decisions: 'Keep the original delivery fee.',
            tasks: 'Add a test for the second refund.'
          }
        }}
      />
    </div>
  )
})

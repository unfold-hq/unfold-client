import { defineFixture } from '../../../component-fixtures/component-fixture'
import { AddSource } from './AddSource'

export const local = defineFixture({
  width: 340,
  render: () => (
    <div className="p-2 text-xs">
      <AddSource local="fixture" done={() => {}} />
    </div>
  ),
  interact: async (frame) => {
    frame.querySelectorAll('button')[2]?.click()
    await new Promise((resolve) => requestAnimationFrame(resolve))
    frame.querySelector<HTMLInputElement>('input[type=radio]')?.click()
  }
})

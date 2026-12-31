import { defineFixture } from '../../../component-fixtures/component-fixture'
import { NativeChatQuestionCard } from './NativeChatQuestionCard'
import { nativeChatAppearanceStyle } from '../appearance/native-chat-appearance-style'

const mermaid = `flowchart TD
  desktop[Unfold Desktop] --> option1[Catalogue]
  desktop --> option2[Private folder]`

const likec4 = `specification {
  element app
  element source { style { color green } }
}
model {
  desktop = app 'Unfold Desktop'
  option1 = source 'Catalogue'
  option2 = source 'Private folder' { style { color amber } }
  desktop -> option1 'Default'
  desktop -> option2 'Override'
}
views {
  view sources { include * }
}`

function Example({ language }: { language: 'likec4' | 'mermaid' }) {
  const question = [
    'Where should Unfold load the plugin from?',
    `\`\`\`${language}`,
    language === 'likec4' ? likec4 : mermaid,
    '```',
    '```question-tour',
    JSON.stringify([
      { node: 'desktop', caption: 'Both choices keep your sign-in.' },
      { node: 'option1', caption: 'The catalogue keeps the installed version.', option: 1 },
      {
        node: 'option2',
        caption: 'The private folder takes priority over future updates.',
        option: 2
      }
    ]),
    '```'
  ].join('\n')
  return (
    <div
      className="native-chat-appearance bg-chat-canvas p-4"
      style={nativeChatAppearanceStyle({})}
    >
      <NativeChatQuestionCard
        prompt={{
          questions: [
            {
              question,
              multiSelect: false,
              options: [{ label: 'Keep the catalogue version' }, { label: 'Use the private copy' }]
            }
          ]
        }}
        onAnswer={() => {
          throw new Error('Exploration submitted the answer')
        }}
        onCancel={() => {}}
      />
    </div>
  )
}

async function waitForDrawing(frame: HTMLElement) {
  const deadline = performance.now() + 12000
  while (!frame.querySelector('[data-id="option2"]')) {
    if (performance.now() > deadline) {
      throw new Error(frame.innerText)
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

export const architecture = defineFixture({
  width: 680,
  render: () => <Example language="likec4" />,
  interact: waitForDrawing
})
export const flow = defineFixture({
  width: 480,
  render: () => <Example language="mermaid" />,
  interact: waitForDrawing
})

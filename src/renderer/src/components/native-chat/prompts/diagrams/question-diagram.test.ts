import { expect, test } from 'vitest'
import { parseQuestionDiagram } from './question-diagram'

test('a walkthrough cannot bind one diagram node to conflicting or missing answer numbers', () => {
  const question = (option: number): string =>
    [
      'Which source?',
      '```mermaid',
      'flowchart LR',
      '  desktop --> folder',
      '```',
      '```question-tour',
      `[{"node":"folder","caption":"Private copy","option":2},{"node":"folder","caption":"After an edit","option":${option}}]`,
      '```'
    ].join('\r\n')

  expect(parseQuestionDiagram(question(1), 2)).toBeNull()
  expect(parseQuestionDiagram(question(3), 2)).toBeNull()
  expect(parseQuestionDiagram(question(2), 2)).toEqual({
    title: 'Which source?',
    language: 'mermaid',
    source: 'flowchart LR\n  desktop --> folder',
    steps: [
      { node: 'folder', caption: 'Private copy', option: 2 },
      { node: 'folder', caption: 'After an edit', option: 2 }
    ]
  })
})

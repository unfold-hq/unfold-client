import { useRef } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { tellEveryAgent, useTellAll, writeToAll } from './tell-all'
import { WordsField } from './WordsField'

/** Says one thing to everybody who works in the project. */
export function TellEveryAgent({
  projectId,
  name
}: {
  projectId: string
  name: string
}): React.JSX.Element {
  const t = useTranslate()
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const { draft, busy, problem, told } = useTellAll(projectId)
  const ask = t('unfold.agents.tellAll', 'Tell every agent in {{name}}', { name })
  return (
    <WordsField
      fieldRef={fieldRef}
      label={ask}
      placeholder={ask}
      value={draft}
      onChange={(words) => writeToAll(projectId, words)}
      onSend={() => void tellEveryAgent(projectId, fieldRef.current)}
      busy={busy}
      sendLabel={t('unfold.agents.tell', 'Tell them')}
      below={
        problem ? (
          <span role="alert" className="text-destructive">
            {problem}
          </span>
        ) : draft.trim() ? (
          t(
            'unfold.agents.tellAllEffect',
            'Everyone at work gets it now. The project keeps it for whoever starts later.'
          )
        ) : told ? (
          <span role="status">
            {told.said ||
              (told.count === 0
                ? t('unfold.agents.toldLater', 'The project keeps it for every agent that starts.')
                : t(
                    'unfold.agents.toldAll',
                    '{{count}} agents have it, and the project keeps it.',
                    {
                      count: told.count,
                      defaultValue_one: '{{count}} agent has it, and the project keeps it.'
                    }
                  ))}
          </span>
        ) : null
      }
    />
  )
}

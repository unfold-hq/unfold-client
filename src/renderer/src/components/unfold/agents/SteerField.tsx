import { useEffect, useRef } from 'react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { SayTo, WorkLook } from '#shared/unfold/unfold-contract'
import { sayToAgent, useAgentWords, writeToAgent } from './agent-words'
import { WordsField } from './WordsField'

type Words = { ask: string; effect: string; done: string }

function wordsFor(say: Exclude<SayTo, ''>, t: Translate): Words {
  switch (say) {
    case 'answer':
      return {
        ask: t('unfold.agents.answerAsk', 'Or answer in your own words'),
        effect: t('unfold.agents.answerEffect', 'The agent goes on with your answer.'),
        done: t('unfold.agents.answerDone', 'The agent has your answer and goes on.')
      }
    case 'correct':
      return {
        ask: t('unfold.agents.steerAsk', 'Steer the agent'),
        effect: t(
          'unfold.agents.steerEffect',
          'The agent stops for a moment and goes on with what you say.'
        ),
        done: t(
          'unfold.agents.steerDone',
          'The agent stops at a safe point and goes on with what you said.'
        )
      }
    case 'later':
      return {
        ask: t('unfold.agents.steerAsk', 'Steer the agent'),
        effect: t('unfold.agents.laterEffect', 'You can say more once the agent goes on.'),
        done: ''
      }
    case 'note':
      return {
        ask: t('unfold.agents.noteAsk', 'Say something to the agent'),
        effect: t('unfold.agents.noteEffect', 'The next agent reads it before it starts.'),
        done: t('unfold.agents.noteDone', 'The next agent reads what you said before it starts.')
      }
    case 'retry':
      return {
        ask: t('unfold.agents.retryAsk', 'Say what should go differently'),
        effect: t('unfold.agents.retryEffect', 'The agents start again with what you say.'),
        done: t('unfold.agents.retryDone', 'The agents start again with what you said.')
      }
    case 'back':
      return {
        ask: t('unfold.agents.backAsk', 'Say what is not right'),
        effect: t('unfold.agents.backEffect', 'It goes back to the agents with what you say.'),
        done: t('unfold.agents.backDone', 'It is back with the agents, with what you said.')
      }
  }
}

/** Talks to the agents of a Work Item, in the way that reaches them as it stands now. */
export function SteerField({
  look,
  takesKeyboard = 0,
  hint = true
}: {
  look: WorkLook
  /** Every new number puts the caret in the field. */
  takesKeyboard?: number
  /** Tells what the words will do. */
  hint?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const { drafts, busy, passedOn, problem } = useAgentWords(look.id)
  const draft = drafts.get(look.question?.id ?? '') ?? ''
  useEffect(() => {
    if (takesKeyboard > 0) {
      fieldRef.current?.focus()
    }
  }, [takesKeyboard])
  const { say } = look
  if (!say) {
    return problem ? (
      <p role="alert" className="px-1.5 text-2xs text-destructive">
        {problem}
      </p>
    ) : null
  }
  const { ask, effect } = wordsFor(say, t)
  const done = passedOn && !look.question ? wordsFor(passedOn, t).done : ''
  return (
    <WordsField
      fieldRef={fieldRef}
      label={t('unfold.agents.fieldLabel', '{{ask}}: {{title}}', { ask, title: look.title })}
      placeholder={ask}
      value={draft}
      onChange={(words) => writeToAgent(look.id, words, look.question?.id)}
      onSend={() => {
        if (say !== 'later') {
          void sayToAgent(look, draft)
        }
      }}
      busy={busy || say === 'later'}
      sendLabel={t('unfold.agents.send', 'Send')}
      below={
        problem ? (
          <span role="alert" className="text-destructive">
            {problem}
          </span>
        ) : hint ? (
          <span role="status">{draft.trim() || say === 'later' ? effect : done || effect}</span>
        ) : null
      }
    />
  )
}

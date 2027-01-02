import { parseQuestionDiagram } from './diagrams/question-diagram'
import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNativeChatQuestionForm } from './use-native-chat-question-form'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { NativeChatQuestionOption } from './NativeChatQuestionOption'
import { CONFIRM_LABEL, NativeChatQuestionConfirmButton } from './NativeChatQuestionConfirmButton'
import {
  NativeChatQuestionCardHeader,
  nativeChatQuestionCardLabel
} from './NativeChatQuestionCardHeader'
import { NativeChatQuestionAnswerField } from './NativeChatQuestionAnswerField'
import { QuestionContextOverlay } from './NativeChatQuestionContextOverlay'
import { NativeChatQuestionAttachmentChips } from './NativeChatQuestionAttachments'
import type { AskAnswerSelection } from '#shared/native-chat/input/questions/native-chat-ask-answer'
import { usePromptCardColumn } from './NativeChatPromptCollapse'
import { useNativeChatPromptCardFocus } from '@/lib/text-input/focus/use-native-chat-prompt-card-focus'
import { useNativeChatQuestionKeys } from './use-native-chat-question-keys'
import { useNativeChatQuestionStepHeight } from './use-native-chat-question-step-height'
import {
  foldNativeChatQuestionOnEscape,
  confirmNativeChatQuestionOnCardEnter,
  nativeChatQuestionFooterClassName,
  nativeChatQuestionSurfaceClassName,
  QuestionFooterBackButtons,
  renderNativeChatQuestion,
  useReclaimQuestionStepFocus,
  type NativeChatQuestionCardProps
} from './NativeChatQuestionCardParts'
import { useNativeChatDockRefit } from '../pane/dock/use-native-chat-dock-fit'
import {
  askAcceptsEmptyAnswer,
  askConfirmAction,
  askQuestionShowsPreviews,
  askConfirmLabel,
  askTypedText,
  askUnansweredRequired,
  toggleAskOption
} from '#shared/native-chat/input/questions/native-chat-ask-card-rules'

// Reserve a non-option index so single-select holds either an option or typed text.
const TYPED_ANSWER = -1

const QuestionDiagramExplorer = lazy(() => import('./diagrams/QuestionDiagramExplorer'))

export function NativeChatQuestionCard({
  prompt,
  isSubmitting = false,
  isCancelling = false,
  onAnswer,
  allowOther = true,
  freeTextInputs,
  onCancel,
  requiresEveryAnswer = false,
  onCollapse,
  shouldFocus = false,
  takesFocusedKeys = false,
  answerInputRef,
  look,
  draft,
  memoryKey,
  savedAnswer,
  joinedAbove = null,
  attachments
}: NativeChatQuestionCardProps): React.JSX.Element {
  const t = useTranslate()
  const column = usePromptCardColumn('px-3 pb-4 sm:px-4')
  const cardRef = useRef<HTMLDivElement>(null)
  const localAnswerRef = useRef<HTMLTextAreaElement>(null)
  const answerRef = answerInputRef ?? localAnswerRef
  const surfaceRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<{ escape: () => boolean; returnToDraft: () => void } | null>(null)
  const clickedStepRef = useRef<number | null>(null)
  const [showBack, setShowBack] = useState(false)
  const blocked = isSubmitting || isCancelling
  // An upload still on its way holds the answer, as it holds a message.
  const waitsOnFiles = attachments?.pending === true
  const { index, setIndex, selections, setSelections, otherText, setOtherText } =
    useNativeChatQuestionForm({ prompt, freeTextInputs, draft, memoryKey, savedAnswer })
  useNativeChatPromptCardFocus(cardRef, shouldFocus, index)
  useNativeChatQuestionStepHeight(surfaceRef, index)
  // Holds a sent answer until the next commit, which carries the caller's own pending state;
  // after it, isSubmitting decides, so a refused, thrown or failed send leaves the card retryable.
  const latchRef = useRef(false)
  const [attempt, setAttempt] = useState(0)
  useLayoutEffect(() => {
    latchRef.current = false
  }, [attempt])
  const noteStepFocus = useReclaimQuestionStepFocus(cardRef, index)
  useNativeChatDockRefit(cardRef, true, [index, attachments?.list(index).length ?? 0])

  const total = prompt.questions.length
  const isLast = index === total - 1
  const q = prompt.questions[index]!
  const questionAllowsOther = Array.isArray(allowOther) ? (allowOther[index] ?? false) : allowOther
  const freeTextInput = freeTextInputs?.[index]
  // Files ride the typed answer, unless the agent checks that text against a type.
  const takesFiles = questionAllowsOther && !freeTextInput?.typedValue
  useLayoutEffect(
    () => attachments?.setQuestion(index, takesFiles),
    [attachments, index, takesFiles]
  )
  const diagram = useMemo(
    () => parseQuestionDiagram(q.question, q.options.length),
    [q.question, q.options.length]
  )
  const showsPreviews = askQuestionShowsPreviews(q)
  // A typed-answer-only step drops the icons, so its question, answer and the composer share one text edge.
  const typedOnly = q.options.length === 0
  const inlineAnswerSubmit =
    (total === 1 || (prompt.replyAsMessage === true && index === 0)) &&
    questionAllowsOther &&
    !typedOnly
  const answerPlaceholder =
    freeTextInput?.placeholder ??
    t('components.native-chat.question.otherPlaceholder', 'Type your answer')
  const acceptsEmpty = (qi: number): boolean =>
    askAcceptsEmptyAnswer(prompt.questions[qi], freeTextInputs?.[qi])
  const typedText = (qi: number): string => askTypedText(otherText[qi] ?? '', freeTextInputs?.[qi])

  // Picking an option deselects typed text without erasing it from the field.
  const typedAnswerChosen = (qi: number): boolean =>
    acceptsEmpty(qi) || ((selections[qi] ?? []).includes(TYPED_ANSWER) && typedText(qi).length > 0)

  const chooseTypedAnswer = (qi: number): void => {
    setSelections((prev) => {
      const cur = prev[qi] ?? []
      if (cur.includes(TYPED_ANSWER)) {
        return prev
      }
      const chosen = prompt.questions[qi]?.multiSelect ? [...cur, TYPED_ANSWER] : [TYPED_ANSWER]
      return prompt.questions.map((_, i) => (i === qi ? chosen : (prev[i] ?? [])))
    })
  }

  const pickedOptions = (qi: number): number[] =>
    (selections[qi] ?? []).filter((choice) => choice !== TYPED_ANSWER)
  const attachedPaths = (qi: number): string[] =>
    (attachments?.list(qi) ?? []).flatMap(({ path }) => (path ? [path] : []))

  const setOther = (qi: number, value: string): void => {
    setOtherText((prev) => {
      const next = [...prev]
      next[qi] = value
      return next
    })
    if (value.trim().length > 0) {
      chooseTypedAnswer(qi)
    }
  }

  // By picked option, not label: a provider may offer a choice whose label is empty.
  // A file alone answers the question, through its typed answer.
  const answeredAt = (qi: number): boolean =>
    pickedOptions(qi).length > 0 || typedAnswerChosen(qi) || attachedPaths(qi).length > 0
  const currentAnswered = answeredAt(index)
  const anyAnswered = prompt.questions.some((_, i) => answeredAt(i))
  // With nothing to dismiss (an item's ask), only a whole answer goes: Submit waits for every step.
  const nothingToSend = !onCancel && isLast && prompt.questions.some((_, i) => !answeredAt(i))
  const waitsForAnswer = q.required === true && !currentAnswered
  const unansweredRequired = askUnansweredRequired(prompt.questions, (i) => answeredAt(i))
  const confirmLabel = askConfirmLabel(
    currentAnswered || waitsForAnswer,
    isLast,
    anyAnswered || nothingToSend,
    unansweredRequired !== -1 && unansweredRequired !== index
  )
  const confirmBlocked = askConfirmAction({ isLast, anyAnswered, waitsForAnswer }) === 'stay'
  // A caller that needs every answer sends Submit to the open step instead of skipping it.
  const canSkipSteps = !nothingToSend && !requiresEveryAnswer && !waitsForAnswer
  const skipAndSubmit = confirmLabel === 'submit' && !currentAnswered && total > 1 && canSkipSteps
  const outlinedConfirm =
    skipAndSubmit || nothingToSend || (requiresEveryAnswer && !currentAnswered)
  const currentTypedAnswerChosen = typedAnswerChosen(index)

  const submitAll = (): void => {
    if (latchRef.current || blocked || waitsOnFiles) {
      return
    }
    const resolved: AskAnswerSelection[] = prompt.questions.map((_, i) => ({
      indices: pickedOptions(i),
      other: typedAnswerChosen(i) ? typedText(i) : '',
      attachments: attachments?.sentPaths(i)
    }))
    const answeredSteps = resolved.map(
      (s, i) => s.indices.length > 0 || !!s.other || !!s.attachments?.length || acceptsEmpty(i)
    )
    // With nothing to dismiss, or a caller that needs every answer, only a whole answer goes, from
    // any confirmation path: an empty step is shown instead.
    const firstEmpty = onCancel && !requiresEveryAnswer ? -1 : answeredSteps.indexOf(false)
    if (firstEmpty !== -1) {
      goTo(firstEmpty)
    } else if (answeredSteps.some(Boolean)) {
      latchRef.current = true
      // Queued before onAnswer, so even a throwing send commits and releases the latch.
      setAttempt((value) => value + 1)
      onAnswer(resolved)
    }
  }

  const advanceOrSubmit = (): void => {
    if (isLast) {
      if (unansweredRequired === -1) {
        submitAll()
      } else {
        goTo(unansweredRequired)
      }
    } else {
      goTo(index + 1)
    }
  }

  const pickOption = (
    optionIndex: number,
    via: 'pointer' | 'digit' | 'enter' = 'pointer'
  ): void => {
    if (blocked) {
      return
    }
    const cur = selections[index] ?? []
    // Focus first, so Enter after any digit acts on the row that digit named.
    if (showsPreviews && via === 'digit') {
      cardRef.current
        ?.querySelectorAll<HTMLButtonElement>('[data-native-chat-question-option]')
        [optionIndex]?.focus()
    }
    // Enter on a chosen single-select row does what the footer says (Next/Submit), never deselects.
    if (cur.includes(optionIndex) && (showsPreviews || (via === 'enter' && !q.multiSelect))) {
      if (via === 'enter') {
        confirm(true)
      }
      return
    }
    const chosen = toggleAskOption(cur, optionIndex, q.multiSelect)
    setSelections(prompt.questions.map((_, i) => (i === index ? chosen : (selections[i] ?? []))))
  }

  // The rest of a double-click must not answer the question its first click advanced to.
  const clickOption = (optionIndex: number, repeatClick: boolean): void => {
    if (repeatClick && clickedStepRef.current !== index) {
      return
    }
    clickedStepRef.current = index
    pickOption(optionIndex)
  }

  const confirm = (fromKeyboard = false): void => {
    if (blocked) {
      return
    }
    const action = askConfirmAction({ isLast, anyAnswered, fromKeyboard, waitsForAnswer })
    if (action === 'proceed') {
      advanceOrSubmit()
    } else if (action === 'cancel') {
      onCancel?.()
    }
  }

  const goTo = (questionIndex: number): void => {
    noteStepFocus()
    setIndex(Math.max(0, Math.min(questionIndex, total - 1)))
  }
  useNativeChatQuestionKeys(
    cardRef,
    isSubmitting ? 'none' : shouldFocus ? 'pane' : takesFocusedKeys ? 'card' : 'none',
    q.options.length,
    pickOption,
    (delta) => {
      const next = index + delta
      if (next < 0 || next >= total) {
        return false
      }
      goTo(next)
      return true
    }
  )
  const answerField = questionAllowsOther ? (
    <NativeChatQuestionAnswerField
      step={index}
      multiline={freeTextInput?.multiline === true}
      singleLine={freeTextInput !== undefined && freeTextInput.multiline !== true}
      compact={typedOnly}
      inline={inlineAnswerSubmit}
      value={otherText[index] ?? ''}
      chosen={currentTypedAnswerChosen}
      disabled={isSubmitting}
      takesFocus={q.options.length === 0}
      placeholder={answerPlaceholder}
      inputRef={answerRef}
      onChange={(value) => setOther(index, value)}
      onPointerChoose={() => {
        if ((otherText[index] ?? '').trim()) {
          chooseTypedAnswer(index)
        }
      }}
      onEnter={() => confirm(true)}
      attach={takesFiles ? attachments : undefined}
    />
  ) : null
  const attachmentChips =
    attachments && takesFiles ? (
      <NativeChatQuestionAttachmentChips
        className={cn(inlineAnswerSubmit ? 'mb-1 basis-full px-2' : 'mx-5 mt-2')}
        files={attachments.list(index)}
        hostEnvironmentId={attachments.hostEnvironmentId}
        onRemove={
          isSubmitting
            ? undefined
            : (id) => {
                attachments.remove(id)
                answerRef.current?.focus({ preventScroll: true })
              }
        }
      />
    ) : null

  return (
    <div
      ref={cardRef}
      data-native-chat-prompt-card-focus={shouldFocus || undefined}
      data-native-chat-question-card
      data-native-chat-question-takes-keys={takesFocusedKeys || undefined}
      data-native-chat-composer-scope={attachments?.dropScope}
      // How many choices its digit keys pick, for a surface that sends other typing elsewhere.
      data-native-chat-question-options={q.options.length}
      role="group"
      aria-label={nativeChatQuestionCardLabel(
        t,
        diagram ? { ...q, question: diagram.title } : q,
        index,
        total
      )}
      tabIndex={-1}
      // The card opens focused but must not look picked or ringed; options draw their own focus.
      className={cn(
        'flex min-h-0 shrink flex-col bg-chat-pane outline-none [[data-native-chat-dock-fit~=dock]_[data-native-chat-dock]_&]:shrink-0',
        look?.frameClassName
      )}
      aria-busy={isSubmitting}
      onKeyDown={(event) => {
        if (!confirmNativeChatQuestionOnCardEnter(event, currentAnswered, () => confirm(true))) {
          foldNativeChatQuestionOnEscape(event, isSubmitting ? undefined : onCollapse, overlayRef)
        }
      }}
    >
      <div className={cn(column, 'flex min-h-0 flex-col')}>
        <div
          className={cn(
            'flex min-h-0 flex-col',
            joinedAbove !== null &&
              'rounded-xl shadow-sm [&_[data-native-chat-joined-card]]:border-question-card-border'
          )}
        >
          {joinedAbove}
          <div
            ref={surfaceRef}
            className={nativeChatQuestionSurfaceClassName(joinedAbove !== null, look)}
          >
            <div
              ref={scrollRef}
              data-native-chat-dock-clip
              data-native-chat-typed-only={typedOnly || undefined}
              className="native-chat-question-card-scroll scrollbar-sleek relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
            >
              <NativeChatQuestionCardHeader
                headerRef={headerRef}
                index={index}
                total={total}
                question={renderNativeChatQuestion(
                  diagram?.title ?? q.question,
                  look?.renderQuestion
                )}
                disabled={isSubmitting}
                cancelDisabled={isCancelling}
                onCollapse={onCollapse}
                onCancel={onCancel}
              />
              {look?.header}
              <div
                data-native-chat-dock-unsqueezed
                className="native-chat-question-card-body flex min-h-0 shrink-0 flex-col overflow-visible"
              >
                {diagram ? (
                  <Suspense fallback={<div className="h-64" />}>
                    <QuestionDiagramExplorer
                      key={`${index}:${q.question}`}
                      diagram={diagram}
                      options={q.options}
                      selected={selections[index] ?? []}
                      disabled={blocked}
                      onPick={pickOption}
                    />
                  </Suspense>
                ) : null}
                {q.options.length > 0 ? (
                  <div
                    // Two choices stay in view to compare before the transcript keeps its larger share.
                    data-native-chat-dock-floor-items={2}
                    className="native-chat-question-card-options min-h-0 shrink-0 overflow-visible px-3 pb-0.5"
                  >
                    <div data-native-chat-dock-content className="flex flex-col gap-0.5">
                      {q.options.map((opt, i) => (
                        <NativeChatQuestionOption
                          key={`${i}:${opt.label}`}
                          badge={i < 9 ? String(i + 1) : undefined}
                          multiSelect={q.multiSelect}
                          label={opt.label}
                          description={opt.description}
                          preview={opt.preview}
                          selected={(selections[index] ?? []).includes(i)}
                          disabled={isSubmitting}
                          onSelect={(repeatClick) => clickOption(i, repeatClick)}
                          onEnter={() => pickOption(i, 'enter')}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
                {!inlineAnswerSubmit ? answerField : null}
                {!inlineAnswerSubmit ? attachmentChips : null}
              </div>
            </div>
            <div
              data-native-chat-dock-pinned
              className={nativeChatQuestionFooterClassName(inlineAnswerSubmit)}
            >
              {inlineAnswerSubmit && attachmentChips}
              {inlineAnswerSubmit && answerField}
              <QuestionFooterBackButtons
                stepBack={!inlineAnswerSubmit && total > 1 ? () => goTo(index - 1) : undefined}
                stepBackDisabled={isSubmitting || index === 0}
                draftBack={showBack ? () => overlayRef.current?.returnToDraft() : undefined}
                disabled={isSubmitting}
                full={inlineAnswerSubmit}
              />
              <NativeChatQuestionConfirmButton
                label={
                  isSubmitting
                    ? t('components.native-chat.question.sending', 'Sending…')
                    : skipAndSubmit
                      ? t('components.native-chat.question.skipAndSubmit', 'Skip and submit')
                      : CONFIRM_LABEL[confirmLabel]()
                }
                tone={confirmLabel === 'skip' ? 'quiet' : outlinedConfirm ? 'outline' : 'primary'}
                disabled={blocked || waitsOnFiles || nothingToSend || confirmBlocked}
                onConfirm={() => confirm()}
              />
            </div>
            <QuestionContextOverlay
              card={{ prompt, stepIndex: index, look, onBack: setShowBack }}
              scrollRef={scrollRef}
              headerRef={headerRef}
              actionsRef={overlayRef}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

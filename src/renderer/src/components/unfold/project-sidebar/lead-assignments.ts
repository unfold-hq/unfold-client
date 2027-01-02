import type { Translate } from '@/i18n/use-translate'
import { agentListStatusNeedsYou } from '#shared/agent-status/presentation/agent-list-status'
import { activityStatusLabel } from '../../activity/threads/activity-thread-presentation'
import type { ThreadLine } from './project-rows'
import { destination, leadStatus, matchTicket } from './lead-session-info'
import {
  job,
  sameDestination,
  type LeadBook,
  type Evidence,
  type Job,
  type Turn
} from './lead-book'
import { assignmentTexts, matchingTitles, topic } from './lead-intent'

export function projectUpdate(
  lines: ThreadLine[],
  t: Translate,
  question: string
): Pick<Turn, 'answer' | 'sources' | 'facts' | 'read'> {
  const sorted = lines
    .filter((l) => !l.snoozed && !l.archived)
    .map((line) => {
      const state = leadStatus(line)
      return {
        line,
        state,
        order: agentListStatusNeedsYou(state)
          ? 0
          : state === 'working' || state === 'monitoring'
            ? 1
            : 2
      }
    })
    .sort(
      (a, b) => a.order - b.order || b.line.thread.latestTimestamp - a.line.thread.latestTimestamp
    )
  const waiting = /\b(?:waiting|need|needs|wacht|aandacht)\b/iu.test(question)
  const visible = sorted.filter(({ order }) => order < 2)
  const noneWaiting = waiting && sorted.length > 0 && sorted[0].order !== 0
  const recent = (visible.length || waiting ? visible : sorted).slice(0, 6)
  const sources = recent.map(({ line, state }) => {
    const text = line.thread.responsePreview?.trim().slice(0, 360)
    const status = activityStatusLabel(state, t)
    return {
      key: line.key,
      title: destination(line, t).label,
      text: text ? `${status} · ${text}` : status,
      at: line.thread.latestTimestamp
    }
  })
  return {
    sources,
    read: sources,
    answer: noneWaiting
      ? t('unfold.leadChats.noneWaiting', 'No chats are marked as waiting for you.')
      : !sources.length
        ? t('unfold.leadChats.empty', 'No chats in this project yet.')
        : visible.length > sources.length
          ? t('unfold.leadChats.first', 'Showing the first {{total}} active chats.', {
              total: sources.length
            })
          : '',
    facts: sources.map(({ text }, index) => ({ index, statement: text, quote: text }))
  }
}

export function assignments(
  question: string,
  lines: ThreadLine[],
  book: LeadBook,
  context: Evidence[],
  t: Translate
): Job[] {
  const texts = assignmentTexts(question)
  if (!texts.length) {
    return []
  }
  const open = lines.filter((l) => !l.archived && !l.snoozed && !l.thread.saved)
  const targets = open.map((l) => destination(l, t))
  return texts.map((text) => {
    const ticket = matchTicket(text, open, t)
    const rules =
      book.rules?.filter(
        (r) => r.phrase.trim() && text.toLowerCase().includes(r.phrase.toLowerCase())
      ) ?? []
    const { exact, related } = matchingTitles(
      text,
      targets.map((d) => d.label)
    )
    const previous = book.jobs.findLast(
      (j) =>
        j.startedHere &&
        typeof j.to !== 'string' &&
        j.subject?.toLowerCase() === topic(text).toLowerCase() &&
        j.state !== 'refused'
    )?.to
    const subject = topic(text)
    let to: Job['to'] = 'here'
    if (ticket) {
      to = ticket.to
    } else if (rules.length) {
      to =
        rules.length === 1 && targets.some((d) => sameDestination(d, rules[0].to))
          ? rules[0].to
          : 'here'
    } else if (
      previous &&
      typeof previous !== 'string' &&
      targets.some((d) => sameDestination(d, previous))
    ) {
      to = [...exact, ...related].every((i) => sameDestination(targets[i], previous))
        ? previous
        : 'here'
    } else if (exact.length === 1 && !related.length) {
      to = targets[exact[0]]
    } else if (
      !exact.length &&
      !related.length &&
      subject.length > 2 &&
      !/@|\b(?:work item|ticket|ploeg|tracker)\b|\b[a-z]+-\d+\b/iu.test(text) &&
      !/^(it|this|that|them|these|what|some|our|previous|last|current|anything|existing|more|een|ook|mijn|everything|something|all|stuff|things|both|dit|dat|alles|hem)$/iu.test(
        subject
      )
    ) {
      to = 'new'
    }
    return { ...job(text, to), subject, context }
  })
}

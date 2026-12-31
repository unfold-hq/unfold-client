import { errorMessage } from '#shared/errors/error-message'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type { PlaneSaid, PlaneTarget } from '#shared/unfold/plane'
import { translate } from '@/i18n/i18n'
import { asideTicket } from '../aside/aside-ticket'
import { askUnfold } from '../connection/unfold-client'
import { readAnswer } from '../connection/use-unfold-answer'
import { follow, tell } from './plane-state'

/** The first news stays readable before the next takes its place. */
const READ_FIRST_MS = 1_800

type Going = { said: PlaneSaid; target: PlaneTarget; team: string }

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function madeText(list: string, picture: boolean, problem: string | undefined): string {
  if (problem) {
    return problem
  }
  return picture
    ? translate('unfold.plane.madeWithPicture', 'In {{list}}, with a picture', { list })
    : translate('unfold.plane.madeIn', 'In {{list}}', { list })
}

/** What somebody said becomes a ticket, and agents start on it when they asked for that. Answers why no ticket was made, or ''. */
export async function sayIt(
  { said, target, team }: Going,
  settle: (problem: string) => Promise<void>
): Promise<void> {
  const { title, text } = asideTicket(said.words)
  const shown = said.picture ? { picture: said.picture } : {}
  const list = target.lists?.find(({ id }) => id === target.list)?.name ?? ''
  let made
  try {
    made = await askUnfold('ticket-make', { source: target.list, title, text, ...shown })
  } catch (error) {
    await settle(errorMessage(error))
    return
  }
  await settle('')
  const ref = { source: made.source, id: made.id }
  const { url } = made
  const ticket = await askUnfold('ticket', ref).catch(() => null)
  const name = ticket?.identifier ?? ''
  tell({
    key: createNonSecureContextUuid(),
    title: name
      ? translate('unfold.plane.made', '{{ticket}} made', { ticket: name })
      : translate('unfold.plane.madeOne', 'Ticket made'),
    text: madeText(list, said.picture !== null, made.problem),
    stays: Boolean(made.problem),
    url
  })
  void readAnswer('project-tickets', { id: target.project }).catch(() => undefined)
  if (!said.start) {
    return
  }
  const firstNewsRead = pause(READ_FIRST_MS)
  try {
    const { workItemId, said: told } = await askUnfold('ticket-give', {
      ...ref,
      project: target.project,
      team,
      revision: ticket?.revision ?? '',
      doneWhen: '',
      ...shown
    })
    await firstNewsRead
    if (workItemId) {
      follow({ id: workItemId, name: name || title, title })
    }
    tell({
      key: createNonSecureContextUuid(),
      title: translate('unfold.plane.works', 'Agents work on it'),
      text: told,
      stays: false,
      url
    })
  } catch (error) {
    await firstNewsRead
    tell({
      key: createNonSecureContextUuid(),
      title: translate('unfold.plane.notStarted', 'The ticket is there, but no agent started'),
      text: errorMessage(error),
      stays: true,
      url
    })
  }
}

import { capacity, packet, ready, type Access, type Job, type LeadBook } from './lead-book'

export function schedule(book: LeadBook) {
  const selected = book.jobs
    .filter((j) => j.selected && j.state === 'draft' && typeof j.to !== 'string')
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity))
  let simulated = book
  return selected.map((row) => {
    const costs = capacity(simulated, row)
    const admitted =
      !row.context.some(
        (c) => c.note && book.notes.find((n) => n.id === c.note)?.versions.length !== c.revision
      ) && ready(simulated, row)
    if (admitted) {
      simulated = {
        ...simulated,
        jobs: simulated.jobs.map((j) =>
          j.id === row.id ? { ...j, state: 'uncertain', sentAt: 1 } : j
        )
      }
    }
    return { row, admitted, ...costs }
  })
}

export function requiredTools(row: Job) {
  return [
    ...new Set(
      (row.tools ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ]
}

export function missingTools(row: Job, tools: string[]) {
  const missing = requiredTools(row).filter((name) => !tools.includes(name))
  if (
    row.browser &&
    !tools.some((name) =>
      /(?:^|[.:_-])(?:browser_navigate|playwright_navigate|navigate_page)$/iu.test(name)
    )
  ) {
    missing.push('browser_navigate')
  }
  return missing
}
export function accessChanges(expected: Access, actual: Access) {
  const delta = [
    ...expected.modes.filter((x) => !actual.modes.includes(x)),
    ...actual.modes.filter((x) => !expected.modes.includes(x))
  ]
  return [
    ...(expected.epoch === actual.epoch ? [] : ['session']),
    ...(expected.folder === actual.folder ? [] : [expected.folder]),
    ...delta,
    ...expected.tools.filter((x) => !actual.tools.includes(x))
  ]
}
export function missingLines(row: Job, text: string) {
  if (text === packet(row)) {
    return []
  }
  const lines = text.split('\n')
  const missing = packet(row)
    .split('\n')
    .filter((line) => {
      if (!line) {
        return false
      }
      const index = lines.indexOf(line)
      if (index === -1) {
        return true
      }
      lines.splice(index, 1)
      return false
    })
  return missing.length ? missing : ['≠']
}

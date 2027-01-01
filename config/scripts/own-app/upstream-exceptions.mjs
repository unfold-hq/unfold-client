import groups from './upstream-exceptions.json' with { type: 'json' }

export function filterUpstreamExceptions(unused, files, rules = groups) {
  const remaining = new Map(files)
  const unread = new Set(unused.map(({ file, name }) => `${file}#${name}`))
  const stale = []
  for (const { state, reason, files: paths, exports } of rules) {
    if (!['reserved', 'disabled'].includes(state) || !reason.trim()) {
      throw new Error('Every Unfold exception needs a state and a reason.')
    }
    for (const file of paths) {
      if (!remaining.delete(file)) {
        stale.push(file)
      }
    }
    for (const [file, names] of Object.entries(exports)) {
      for (const name of names) {
        const key = `${file}#${name}`
        if (!unread.delete(key)) {
          stale.push(key)
        }
      }
    }
  }
  if (stale.length) {
    throw new Error(
      `Remove stale or duplicate entries from upstream-exceptions.json: ${stale.join(', ')}`
    )
  }
  return {
    files: remaining,
    unused: unused.filter(({ file, name }) => unread.has(`${file}#${name}`))
  }
}

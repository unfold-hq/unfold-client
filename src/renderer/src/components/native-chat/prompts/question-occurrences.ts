export function occurrenceEntries<T>(
  items: readonly T[],
  labelOf: (item: T) => string
): { key: string; item: T }[] {
  const seen = new Map<string, number>()
  return items.map((item) => {
    const label = labelOf(item)
    const count = seen.get(label) ?? 0
    seen.set(label, count + 1)
    return { key: `${count}:${label}`, item }
  })
}

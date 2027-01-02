export function directRequest<T>(question: string, targets: { line: T; title: string }[]) {
  const command =
    /^(?:send to|tell|ask|stuur naar|vraag aan|geef aan)\s+([^:\n]+):\s*([\s\S]+)$/iu.exec(question)
  if (!command || !command[2].trim()) {
    return
  }
  const name = command[1].trim().toLowerCase()
  const found = targets.filter(({ title }) => title.trim().toLowerCase() === name)
  if (found.length === 1) {
    return { line: found[0].line, prompt: command[2].trim(), name }
  }
  return { line: undefined, prompt: command[2].trim(), name }
}

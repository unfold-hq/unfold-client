export type TourStep = { node: string; caption: string; option?: number }

export type QuestionDiagram = {
  title: string
  language: 'likec4' | 'mermaid'
  source: string
  steps: TourStep[]
}

function readSteps(text: string, count: number): TourStep[] | null {
  try {
    const value: unknown = JSON.parse(text)
    if (!Array.isArray(value) || value.length > 64) {
      return null
    }
    const steps: TourStep[] = []
    const bindings = new Map<string, number>()
    for (const step of value) {
      if (
        !step ||
        typeof step.node !== 'string' ||
        !step.node ||
        typeof step.caption !== 'string'
      ) {
        return null
      }
      const { node, caption, option } = step
      if (option !== undefined) {
        if (!Number.isInteger(option) || option < 1 || option > count) {
          return null
        }
        if (bindings.has(node) && bindings.get(node) !== option) {
          return null
        }
        bindings.set(node, option)
      }
      steps.push({ node, caption, option })
    }
    return steps
  } catch {
    return null
  }
}

export function parseQuestionDiagram(text: string, optionCount: number): QuestionDiagram | null {
  if (text.length > 32768 || !text.includes('```')) {
    return null
  }
  const lines = text.split(/\r?\n/)
  const body: string[] = []
  let diagram: Pick<QuestionDiagram, 'language' | 'source'> | undefined
  let steps: TourStep[] | null = null
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const kind = /^ {0,3}```(mermaid|likec4|question-tour)\s*$/i.exec(line)?.[1]?.toLowerCase()
    if (!kind) {
      if (/^ {0,3}(?:```|~~~)/.test(line)) {
        return null
      }
      body.push(line)
      continue
    }
    const start = ++i
    while (i < lines.length && !/^ {0,3}```\s*$/.test(lines[i]!)) {
      i++
    }
    if (i === lines.length) {
      return null
    }
    const source = lines.slice(start, i).join('\n').trim()
    if (!source) {
      return null
    }
    if (kind === 'question-tour') {
      if (steps) {
        return null
      }
      steps = readSteps(source, optionCount)
      if (!steps) {
        return null
      }
    } else {
      if (diagram) {
        return null
      }
      diagram = { language: kind === 'mermaid' ? 'mermaid' : 'likec4', source }
    }
  }
  return diagram ? { ...diagram, title: body.join('\n').trim(), steps: steps ?? [] } : null
}

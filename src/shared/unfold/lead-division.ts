import type { LeadPart } from './project-consultation'

export function conditionOf(text: string) {
  const match =
    /\b(?:not|never|unless|until|only|except|without|before|after|if|wait|stop|hold|pending|once|provided|don['’]t|niet|geen|nooit|tenzij|totdat|alleen|pas|behalve|zonder|voordat|nadat|als|wacht|mits|zolang|eerst|na|zodra|afhankelijk|akkoord|goedkeuring|onder voorbehoud)\b/iu.exec(
      text
    )
  return match ? text.slice(match.index).trimEnd() : undefined
}
export function conditional(text: string) {
  return !!conditionOf(text)
}

export function validDivision(question: string, parts: LeadPart[], count: number) {
  if (conditional(question)) {
    return false
  }
  let rest = question.trim()
  for (const { text, to } of parts) {
    if (
      !text ||
      text.startsWith('/') ||
      !rest.startsWith(text) ||
      (typeof to === 'number' && (to < 0 || to >= count))
    ) {
      return false
    }
    rest = rest.slice(text.length)
    if (rest && (!/^\s/u.test(rest) || (!/[.!?]$/u.test(text) && !/^[ \t]*\r?\n/u.test(rest)))) {
      return false
    }
    rest = rest.trimStart()
  }
  return !rest
}

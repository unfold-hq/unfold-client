import { conditional } from '#shared/unfold/lead-division'

const action =
  /^(?:(?:please|let['’]s|kun je|wil je)\s+)?(?:(?:completely|fully|carefully|thoroughly|even)\s+)*(?:go over|review|improve|fix|implement|update|configure|build|create|add|write|compare|refactor|test|investigate|audit|check|upgrade|replace|rewrite|onderzoek|controleer|verbeter|vergelijk|bouw|maak|implementeer|herschrijf|repareer|werk aan|pas aan)\s+/iu
const discuss =
  /[?]|(?:^|\s)(?:\/\S|>)|["“”]|(?:^|\s)\x60|\b(?:maybe|perhaps|idea|consider|imagine|example|discuss|brainstorm|could|would|should|might|what if|how|why|whether|when|who|where|couldn['’]t|shouldn['’]t|let me|later on|no|avoid|skip|pause|except|or|later|plan|draft|suggest|propose|pretend|instead|approval|cost|estimate|cancel|permission|proceed|feedback|discussion|planning|just|first|then|send to|managed|deploy|publish|merge|delete|misschien|voorstel|voorbeeld|idee|zou|stel|bedenk|bespreek|daarna|verwijder|publiceer)\b/iu
const same =
  /(?:[.!]\s+|\n+)(?:(?:do\s+)?(?:the\s+)?same\s+for|(?:doe\s+)?hetzelfde\s+voor)\s+([\p{L}\d_@.-]+(?:\s+[\p{L}\d_-]+){0,3})[.!]?$/iu

export function topic(text: string) {
  const clean = text.replace(action, '').replace(/^(?:the |our |my |de |het |onze |mijn )/iu, '')
  const subject = clean.replace(
    /^.*?\b(?:implementation of|implementatie van|setup for|config for)\s+/iu,
    ''
  )
  const phrase = subject
    .split(
      /[.!](?:\s|$)|\n|[,;]|\s+(?:and|in|for|against|on|with|using|the|of|en|op|van|met|voor|bij)\s+/iu,
      1
    )[0]
    .trim()
  const words = phrase.split(/\s+/u)
  while (words.length > 1 && common.has(words.at(-1)!.toLowerCase())) {
    words.pop()
  }
  return words.slice(0, 4).join(' ')
}

export function assignmentTexts(input: string) {
  const text = input.trim()
  if (
    /^(?:please |let['’]s )?(?:update me|update us|check in|check on|review (?:my |the )?(?:idea|request|prompt)|maak een overzicht)\b/iu.test(
      text
    )
  ) {
    return []
  }
  if (!action.test(text) || conditional(text) || discuss.test(text) || text.length > 2000) {
    return []
  }
  const repeat = same.exec(text)
  if (repeat) {
    const first = text.slice(0, repeat.index + 1).trim()
    const subject = topic(first)
    const other = repeat[1].replace(/\.$/u, '')
    const at = first.toLowerCase().indexOf(subject.toLowerCase(), first.match(action)?.[0].length)
    if (
      !subject ||
      !other ||
      at === -1 ||
      /\b(?:and|or|en|of)\b/iu.test(other) ||
      first.toLowerCase().lastIndexOf(subject.toLowerCase()) !== at
    ) {
      return []
    }
    const second = first.slice(0, at) + other + first.slice(at + subject.length)
    return [first, second]
  }
  if (/\b(?:same for|hetzelfde voor)\b/iu.test(text)) {
    return []
  }
  const parts = text.split(/(?<=[.!])\s+|\n+/u).filter(Boolean)
  if (parts.length > 6) {
    return []
  }
  if (
    parts.length > 1 &&
    parts.every((p) => action.test(p)) &&
    !parts.some((p) => /\b(?:it|them|that|this|these|those|dit|dat|deze)\b/iu.test(p))
  ) {
    return parts
  }
  return [text]
}

const tokens = (s: string) => s.toLowerCase().match(/[\p{L}\d]+/gu) ?? []
const common = new Set(
  'a an the our my this that it your for in with on from and of to all new app project de het een dit dat en van voor met op mijn onze alle setup config configuration profiles shared settings integration tests check implementation'.split(
    ' '
  )
)
export function matchingTitles(text: string, titles: string[]) {
  const clean = (s: string) =>
    tokens(s.replace(action, ''))
      .map((w) => (w === 'releases' ? 'release' : w))
      .filter((w) => !common.has(w))
  const subject = clean(topic(text))
  const words = clean(text)
  const exact: number[] = [],
    related: number[] = []
  titles.forEach((title, i) => {
    const terms = clean(title)
    if (!terms.length) {
      return
    }
    if (terms.every((w) => words.includes(w)) && subject.some((w) => terms.includes(w))) {
      exact.push(i)
    } else if (terms.some((w) => w.length >= 3 && subject.includes(w))) {
      related.push(i)
    }
  })
  return { exact, related }
}

export function statusQuestion(text: string) {
  return /^(?:(?:please |can you |could you |give me |show me |what['’]s |what is |what |a |an |the |complete |project |welke |geef me |wat |de |een |volledige |onze )*)(?:sitrep|status(?: update)?|overview|update|progress|waiting (?:on|for) me|needs my attention|needs me|do you need from me|changed(?: recently)?|are you working on|is er veranderd|wacht op mij|heeft mijn aandacht nodig|overzicht|stand van zaken|ben je aan het doen|ben je nog mee bezig)[.?!]*$/iu.test(
    text
  )
}

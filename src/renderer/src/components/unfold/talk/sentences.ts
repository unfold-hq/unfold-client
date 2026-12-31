export type Sentence = { text: string; start: number; end: number }

const ENDS = /[.!?…。！？]["'”’)\]]*$/
const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })

/** The sentences in what somebody said, each without the space around it. A line of its own is one too. */
export function sentencesOf(words: string): readonly Sentence[] {
  return [...segmenter.segment(words)].flatMap(({ segment, index }) => {
    const found: Sentence[] = []
    let at = index
    for (const line of segment.split('\n')) {
      const text = line.trim()
      if (/[\p{L}\p{N}]/u.test(text)) {
        const start = at + line.indexOf(text)
        found.push({ text, start, end: start + text.length })
      }
      at += line.length + 1
    }
    return found
  })
}

/** The sentences with the space before each, so that together they are the words up to the last sentence. */
export const partsOf = (words: string): readonly (Sentence & { gap: string })[] =>
  sentencesOf(words).map((sentence, index, all) => ({
    ...sentence,
    gap: words.slice(all[index - 1]?.end ?? 0, sentence.start)
  }))

/** Nothing more of the last sentence is to come, as far as its end tells. */
export const isEnded = (words: string): boolean =>
  /\n\s*$/.test(words) || ENDS.test(words.trimEnd())

/** The words without some sentences, and without the space they leave. */
export function wordsWithout(words: string, gone: ReadonlySet<string>): string {
  let kept = ''
  let at = 0
  for (const { text, start, end } of sentencesOf(words)) {
    if (gone.has(text)) {
      kept += words.slice(at, start)
      at = end
    }
  }
  return (kept + words.slice(at))
    .replace(/[^\S\n]{2,}/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\s+/, '')
}

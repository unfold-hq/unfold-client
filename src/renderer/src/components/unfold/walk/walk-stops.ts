import { diffWordsWithSpace } from 'diff'
import type {
  ChangedFile,
  ChangeLine,
  ChangePlace,
  LookHere,
  WorkChange
} from '#shared/unfold/unfold-contract'

/** Where the walk halts: one changed place, with the imports of its file that changed above it. */
export type WalkStop = {
  id: string
  file: ChangedFile
  places: readonly ChangePlace[]
  place: ChangePlace
  look: LookHere | null
}

export type MarkedPart = { text: string; marked: boolean }
type MarkedText = ChangeLine & { parts: readonly MarkedPart[] }
/** `number` is the line in the file as it is now; one that went away has the number of what stands there. */
export type MarkedLine = MarkedText & { key: string; number: number }

const IMPORTS =
  /^\s*(?:import\b|export .* from\b|from\b|use\b|using\b|#include\b|require\b|\}? ?from\b)/
/** Below this part of two lines that stayed, marks on the words tell nothing. */
const ALIKE = 0.45

const changedLines = ({ lines }: ChangePlace): ChangeLine[] =>
  lines.filter(({ kind, text }) => kind !== 'around' && text.trim())

const onlyImports = (place: ChangePlace): boolean =>
  changedLines(place).every(({ text }) => IMPORTS.test(text))

export function stopsOf({ files, places, look }: WorkChange): WalkStop[] {
  return files.flatMap((file) => {
    const own = places.filter(({ path }) => path === file.path)
    const worth = own.filter((place) => !onlyImports(place))
    const halts = worth.length > 0 ? worth : own.slice(-1)
    const imports = own.filter((place) => !halts.includes(place))
    return halts.map((place, index) => ({
      id: place.id,
      file,
      places: index === 0 ? [...imports, place] : [place],
      place,
      look: index === 0 ? (look.find(({ paths }) => paths.includes(file.path)) ?? null) : null
    }))
  })
}

const whole = (line: ChangeLine): MarkedText => ({
  ...line,
  parts: [{ text: line.text, marked: false }]
})

function pair(was: ChangeLine, is: ChangeLine): [MarkedText, MarkedText] {
  const words = diffWordsWithSpace(was.text, is.text)
  const stayed = words
    .filter(({ added, removed }) => !added && !removed)
    .reduce((sum, { value }) => sum + value.trim().length, 0)
  if (stayed < ALIKE * Math.max(was.text.trim().length, is.text.trim().length)) {
    return [whole(was), whole(is)]
  }
  const side = (
    line: ChangeLine,
    other: 'added' | 'removed',
    own: 'added' | 'removed'
  ): MarkedText => ({
    ...line,
    parts: words
      .filter((word) => !word[other])
      .map((word) => ({ text: word.value, marked: word[own] === true }))
  })
  return [side(was, 'added', 'removed'), side(is, 'removed', 'added')]
}

function markedWords(lines: readonly ChangeLine[]): MarkedText[] {
  const marked: MarkedText[] = []
  let index = 0
  while (index < lines.length) {
    const from = index
    while (lines[index]?.kind === 'was') {
      index += 1
    }
    const between = index
    while (lines[index]?.kind === 'is') {
      index += 1
    }
    const was = lines.slice(from, between)
    const is = lines.slice(between, index)
    if (was.length > 0 && was.length === is.length) {
      const pairs = was.map((line, at) => pair(line, is[at] ?? line))
      marked.push(...pairs.map(([before]) => before), ...pairs.map(([, after]) => after))
    } else {
      marked.push(...[...was, ...is].map(whole))
    }
    const around = lines[index]
    if (around?.kind === 'around') {
      marked.push(whole(around))
      index += 1
    }
  }
  return marked
}

/** The lines of a place, numbered, with the words marked that changed inside a line. */
export function markedLines({ id, at, lines }: ChangePlace): MarkedLine[] {
  let number = at
  return markedWords(lines).map((line, index) => {
    const numbered = { ...line, key: `${id} ${index}`, number }
    number += line.kind === 'was' ? 0 : 1
    return numbered
  })
}

export const nameOf = (path: string): string => path.split('/').at(-1) ?? path
export const folderOf = (path: string): string => path.split('/').slice(0, -1).join('/')

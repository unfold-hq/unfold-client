const LONGEST_TITLE = 90
const SHORTEST_PART = 20
const ENDS = [/[.!?](?=\s)/g, /[,;:](?=\s)/g]
const LIST_OR_HEADING = /^(?:[-*+>]|#{1,6}|\d+[.)])\s+/

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** The first sentence, or else the first part of it, when that is a title by itself. If not, as many whole words as fit. */
function shortened(line: string): string {
  const room = line.slice(0, LONGEST_TITLE)
  for (const end of ENDS) {
    const at = [...room.matchAll(end)].find(({ index }) => index >= SHORTEST_PART)?.index
    if (at) {
      return room.slice(0, room[at] === '?' || room[at] === '!' ? at + 1 : at)
    }
  }
  const at = room.lastIndexOf(' ')
  return `${room.slice(0, at > SHORTEST_PART ? at : LONGEST_TITLE)}…`
}

/** What a user typed on the side as a ticket: the first line names it, and the text holds what the title leaves out. */
export function asideTicket(words: string): { title: string; text: string } {
  const [first = '', ...rest] = words.trim().split('\n')
  const line = first.replace(LIST_OR_HEADING, '').trim() || first.trim()
  if (line.length > LONGEST_TITLE) {
    return { title: capital(shortened(line)), text: words.trim() }
  }
  return { title: capital(line.replace(/(?<![.])\.$/, '')), text: rest.join('\n').trim() }
}

import { formatBrowserAnnotationsAsMarkdown } from '#shared/browser/annotations/browser-annotation-output'
import type { BrowserGrabPayload } from '#shared/browser/element-grab/browser-grab-types'

/** The agent's instructions are English like its other ones; the person's words lead them as they are. */
export function wordsAboutElement(words: string, payload: BrowserGrabPayload): string {
  const about = formatBrowserAnnotationsAsMarkdown([
    {
      id: 'pointed',
      browserPageId: '',
      comment: words,
      intent: 'change',
      priority: 'important',
      createdAt: payload.page.capturedAt,
      payload: { ...payload, screenshot: null }
    }
  ])
  return `${words}

I pointed at one element of the running app. Change it in the code of this folder now.

- Make only this change. Leave everything else as it is, and don't commit.
- I look at the page while you work, so don't make a plan first and don't start a server or a browser.
- When my words can mean two things, take the most likely one and say in one line which.
- Close with one short line on what is different now, in the language of my words.

${about}`
}

export const wordsToUndo = (
  words: string,
  files: readonly string[]
): string => `Undo one earlier change and keep everything that came after it. Don't commit.

What I asked for then: ${words}

Files it changed: ${files.join(', ')}

Close with one short line on what is different now, in the language of my words.`

export const wordsToTry = (
  address: string,
  asked: readonly string[]
): string => `Try out what I changed in the running app at ${address}:

${asked.map((words) => `- ${words}`).join('\n')}

Use the page the way a visitor would, with the browser tools you have. Without those, run the tests that cover this code, and add one where none does. Fix nothing yet and don't commit.

Close with one short sentence per change, without a list: what you did, and whether it works. Write in the language of my words.`

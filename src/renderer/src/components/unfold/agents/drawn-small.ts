import { useEffect, type RefObject } from 'react'

/** The smallest a terminal is drawn and still read: the start of its lines, rather than all of them. */
const READABLE = 0.6
const MARGIN_PX = 8
const PROMPT_END = '--prompt-end'

/** Draws a workbench of its own size in a small place: from the top, and further down once its prompt is there. */
export function drawnSmall({ width, height }: { width: number; height: number }, whole: boolean) {
  const scale = `max(100cqw / ${width}px, ${whole ? 0 : READABLE})`
  const fromTheTop = `100cqh - ${height}px * ${scale} - ${MARGIN_PX}px`
  const withThePrompt = `(var(${PROMPT_END}, 0px) - ${height}px) * ${scale} + ${MARGIN_PX}px`
  return { width, height, scale, bottom: `max(${fromTheTop}, ${withThePrompt})` }
}

/** Keeps track of where the prompt of the terminal in front is, for drawnSmall. */
export function usePromptEnd(
  workbench: RefObject<HTMLElement | null>,
  height: number | undefined,
  frontTabId: string | undefined
): void {
  useEffect(() => {
    const box = workbench.current
    const prompt = [...(box?.querySelectorAll<HTMLElement>('.xterm-helper-textarea') ?? [])].find(
      (field) => field.checkVisibility()
    )
    if (!box || !height || !prompt) {
      return
    }
    const measure = (): void => {
      const { top, height: drawnHeight } = box.getBoundingClientRect()
      const end = ((prompt.getBoundingClientRect().bottom - top) * height) / drawnHeight
      box.style.setProperty(PROMPT_END, `${Math.round(end)}px`)
    }
    measure()
    const watcher = new MutationObserver(measure)
    watcher.observe(prompt, { attributeFilter: ['style'] })
    return () => {
      watcher.disconnect()
      box.style.removeProperty(PROMPT_END)
    }
  }, [workbench, height, frontTabId])
}

import '@/assets/renderer.css'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { PlanePresentation, PlaneShot } from '#shared/unfold/plane'
import { usePresentation } from './plane-host'
import { ShownPlace } from './ShownPlace'
import { withRing } from './with-ring'

function Choice({
  label,
  value,
  options,
  onChoose
}: {
  label: string
  value: string
  options: readonly { id: string; name: string }[]
  onChoose: (id: string) => void
}): React.JSX.Element | null {
  return options.length > 1 ? (
    <Select value={value} onValueChange={onChoose}>
      <SelectTrigger size="xs" aria-label={label} className="min-w-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(({ id, name }) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ) : null
}

/** Asks what is wrong at the place the plane was let go on, and where that goes. */
function Asking({
  presentation: { target, words },
  shot
}: {
  presentation: PlanePresentation
  shot: PlaneShot
}): React.JSX.Element {
  const field = useId()
  const card = useRef<HTMLDivElement>(null)
  const start = useRef<HTMLButtonElement>(null)
  const [said, setSaid] = useState('')
  const [withPicture, setWithPicture] = useState(true)
  const [problem, setProblem] = useState('')
  const canMake = target.list !== '' && said.trim() !== ''
  useLayoutEffect(() => {
    const element = card.current
    if (!element) {
      return
    }
    const fit = (): void =>
      void window.planeHost.fit(Math.ceil(element.getBoundingClientRect().height))
    // A window that was never shown draws no frames, and an observer waits for one.
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => window.planeHost.onProblem(setProblem), [])

  const say = async (agents: boolean): Promise<void> => {
    if (!canMake) {
      return
    }
    setProblem('')
    const box = start.current?.getBoundingClientRect()
    const picture = withPicture && shot.picture ? await withRing(shot.picture) : null
    await window.planeHost.say(
      { words: said.trim(), picture, start: agents },
      { x: (box?.x ?? 0) + 18, y: (box?.y ?? 0) + 14 }
    )
  }
  return (
    <div
      ref={card}
      data-plane-card=""
      className="flex flex-col gap-3 rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-floating"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          void window.planeHost.neverMind()
        }
      }}
    >
      <ShownPlace shot={shot} along={withPicture} onChange={setWithPicture} words={words} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={field} className="text-sm font-medium">
          {words.ask}
        </label>
        <Textarea
          id={field}
          autoFocus
          rows={3}
          value={said}
          placeholder={words.hint}
          className="max-h-40 resize-none"
          onChange={(event) => setSaid(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              void say(target.canStart)
            }
          }}
        />
      </div>
      {problem ? (
        <p role="alert" className="text-xs text-destructive">
          {problem}
        </p>
      ) : null}
      <div className="flex items-center gap-1.5">
        <Button
          ref={start}
          size="sm"
          disabled={!canMake || !target.canStart}
          onClick={() => void say(true)}
        >
          <Send />
          {words.start}
        </Button>
        <Button size="sm" variant="outline" disabled={!canMake} onClick={() => void say(false)}>
          {words.onlyTicket}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="ms-auto"
          onClick={() => void window.planeHost.neverMind()}
        >
          {words.neverMind}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Choice
          label={words.project}
          value={target.project}
          options={target.projects}
          onChoose={(id) => void window.planeHost.choose('project', id)}
        />
        <Choice
          label={words.list}
          value={target.list}
          options={target.lists ?? []}
          onChoose={(id) => void window.planeHost.choose('list', id)}
        />
      </div>
      {target.note ? <p className="text-2xs text-muted-foreground">{target.note}</p> : null}
    </div>
  )
}

export function PlaneCard(): React.JSX.Element | null {
  const presentation = usePresentation()
  const [shot, setShot] = useState<PlaneShot | null>(null)
  useEffect(() => {
    void window.planeHost.getShot().then(setShot)
  }, [])
  return presentation && shot ? <Asking presentation={presentation} shot={shot} /> : null
}

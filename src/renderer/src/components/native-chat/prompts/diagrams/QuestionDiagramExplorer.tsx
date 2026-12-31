import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Maximize2, Minus, Pause, Play, Plus, Scan } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import MermaidBlock from '@/components/editor/diagrams/MermaidBlock'
import { LikeC4Question, useLikeC4Views } from './LikeC4Question'
import type { QuestionDiagram, TourStep } from './question-diagram'
import { occurrenceEntries } from '../question-occurrences'
import './question-diagram.css'

type Props = {
  diagram: QuestionDiagram
  options: { label: string; description?: string }[]
  selected: number[]
  disabled: boolean
  onPick: (index: number) => void
}

const nodeSelector = '.pele-node[data-id], [data-question-model-node][data-id]'
const emptySteps: TourStep[] = []

function useQuestionDiagram({ diagram, options, selected, disabled, onPick }: Props) {
  const views = useLikeC4Views(diagram.language === 'likec4' ? diagram.source : null)
  const [viewId, setViewId] = useState('')
  const view =
    views?.find((item) => item.id === viewId) ??
    views?.find((item) => item.id !== 'index') ??
    views?.[0]
  const [expanded, setExpanded] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [position, setPosition] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [automatic, setAutomatic] = useState<TourStep[]>(emptySteps)
  const [drawing, setDrawing] = useState(0)
  const viewport = useRef<HTMLDivElement>(null)
  const steps = diagram.steps.length ? diagram.steps : automatic
  const current = steps[position]
  const collect = useCallback(() => {
    setDrawing((revision) => revision + 1)
    if (diagram.steps.length) {
      return
    }
    const nodes = viewport.current?.querySelectorAll<SVGElement>(nodeSelector)
    if (!nodes?.length) {
      return
    }
    const next = Array.from(nodes, (element) => {
      const node = element.dataset.id!
      const match = /^option([1-9]\d*)$/.exec(node)
      const option = match ? Number(match[1]) : 0
      return {
        node,
        caption: element.textContent?.trim() || node,
        option: option && option <= options.length ? option : undefined
      }
    })
    setAutomatic(next)
  }, [diagram.steps.length, options.length])
  useLayoutEffect(() => {
    if (view || viewport.current?.querySelector('.pele-node')) {
      collect()
    }
  }, [view, collect, expanded])
  useLayoutEffect(() => {
    const nodes = viewport.current?.querySelectorAll<SVGElement>(nodeSelector)
    if (!nodes) {
      return
    }
    const bindings = new Map(
      steps.filter((step) => step.option !== undefined).map((step) => [step.node, step.option!])
    )
    for (const element of nodes) {
      const id = element.dataset.id
      const binding = bindings.get(id ?? '')
      element.toggleAttribute('data-tour-current', current?.node === id)
      element.toggleAttribute('data-tour-selected', !!binding && selected.includes(binding - 1))
    }
  }, [steps, current, selected, expanded, view, drawing])
  useLayoutEffect(() => {
    const canvas = viewport.current
    if (!canvas || zoom <= 1 || !current) {
      return
    }
    const node = canvas.querySelector('[data-tour-current]')
    if (!node) {
      return
    }
    const bounds = canvas.getBoundingClientRect()
    const target = node.getBoundingClientRect()
    canvas.scrollBy(
      target.left + target.width / 2 - bounds.left - bounds.width / 2,
      target.top + target.height / 2 - bounds.top - bounds.height / 2
    )
  }, [current, expanded, zoom, drawing])

  useEffect(() => {
    if (!playing) {
      return
    }
    const timer = setTimeout(() => {
      if (position + 1 < steps.length) {
        setPosition(position + 1)
      } else {
        setPlaying(false)
      }
    }, 3500)
    const stop = (): void => {
      if (document.hidden) {
        setPlaying(false)
      }
    }
    document.addEventListener('visibilitychange', stop)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [playing, position, steps.length])
  function seek(index: number): void {
    setPlaying(false)
    setPosition(index)
  }
  function pick(index: number): void {
    if (disabled) {
      return
    }
    setPlaying(false)
    onPick(index)
  }
  function changeZoom(next: number): void {
    const el = viewport.current
    if (el && !current) {
      const ratio = next / zoom
      const left = (el.scrollLeft + el.clientWidth / 2) * ratio - el.clientWidth / 2
      const top = (el.scrollTop + el.clientHeight / 2) * ratio - el.clientHeight / 2
      requestAnimationFrame(() => el.scrollTo(left, top))
    }
    setZoom(next)
  }

  function changeView(id: string): void {
    setViewId(id)
    setAutomatic(emptySteps)
    seek(0)
    setZoom(1)
  }
  return {
    views,
    view,
    expanded,
    setExpanded,
    zoom,
    changeZoom,
    position,
    playing,
    setPlaying,
    setPosition,
    viewport,
    steps,
    current,
    collect,
    seek,
    pick,
    changeView
  }
}
type Controller = ReturnType<typeof useQuestionDiagram>

function DiagramViewport({
  diagram,
  controller
}: {
  diagram: QuestionDiagram
  controller: Controller
}): React.JSX.Element {
  const { viewport, expanded, zoom, steps, seek, pick, collect, view, views } = controller
  const t = useTranslate()
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const dragged = useRef(false)
  return (
    <div
      ref={viewport}
      data-question-diagram
      tabIndex={0}
      role="group"
      aria-label={t('components.native-chat.diagram.view', 'Diagram view')}
      className={expanded ? 'scrollbar-sleek h-[55dvh]' : 'scrollbar-sleek h-64'}
      data-zoomed={zoom > 1 || undefined}
      onPointerDown={(event) => {
        dragged.current = false
        const el = event.currentTarget
        if (zoom > 1 && event.button === 0 && event.pointerType !== 'touch') {
          drag.current = {
            x: event.clientX,
            y: event.clientY,
            left: el.scrollLeft,
            top: el.scrollTop
          }
        }
      }}
      onPointerMove={(event) => {
        const start = drag.current
        if (!start || !event.buttons) {
          return
        }
        const dx = event.clientX - start.x,
          dy = event.clientY - start.y
        if (!dragged.current && Math.hypot(dx, dy) < 5) {
          return
        }
        dragged.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
        event.currentTarget.scrollTo(start.left - dx, start.top - dy)
      }}
      onPointerUp={() => {
        drag.current = null
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
      onClick={(event) => {
        if (dragged.current || !(event.target instanceof Element)) {
          return
        }
        const id = event.target.closest<SVGElement>(nodeSelector)?.dataset.id
        if (!id) {
          return
        }
        const index = steps.findIndex((step) => step.node === id)
        if (index !== -1) {
          seek(index)
        }
        const binding = steps.find((step) => step.node === id && step.option !== undefined)
        if (binding?.option) {
          pick(binding.option - 1)
        }
      }}
    >
      <div data-question-diagram-art style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
        {diagram.language === 'mermaid' ? (
          <MermaidBlock content={diagram.source} onRenderComplete={collect} />
        ) : view ? (
          <LikeC4Question view={view} />
        ) : views ? (
          <div role="status">
            {t(
              'components.native-chat.diagram.error',
              'Could not draw this model. You can still answer below.'
            )}
            <pre className="whitespace-pre-wrap">{diagram.source}</pre>
          </div>
        ) : (
          <span role="status">
            {t('components.native-chat.diagram.loading', 'Drawing diagram…')}
          </span>
        )}
      </div>
    </div>
  )
}
export default function QuestionDiagramExplorer(props: Props): React.JSX.Element {
  const { diagram, options, selected, disabled } = props
  const t = useTranslate()
  const controller = useQuestionDiagram(props)
  const {
    views,
    view,
    expanded,
    setExpanded,
    zoom,
    changeZoom,
    position,
    playing,
    setPlaying,
    setPosition,
    steps,
    current,
    seek,
    pick,
    changeView
  } = controller
  const viewer = (
    <div className="flex min-w-0 flex-col gap-2" onKeyDown={(event) => event.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-1">
        {views && views.length > 1 ? (
          <select
            className="max-w-40 rounded-md border bg-background p-1 text-xs"
            aria-label={t('components.native-chat.diagram.view', 'Diagram view')}
            value={view?.id}
            onChange={(event) => {
              changeView(event.target.value)
            }}
          >
            {views.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-xs text-muted-foreground">
            {diagram.language === 'likec4'
              ? t('components.native-chat.diagram.likec4', 'LikeC4')
              : t('components.native-chat.diagram.mermaid', 'Mermaid')}
          </span>
        )}
        <Button
          className="ml-auto"
          size="icon-sm"
          variant="ghost"
          aria-label={t('components.native-chat.diagram.out', 'Zoom out')}
          disabled={zoom <= 1}
          onClick={() => changeZoom(zoom - 0.5)}
        >
          <Minus />
        </Button>
        <span className="text-xs tabular-nums">{zoom * 100}%</span>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t('components.native-chat.diagram.in', 'Zoom in')}
          disabled={zoom >= 5}
          onClick={() => changeZoom(zoom + 0.5)}
        >
          <Plus />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t('components.native-chat.diagram.fit', 'Fit diagram')}
          onClick={() => changeZoom(1)}
        >
          <Scan />
        </Button>
        {!expanded && (
          <Button variant="outline" size="sm" onClick={() => setExpanded(true)}>
            <Maximize2 />
            {t('components.native-chat.diagram.expand', 'Expand')}
          </Button>
        )}
      </div>
      <DiagramViewport diagram={diagram} controller={controller} />
      {current && (
        <div>
          {steps.length > 1 && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (!playing && position === steps.length - 1) {
                    setPosition(0)
                  }
                  setPlaying(!playing)
                }}
              >
                {playing ? <Pause /> : <Play />}
                {playing
                  ? t('components.native-chat.diagram.pause', 'Pause')
                  : t('components.native-chat.diagram.play', 'Play')}
              </Button>
              <input
                type="range"
                min={0}
                max={steps.length - 1}
                value={position}
                className="min-w-0 flex-1"
                aria-label={t('components.native-chat.diagram.step', 'Walkthrough step')}
                onChange={(e) => seek(e.target.valueAsNumber)}
              />
              <span className="text-xs tabular-nums">
                {position + 1} / {steps.length}
              </span>
            </div>
          )}
          <p aria-live="polite" className="text-sm break-words">
            {current.caption}
          </p>
        </div>
      )}
    </div>
  )
  return (
    <div className="mx-4 my-2" data-native-chat-dock-content>
      {!expanded && viewer}
      <Dialog open={expanded} onOpenChange={setExpanded}>
        <DialogContent
          scrollable
          className="sm:max-w-[94vw]"
          aria-describedby={undefined}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <DialogTitle className="mr-8">
            {diagram.title || t('components.native-chat.diagram.view', 'Diagram view')}
          </DialogTitle>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,25%)]">
            {expanded && viewer}
            <div className="flex flex-col gap-2">
              {occurrenceEntries(options, (option) => option.label).map(
                ({ item: option, key }, i) => (
                  <Button
                    key={key}
                    variant={selected.includes(i) ? 'secondary' : 'outline'}
                    className="h-auto flex-col items-start min-h-12 text-left whitespace-normal"
                    disabled={disabled}
                    aria-pressed={selected.includes(i)}
                    onClick={() => pick(i)}
                  >
                    <span>
                      {selected.includes(i) ? '✓ ' : ''}
                      {option.label}
                    </span>
                    {option.description && <span className="text-xs">{option.description}</span>}
                  </Button>
                )
              )}
              {steps.length > 1 && (
                <div className="flex flex-col gap-1">
                  {occurrenceEntries(steps, (step) => step.node).map(({ item: step, key }, i) => (
                    <Button
                      key={key}
                      size="sm"
                      variant={i === position ? 'secondary' : 'ghost'}
                      className="h-auto justify-start min-h-9 text-left whitespace-normal"
                      onClick={() => seek(i)}
                    >
                      <span>{i + 1}.</span> {step.caption}
                    </Button>
                  ))}
                </div>
              )}
              <Button onClick={() => setExpanded(false)}>
                {t('components.native-chat.diagram.back', 'Return to question')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

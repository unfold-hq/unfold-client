import { useEffect, useId, useState } from 'react'
import type { DiagramViews } from './likec4.worker'

export function useLikeC4Views(source: string | null): DiagramViews | null {
  const [views, setViews] = useState<DiagramViews | null>(null)
  useEffect(() => {
    if (!source) {
      return
    }
    const worker = new Worker(new URL('./likec4.worker.ts', import.meta.url), { type: 'module' })
    const dispose = (): void => {
      clearTimeout(timer)
      worker.terminate()
    }
    const finish = (result: DiagramViews | null): void => {
      dispose()
      setViews(result ?? [])
    }
    const timer = setTimeout(() => finish(null), 15000)
    worker.onmessage = (event: MessageEvent<DiagramViews | null>) => finish(event.data)
    worker.onerror = () => finish(null)
    worker.postMessage(source)
    return dispose
  }, [source])
  return views
}

export function LikeC4Question({ view }: { view: DiagramViews[number] }): React.JSX.Element {
  const arrow = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const { bounds } = view
  return (
    <svg
      role="img"
      aria-label={view.id}
      viewBox={`${bounds.x - 8} ${bounds.y - 8} ${bounds.width + 16} ${bounds.height + 16}`}
    >
      <defs>
        <marker id={arrow} markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
          <path d="M0 0 L6 3 L0 6 Z" fill="currentColor" />
        </marker>
      </defs>
      {view.nodes.map((node) => (
        <g key={node.id} data-id={node.id} data-question-model-node data-color={node.color}>
          <rect
            x={node.x}
            y={node.y}
            width={node.width}
            height={node.height}
            rx="10"
            stroke="currentColor"
            strokeWidth="2"
            className={node.group ? 'fill-muted/30' : 'fill-secondary'}
          />
          <foreignObject
            x={node.x}
            y={node.y}
            width={node.width}
            height={node.group ? 48 : node.height}
          >
            <div className="flex h-full items-center justify-center px-2 text-center text-2xl font-medium wrap-anywhere">
              {node.title}
            </div>
          </foreignObject>
        </g>
      ))}
      {view.edges.map((edge) => (
        <g key={edge.id} className="pointer-events-none text-muted-foreground">
          <polyline
            points={edge.points.map((point) => point.join(',')).join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            markerEnd={`url(#${arrow})`}
          />
          {edge.labelBBox && edge.label ? (
            <text
              x={edge.labelBBox.x + edge.labelBBox.width / 2}
              y={edge.labelBBox.y + edge.labelBBox.height / 2}
              dominantBaseline="middle"
              textAnchor="middle"
              className="fill-foreground stroke-background text-xl [paint-order:stroke] [stroke-width:6px]"
            >
              {edge.label}
            </text>
          ) : null}
        </g>
      ))}
    </svg>
  )
}

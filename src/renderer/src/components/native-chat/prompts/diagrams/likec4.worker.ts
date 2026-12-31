import { fromSource } from '@likec4/language-services/browser'

type Box = { x: number; y: number; width: number; height: number }
export type DiagramViews = {
  id: string
  bounds: Box
  nodes: (Box & { id: string; title: string; color: string; group: boolean })[]
  edges: {
    id: string
    points: readonly (readonly [number, number])[]
    label?: string | null
    labelBBox?: Box | null
  }[]
}[]

async function layout(source: string): Promise<DiagramViews> {
  const instance = await fromSource(source)
  try {
    if (instance.hasErrors()) {
      throw new Error(instance.getErrors()[0]?.message)
    }
    const model = await instance.layoutedModel()
    return Array.from(model.views(), (view) => {
      const { bounds, nodes, edges } = view.$layouted
      return {
        id: view.id,
        bounds,
        nodes: nodes.map(({ id, title, x, y, width, height, color, children }) => ({
          id,
          title,
          x,
          y,
          width,
          height,
          color,
          group: children.length > 0
        })),
        edges: edges.map(({ id, points, label, labelBBox }) => ({ id, points, label, labelBBox }))
      }
    })
  } finally {
    await instance.dispose()
  }
}

self.onmessage = async (event: MessageEvent<string>) => {
  try {
    self.postMessage(await layout(event.data))
  } catch {
    self.postMessage(null)
  }
}

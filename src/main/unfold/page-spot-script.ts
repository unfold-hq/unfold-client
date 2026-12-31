/** Runs in a world of its own inside the page: the page's scripts see the drawing, never what it knows. */
const FIND = `
  const fitting = (selector) => {
    try { return [...document.querySelectorAll(selector)] } catch { return [] }
  }
  const boxOf = (element) => {
    const { x, y, width, height } = element.getBoundingClientRect()
    return { x, y, width, height }
  }`

export const FOLLOW_SPOT = `(({ selector, index, from, longest }) => new Promise((resolve) => {
  ${FIND}
  const end = performance.now() + longest
  const look = () => {
    const element = fitting(selector)[index]
    if (!element) { resolve(null); return }
    const box = { ...boxOf(element), viewportWidth: innerWidth }
    const moved = !from || Object.keys(box).some((key) => Math.abs(box[key] - from[key]) > 0.5)
    if (moved || performance.now() > end) { resolve(box); return }
    requestAnimationFrame(look)
  }
  look()
}))`

/** Asking for `busy` again leaves the mark that is there, so it can be asked until the work is over. */
export const MARK_SPOT = `(({ selector, at, look }) => {
  ${FIND}
  const all = fitting(selector)
  const distance = (element) => {
    const { x, y } = element.getBoundingClientRect()
    return Math.hypot(x - at.near.x, y - at.near.y)
  }
  const element = 'index' in at
    ? all[at.index]
    : all.reduce((best, one) => (!best || distance(one) < distance(best) ? one : best), undefined)
  if (!element) { return null }
  const index = all.indexOf(element)
  const marks = (globalThis.unfoldMarks ??= new Map())
  const key = index + ' ' + selector
  const kept = look === 'busy' && marks.has(key)
  if (!kept) { marks.get(key)?.() }

  const styles = getComputedStyle(element)
  const { width, height } = element.getBoundingClientRect()
  const read = [
    element.outerHTML.slice(0, 40000), styles.color, styles.backgroundColor, styles.borderColor,
    styles.font, styles.padding, styles.margin, styles.opacity, Math.round(width), Math.round(height)
  ].join('|')
  let state = 0
  for (let at = 0; at < read.length; at += 1) { state = (Math.imul(state, 31) + read.charCodeAt(at)) | 0 }

  if (look !== 'none' && !kept) {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const host = document.createElement('unfold-mark')
    host.setAttribute('aria-hidden', 'true')
    host.popover = 'manual'
    const put = (node, style) => { Object.assign(node.style, style); return node }
    put(host, {
      all: 'initial', position: 'fixed', inset: 'auto', left: '0', top: '0', margin: '0', padding: '0', border: '0',
      background: 'none', overflow: 'visible', pointerEvents: 'none', zIndex: '2147483646', display: 'block'
    })
    const face = put(document.createElement('div'), {
      position: 'absolute', inset: '0', overflow: 'hidden', borderRadius: 'inherit',
      boxShadow: '0 0 0 1.5px rgb(23 23 23), 0 0 0 3px rgb(255 255 255 / 0.85)'
    })
    host.attachShadow({ mode: 'closed' }).append(face)
    document.documentElement.append(host)
    let live = true
    const stop = () => {
      if (live) { live = false; marks.delete(key); host.remove() }
    }
    marks.set(key, stop)
    if (look === 'busy') {
      put(face, { background: 'rgb(23 23 23 / 0.06)' })
      const sheen = put(document.createElement('div'), {
        position: 'absolute', inset: '0', width: '60%',
        background: 'linear-gradient(100deg, transparent, rgb(255 255 255 / 0.8) 50%, transparent)'
      })
      if (!still) {
        face.append(sheen)
        sheen.animate([{ transform: 'translateX(-110%)' }, { transform: 'translateX(280%)' }], {
          duration: 1100, iterations: Infinity, easing: 'ease-in-out'
        })
      }
    } else {
      put(face, { background: 'rgb(253 230 138 / 0.55)' })
      face.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], {
        duration: 1800, easing: 'ease-out', fill: 'forwards'
      }).finished.then(stop, stop)
    }
    const follow = () => {
      if (!live) { return }
      const now = fitting(selector)[index]
      host.style.visibility = now ? 'visible' : 'hidden'
      if (now) {
        const box = boxOf(now)
        put(host, {
          transform: 'translate(' + (box.x - 2) + 'px,' + (box.y - 2) + 'px)', width: box.width + 4 + 'px',
          height: box.height + 4 + 'px', borderRadius: getComputedStyle(now).borderRadius
        })
      }
      requestAnimationFrame(follow)
    }
    follow()
    try { host.showPopover() } catch {}
  }
  return { index, state: String(state) }
})`

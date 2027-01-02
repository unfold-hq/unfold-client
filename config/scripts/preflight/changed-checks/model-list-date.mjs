import { MODEL_LIST } from './code-quality-inputs.mjs'

export function isModelListDate(text) {
  const time = Date.parse(text)
  return time <= Date.now() + 3_600_000 && new Date(time).toISOString() === text
}

export function modelListDateFailures(change) {
  const [now, before] = [change?.source, change?.baseSource].map(
    (text) => JSON.parse(text ?? '{}').updatedAt ?? ''
  )
  if (!change?.source || (isModelListDate(now) && now > before)) {
    return 0
  }
  console.error(
    `::error file=${MODEL_LIST}::Set "updatedAt" to the current time (${new Date().toISOString()}) in every change to this list.`
  )
  return 1
}

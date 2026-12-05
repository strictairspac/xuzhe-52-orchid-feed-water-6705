import { meta } from './workspace'
import { seedPump } from '../domain/pump'
import type { PumpState, State } from './types'

const key = meta.slug + ':workspace:v1'

function readPump(value: unknown): PumpState {
  const pump = value as Partial<PumpState> | undefined
  if (!pump || !Array.isArray(pump.bookings)) return structuredClone(seedPump)
  if (!['unknown', 'present', 'absent'].includes(String(pump.store))) return structuredClone(seedPump)
  if (!['pending', 'no-run', 'ran'].includes(String(pump.sync))) return structuredClone(seedPump)
  return pump as PumpState
}

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    return { ...data, pump: readPump(data.pump) }
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

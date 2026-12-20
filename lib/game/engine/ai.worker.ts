/**
 * AI Web Worker — Kỹ thuật: Separate Update Rate from Render Rate
 * aiChooseAction (CPU heavy) chạy off main thread → UI không bao giờ freeze
 */
import { aiChooseAction } from '@/lib/game/engine/combat'
import type { CombatState, BattleUnit } from '@/lib/game/types'

export interface AIWorkerRequest {
  id: number
  combat: CombatState
  unit: BattleUnit
}

const workerScope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<AIWorkerRequest>) => void) | null
  postMessage: (message: unknown) => void
}

workerScope.onmessage = (e: MessageEvent<AIWorkerRequest>) => {
  const { id, combat, unit } = e.data
  try {
    const action = aiChooseAction(combat, unit)
    workerScope.postMessage({ id, action })
  } catch {
    const fallback = combat.units.find(u => u.side !== unit.side)
    workerScope.postMessage({ id, action: { kind: 'basic', targetUid: fallback?.uid ?? '' } })
  }
}

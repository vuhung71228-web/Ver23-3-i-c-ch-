import { SKILLS } from "./data/skills"

/**
 * Builds one deterministic legal 3-slot benchmark loadout.
 * Each unlocked bonus may replace at most one base skill of the same type;
 * distinct bonus skills must never overwrite one another in the same slot.
 */
export function buildBenchmarkSkillLoadout(
  baseSkillIds: readonly [string, string, string],
  unlockedBonusSkillIds: readonly string[],
): [string, string, string] {
  const loadout = [...baseSkillIds] as [string, string, string]
  const usedSlots = new Set<number>()

  for (const bonusSkillId of unlockedBonusSkillIds) {
    if (loadout.includes(bonusSkillId)) continue
    const isUltimate = Boolean(SKILLS[bonusSkillId]?.ultimate)
    const compatibleSlots = isUltimate ? [2] : [0, 1]
    const slot = compatibleSlots.find((index) =>
      !usedSlots.has(index) && Boolean(SKILLS[loadout[index]]?.ultimate) === isUltimate,
    )
    if (slot === undefined) continue
    loadout[slot] = bonusSkillId
    usedSlots.add(slot)
  }

  return loadout
}

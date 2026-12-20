import type { Skill } from "@/lib/game/types"

/** Default energy required by an Ultimate when no explicit skill cost is declared. */
export const ULTIMATE_ENERGY_COST = 100

/**
 * Single source of truth for skill energy requirements.
 * Ordinary skills are free by default; Ultimates cost 100 unless overridden.
 */
export function getSkillEnergyCost(skill: Pick<Skill, "ultimate" | "cost">): number {
  const explicitCost = skill.cost
  if (typeof explicitCost === "number" && Number.isFinite(explicitCost)) {
    return Math.max(0, explicitCost)
  }
  return skill.ultimate ? ULTIMATE_ENERGY_COST : 0
}

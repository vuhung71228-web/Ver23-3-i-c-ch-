import test from "node:test"
import assert from "node:assert/strict"

import { checkSkillUnlockCondition } from "./data/skills"
import type { OwnedHero } from "./types"

function makeHero(skillLevels: [number, number, number]): OwnedHero {
  return {
    uid: "skill-combo-test",
    templateId: "test-hero",
    level: 20,
    xp: 0,
    heroSkillPoints: 0,
    skillLevels,
    equipment: {},
    equipmentInvUid: {},
  }
}

test("skillCombo unlocks only when every required base skill is level 3 or higher", () => {
  const condition = { type: "skillCombo" as const, skillIds: ["strike", "guard"] }
  const baseSkills = ["strike", "guard", "ultimate"] as const

  assert.equal(checkSkillUnlockCondition(condition, makeHero([3, 3, 1]), 0, baseSkills), true)
  assert.equal(checkSkillUnlockCondition(condition, makeHero([5, 2, 5]), 0, baseSkills), false)
  assert.equal(checkSkillUnlockCondition(condition, makeHero([2, 3, 5]), 0, baseSkills), false)
  assert.equal(checkSkillUnlockCondition(condition, makeHero([5, 5, 5]), 0, baseSkills), true)
})

test("skillCombo fails closed when required skills are absent from the supplied base kit", () => {
  const condition = { type: "skillCombo" as const, skillIds: ["strike", "not-in-kit"] }

  assert.equal(checkSkillUnlockCondition(condition, makeHero([5, 5, 5]), 0, ["strike", "guard", "ultimate"]), false)
  assert.equal(checkSkillUnlockCondition(condition, makeHero([5, 5, 5]), 0), false)
})

test("other skill unlock conditions retain their existing behavior", () => {
  const hero = makeHero([5, 5, 3])

  assert.equal(checkSkillUnlockCondition({ type: "twoSkillsMaxLevel" }, hero, 0), true)
  assert.equal(checkSkillUnlockCondition({ type: "heroLevel", level: 20 }, hero, 0), true)
  assert.equal(checkSkillUnlockCondition({ type: "allSkillsLevel", level: 3 }, hero, 0), true)
  assert.equal(checkSkillUnlockCondition({ type: "battlesWon", count: 10 }, hero, 10), true)
})

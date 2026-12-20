import test from "node:test"
import assert from "node:assert/strict"

import { getSkillEnergyCost } from "./engine/energy"
import { canCastSkill, ownedToUnit, performSkill } from "./engine/combat"
import type { BattleUnit, CombatState, OwnedHero } from "./types"

function makeOwnedHero(templateId: string, uid: string): OwnedHero {
  return {
    uid,
    templateId,
    level: 50,
    xp: 0,
    heroSkillPoints: 0,
    skillLevels: [1, 1, 1],
    equipment: {},
    equipmentInvUid: {},
  }
}

function makeState(units: BattleUnit[]): CombatState {
  return {
    stage: 10,
    turn: 1,
    round: 1,
    units,
    order: units.map((unit) => unit.uid),
    activeUnitIndex: 0,
    log: [],
    ended: null,
    awaitingPlayerInput: false,
    watchMode: false,
    watchSpeed: 1,
    potionLastUsedRound: -99,
    reserveUnits: [],
    enemyReserveUnits: [],
  }
}

test("combat and AI share the same default and explicit skill energy costs", () => {
  const caster = ownedToUnit(makeOwnedHero("h_lyrra", "energy_caster"), "player")
  const target = ownedToUnit(makeOwnedHero("h_otto", "energy_target"), "enemy")
  const basic = caster.skills[0]
  const ultimate = caster.skills[2]

  assert.ok(ultimate.ultimate, "The fixture must use an actual Ultimate")
  assert.equal(getSkillEnergyCost(basic), 0, "Ordinary skills are free unless explicitly costed")
  assert.equal(getSkillEnergyCost(ultimate), 100, "Ultimate default cost must match combat")

  caster.energy = 0
  assert.equal(canCastSkill(caster, 0).ok, true)
  assert.equal(canCastSkill(caster, 2).ok, false)
  caster.energy = 99
  assert.equal(canCastSkill(caster, 2).ok, false)
  caster.energy = 100
  assert.equal(canCastSkill(caster, 2).ok, true)

  const state = makeState([caster, target])
  performSkill(state, caster, 2, target.uid)
  assert.equal(caster.energy, 3, "The Ultimate spends 100 energy, then gains 3 energy for dealing damage")
  assert.ok(state.log.some((entry) => entry.skillId === ultimate.id), "The Ultimate should execute")

  const customCaster = ownedToUnit(makeOwnedHero("h_lyrra", "custom_cost_caster"), "player")
  const customTarget = ownedToUnit(makeOwnedHero("h_otto", "custom_cost_target"), "enemy")
  customCaster.skills[0] = { ...customCaster.skills[0], cost: 25 }

  assert.equal(getSkillEnergyCost(customCaster.skills[0]), 25)
  customCaster.energy = 24
  assert.equal(canCastSkill(customCaster, 0).ok, false)
  customCaster.energy = 25
  assert.equal(canCastSkill(customCaster, 0).ok, true)

  performSkill(makeState([customCaster, customTarget]), customCaster, 0, customTarget.uid)
  assert.equal(customCaster.energy, 3, "The custom 25-energy cost is spent, then 3 energy is gained for damage")
})

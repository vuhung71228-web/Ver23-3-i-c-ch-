import test from "node:test"
import assert from "node:assert/strict"

import { HEROES, HEROES_BY_ID } from "./data/heroes"
import { SKILLS } from "./data/skills"

test("all 68 hero templates have unique IDs and every base/bonus skill resolves", () => {
  const seenHeroIds = new Set<string>()
  let baseSkillRefs = 0
  let bonusSkillRefs = 0

  for (const hero of HEROES) {
    assert.ok(hero.id.trim().length > 0, "Hero ID must not be empty")
    assert.ok(!seenHeroIds.has(hero.id), `Duplicate hero ID: ${hero.id}`)
    seenHeroIds.add(hero.id)

    assert.equal(HEROES_BY_ID[hero.id], hero, `HEROES_BY_ID must resolve ${hero.id} to its canonical template`)
    assert.equal(hero.skills.length, 3, `${hero.id} must define exactly three base skills`)

    for (const skillId of hero.skills) {
      baseSkillRefs++
      assert.ok(SKILLS[skillId], `${hero.id} references missing base skill ${skillId}`)
    }

    const seenBonusSkills = new Set<string>()
    for (const bonus of hero.bonusSkills ?? []) {
      bonusSkillRefs++
      assert.ok(!seenBonusSkills.has(bonus.skillId), `${hero.id} repeats bonus skill ${bonus.skillId}`)
      seenBonusSkills.add(bonus.skillId)
      assert.ok(SKILLS[bonus.skillId], `${hero.id} references missing bonus skill ${bonus.skillId}`)
    }
  }

  assert.equal(seenHeroIds.size, HEROES.length, "All hero IDs must be unique")
  assert.ok(baseSkillRefs >= HEROES.length * 3, "Every hero must have three base skill references")
  assert.ok(bonusSkillRefs > 0, "Roster should include unlockable bonus skills")
});


test("Grom's Pack Howl applies the advertised team-wide speed buff", () => {
  const packHowl = SKILLS.packHowl
  assert.ok(packHowl, "Grom's Pack Howl must exist")
  assert.ok(
    packHowl.effects.some((effect) =>
      effect.status?.kind === "spdUp" &&
      effect.status.value === 15 &&
      effect.status.turns === 3 &&
      effect.status.target === "all-allies",
    ),
    "Pack Howl must grant every ally +15% SPD for 3 turns",
  )
})

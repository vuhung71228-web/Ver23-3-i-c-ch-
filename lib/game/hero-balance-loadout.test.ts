import test from "node:test"
import assert from "node:assert/strict"

import { buildBenchmarkSkillLoadout } from "./hero-balance-loadout"

test("benchmark loadout keeps two unlocked non-ultimate bonuses in separate slots", () => {
  assert.deepEqual(
    buildBenchmarkSkillLoadout(
      ["slash", "fireball", "undyingDance"],
      ["pierceShot", "rapidFire"],
    ),
    ["pierceShot", "rapidFire", "undyingDance"],
  )
})

test("benchmark loadout equips at most one bonus ultimate without overwriting another slot", () => {
  assert.deepEqual(
    buildBenchmarkSkillLoadout(
      ["slash", "fireball", "undyingDance"],
      ["pierceShot", "doomCurse", "starfall"],
    ),
    ["pierceShot", "fireball", "doomCurse"],
  )
})

test("benchmark loadout skips duplicate bonus IDs and preserves unused base slots", () => {
  assert.deepEqual(
    buildBenchmarkSkillLoadout(
      ["slash", "fireball", "undyingDance"],
      ["slash", "rapidFire"],
    ),
    ["rapidFire", "fireball", "undyingDance"],
  )
})

import test from "node:test"
import assert from "node:assert/strict"
import { randomBytes } from "node:crypto"

import { HEROES, HEROES_BY_ID } from "./data/heroes"
import { SKILLS, checkSkillUnlockCondition } from "./data/skills"
import {
  aiChooseAction,
  advanceCombatTurn,
  buildPvpCombatState,
  performAIRowChange,
  performBasicAttack,
  performSkill,
} from "./engine/combat"
import type { BattleRow, GameState, OwnedHero, Role } from "./types"

const STAGES = [
  // Legal skill-point budgets: regular upgrades cost 1, ultimate upgrades cost 2.
  // Total earned points are floor(level / 5); profiles spend 2, 7, and 12 points.
  { label: "Early", level: 10, skillLevels: [3, 1, 1] as [number, number, number], battlesWon: 0 },
  { label: "Mid", level: 35, skillLevels: [4, 3, 2] as [number, number, number], battlesWon: 30 },
  { label: "Late", level: 65, skillLevels: [5, 5, 3] as [number, number, number], battlesWon: 80 },
] as const
const TRIALS_PER_STAGE = 32
const MAX_TURNS = 260

function makeOwnedHero(
  templateId: string,
  uid: string,
  stage: (typeof STAGES)[number],
): OwnedHero {
  const template = HEROES_BY_ID[templateId]
  const owned: OwnedHero = {
    uid,
    templateId,
    level: stage.level,
    xp: 0,
    heroSkillPoints: Math.floor(stage.level / 5) -
      (stage.skillLevels[0] - 1) - (stage.skillLevels[1] - 1) - 2 * (stage.skillLevels[2] - 1),
    skillLevels: [...stage.skillLevels] as [number, number, number],
    equipment: {},
    equipmentInvUid: {},
  }
  assert.ok(owned.heroSkillPoints >= 0, `Illegal skill-point budget for ${templateId} at Lv.${stage.level}`)
  const unlockedBonus = (template.bonusSkills ?? []).filter((bonus) =>
    checkSkillUnlockCondition(bonus.unlockCondition, owned, stage.battlesWon, template.skills),
  )
  owned.unlockedSkills = unlockedBonus.map((bonus) => bonus.skillId)

  // The game has three equipped slots. Model one deterministic legal loadout:
  // keep the base skill in each slot unless an unlocked bonus skill has the
  // same ultimate/non-ultimate type, in which case use the first unlocked bonus.
  const loadout = [...template.skills] as [string, string, string]
  for (const bonus of unlockedBonus) {
    const bonusIsUltimate = Boolean(SKILLS[bonus.skillId]?.ultimate)
    const slot = bonusIsUltimate ? 2 : loadout.findIndex((id, index) =>
      index !== 2 && !SKILLS[id]?.ultimate,
    )
    if (slot >= 0 && slot <= 2 && (bonusIsUltimate ? slot === 2 : slot !== 2)) {
      loadout[slot] = bonus.skillId
    }
  }
  owned.equippedSkillIds = loadout
  // Bonus skills start at level 1; they require additional skill points to upgrade.
  owned.bonusSkillLevels = Object.fromEntries(unlockedBonus.map((bonus) => [bonus.skillId, 1]))
  return owned
}

function makeGameState(heroes: OwnedHero[], teamRows: BattleRow[], stage: number): GameState {
  return {
    name: "Hero Balance Scanner",
    level: Math.max(1, Math.min(80, stage)),
    xp: 0,
    gold: 10_000,
    gems: 500,
    currentStage: stage,
    clearedStage: Math.max(stage, 35),
    heroes,
    team: heroes.map((hero) => hero.uid),
    teamRows,
    reserveTeam: [],
    inventory: [],
    potions: { p_minor: 5, p_major: 2 } as any,
    playerStats: {
      attackBonus: 0,
      magicBonus: 0,
      defenseBonus: 0,
      hpBonus: 0,
      speedBonus: 0,
      critBonus: 0,
      statPoints: 0,
    },
    combat: null,
    battleLog: [],
    unlockedSkins: [],
    skillTree: { nodes: {}, playerSkillPoints: 0 } as any,
    blessingShards: 0,
    pactShards: 0,
    unlockedBlessings: [],
    unlockedPacts: [],
    towerFloor: 1,
    towerHighestFloor: 1,
    towerClearLog: [],
  } as unknown as GameState
}

function rowFor(templateId: string): BattleRow {
  return HEROES_BY_ID[templateId].range === "melee" ? "front" : "back"
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6D2B79F5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14) >>> 0) >>> 0) / 4294967296
  }
}

function getAnchorIds(role: Role, seed: number): string[] {
  // Each run receives a fresh run seed. Shuffle complementary roles and pick
  // heroes independently so a new run explores new team contexts.
  const random = createSeededRandom(seed)
  const rolePools = [...new Set(HEROES.map((hero) => hero.role))]
    .filter((candidateRole) => candidateRole !== role)
    .map((candidateRole) => HEROES.filter((hero) => hero.role === candidateRole))

  assert.ok(rolePools.length >= 3, `Not enough complementary roles for ${role}`)
  for (let index = rolePools.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1))
    ;[rolePools[index], rolePools[swapIndex]] = [rolePools[swapIndex], rolePools[index]]
  }
  return rolePools.slice(0, 3).map((pool) => pool[Math.floor(random() * pool.length)].id)
}

function simulateMirrorMatch(
  candidateId: string,
  referenceId: string,
  anchorIds: string[],
  level: number,
  seed: number,
  swapSides: boolean,
): { candidateWon: boolean; draw: boolean; rounds: number; diagnostic?: string } {
  const originalRandom = Math.random
  let stateSeed = (seed * 2654435761 + 1013904223) >>> 0
  Math.random = () => {
    stateSeed = (stateSeed * 1664525 + 1013904223) >>> 0
    return stateSeed / 4294967296
  }

  try {
    const candidateIds = [candidateId, ...anchorIds]
    const referenceIds = [referenceId, ...anchorIds]
    const candidateTeam = candidateIds.map((id, index) =>
      makeOwnedHero(id, `candidate_${index}_${id}`, STAGES.find((s) => s.level === level)!),
    )
    const referenceTeam = referenceIds.map((id, index) =>
      makeOwnedHero(id, `reference_${index}_${id}`, STAGES.find((s) => s.level === level)!),
    )
    const candidateRows = candidateIds.map(rowFor)
    const referenceRows = referenceIds.map(rowFor)
    const playerTeam = swapSides ? referenceTeam : candidateTeam
    const enemyTeam = swapSides ? candidateTeam : referenceTeam
    const playerRows = swapSides ? referenceRows : candidateRows
    const enemyRows = swapSides ? candidateRows : referenceRows
    const emptyBonuses = {
      attackBonus: 0,
      magicBonus: 0,
      defenseBonus: 0,
      hpBonus: 0,
      speedBonus: 0,
      critBonus: 0,
    }

    let combat = buildPvpCombatState(
      makeGameState(playerTeam, playerRows, level),
      enemyTeam,
      emptyBonuses,
      enemyRows,
    )

    let turns = 0
    while (!combat.ended && turns < MAX_TURNS) {
      const activeUid = combat.order[combat.activeUnitIndex]
      const actor = combat.units.find((unit) => unit.uid === activeUid)
      if (actor && actor.hp > 0) {
        const action = aiChooseAction(combat, actor)
        if (action.kind === "skill") {
          performSkill(combat, actor, action.skillIndex, action.targetUid)
        } else if (action.kind === "basic" && action.targetUid) {
          const target = combat.units.find((unit) => unit.uid === action.targetUid && unit.hp > 0)
          if (target) performBasicAttack(combat, actor, target)
        } else if (action.kind === "rowChange") {
          performAIRowChange(combat, actor)
        }
      }
      combat = advanceCombatTurn(combat)
      turns++
    }

    const candidateWon = swapSides ? combat.ended === "defeat" : combat.ended === "victory"
    return {
      candidateWon,
      draw: combat.ended === null,
      rounds: combat.round,
      diagnostic: combat.ended === null
        ? JSON.stringify({
            turns,
            round: combat.round,
            activeUnitIndex: combat.activeUnitIndex,
            units: combat.units.map((unit) => ({
              id: unit.templateId,
              name: unit.name,
              side: unit.side,
              hp: unit.hp,
              hpMax: unit.hpMax,
              energy: unit.energy,
              row: unit.row,
              isResting: unit.isResting ?? false,
              deathHandled: Boolean((unit as any).__deathHandled),
              statuses: unit.statuses.map((status) => ({ id: status.id, name: status.name, kind: status.kind, value: status.value, turns: status.turns })),
              damageDealtTotal: unit.damageDealtTotal,
            })),
            recentLog: combat.log.slice(-12).map((entry) => entry.text),
          })
        : undefined,
    }
  } finally {
    Math.random = originalRandom
  }
}

test(
  "Role-relative benchmark scans all 68 heroes across early, mid, and late progression",
  { skip: process.env.RUN_HERO_BALANCE_SCAN !== "1", timeout: 30 * 60 * 1000 },
  () => {
    const results: Array<{
      id: string
      name: string
      role: Role
      rarity: string
      referenceIds: string[]
      referenceMatch: string
      rarityComparable: boolean
      winPct: number
      early: number
      mid: number
      late: number
      averageRounds: number
      draws: number
    }> = []

    const configuredSeed = process.env.HERO_BALANCE_SEED
    const parsedSeed = configuredSeed === undefined ? undefined : Number(configuredSeed)
    assert.ok(parsedSeed === undefined || Number.isSafeInteger(parsedSeed), "HERO_BALANCE_SEED must be a valid integer")
    const runSeed = parsedSeed === undefined ? randomBytes(4).readUInt32LE(0) : parsedSeed >>> 0
    const runRandom = createSeededRandom(runSeed)

    let totalBattles = 0
    let totalDraws = 0
    const drawDiagnostics: Array<{ heroId: string; referenceId: string; stage: string; trial: number; seed: number; swapSides: boolean; diagnostic?: string }> = []

    console.log(`\n=== UNIQUE HERO BALANCE RUN seed=${runSeed} ===`)

    for (const hero of HEROES) {
      // Compare rarity peers first so intentional Common-vs-Mythic stat scaling
      // does not masquerade as a balance defect. Only relax rarity/range when
      // the candidate has no distinct peer in the more precise cohort.
      const sameRoleRangeRarity = HEROES.filter(
        (template) =>
          template.id !== hero.id &&
          template.role === hero.role &&
          template.range === hero.range &&
          template.rarity === hero.rarity,
      )
      const sameRoleRarity = HEROES.filter(
        (template) =>
          template.id !== hero.id &&
          template.role === hero.role &&
          template.rarity === hero.rarity,
      )
      const sameRoleRange = HEROES.filter(
        (template) =>
          template.id !== hero.id &&
          template.role === hero.role &&
          template.range === hero.range,
      )
      const sameRole = HEROES.filter(
        (template) => template.id !== hero.id && template.role === hero.role,
      )

      let referencePool = sameRoleRangeRarity
      let referenceMatch = "same role+range+rarity"
      if (referencePool.length === 0) {
        referencePool = sameRoleRarity
        referenceMatch = "same role+rarity (range fallback)"
      }
      if (referencePool.length === 0) {
        referencePool = sameRoleRange
        referenceMatch = "same role+range (rarity fallback)"
      }
      if (referencePool.length === 0) {
        referencePool = sameRole
        referenceMatch = "same role (range+rarity fallback)"
      }

      assert.ok(referencePool.length > 0, `Missing distinct role references for ${hero.role}`)
      if (sameRoleRangeRarity.length > 0) {
        assert.ok(
          referencePool.every((template) => template.rarity === hero.rarity),
          `Rarity-matched cohort was not preserved for ${hero.id}`,
        )
      }
      const referenceIds = referencePool.map((template) => template.id)

      let totalWins = 0
      let totalRounds = 0
      let draws = 0
      const stageRates: number[] = []

      for (let stageIndex = 0; stageIndex < STAGES.length; stageIndex++) {
        const stage = STAGES[stageIndex]
        let stageWins = 0
        let stageDraws = 0
        const sideAssignments = Array.from({ length: TRIALS_PER_STAGE }, (_, index) => index % 2 === 1)
        for (let index = sideAssignments.length - 1; index > 0; index--) {
          const swapIndex = Math.floor(runRandom() * (index + 1))
          ;[sideAssignments[index], sideAssignments[swapIndex]] = [sideAssignments[swapIndex], sideAssignments[index]]
        }

        for (let trial = 0; trial < TRIALS_PER_STAGE; trial++) {
          const heroIndex = HEROES.indexOf(hero)
          const seed = (runSeed ^ Math.imul(stageIndex + 1, 0x9E3779B1) ^
            Math.imul(trial + 1, 0x85EBCA77) ^ Math.imul(heroIndex + 1, 0xC2B2AE3D)) >>> 0
          // Keep exactly 16 trials on each side while randomizing their order.
          const swapSides = sideAssignments[trial]
          const anchorIds = getAnchorIds(hero.role, seed ^ 0xA5A5A5A5)
          for (let index = anchorIds.length - 1; index > 0; index--) {
            const swapIndex = Math.floor(runRandom() * (index + 1))
            ;[anchorIds[index], anchorIds[swapIndex]] = [anchorIds[swapIndex], anchorIds[index]]
          }
          assert.equal(anchorIds.length, 3, `Expected three complementary anchors for ${hero.role}`)
          assert.equal(new Set(anchorIds).size, 3, `Anchor heroes must be unique for ${hero.id}`)
          assert.equal(
            new Set(anchorIds.map((id) => HEROES_BY_ID[id].role)).size,
            3,
            `Anchor roles must be distinct for ${hero.id}`,
          )
          assert.ok(anchorIds.every((id) => HEROES_BY_ID[id].role !== hero.role))
          const result = simulateMirrorMatch(
            hero.id,
            referencePool[Math.floor(createSeededRandom(seed ^ 0x3C6EF372)() * referencePool.length)].id,
            anchorIds,
            stage.level,
            seed,
            swapSides,
          )
          if (result.candidateWon) {
            stageWins++
            totalWins++
          }
          if (result.draw) {
            stageDraws++
            draws++
            totalDraws++
            drawDiagnostics.push({
              heroId: hero.id,
              referenceId: referencePool[Math.floor(createSeededRandom(seed ^ 0x3C6EF372)() * referencePool.length)].id,
              stage: stage.label,
              trial,
              seed,
              swapSides,
              diagnostic: result.diagnostic,
            })
          }
          totalRounds += result.rounds
          totalBattles++
        }

        // A draw is neutral: it contributes half a win rather than penalizing either side.
        stageRates.push(((stageWins + stageDraws * 0.5) / TRIALS_PER_STAGE) * 100)
      }

      results.push({
        id: hero.id,
        name: hero.name,
        role: hero.role,
        rarity: hero.rarity,
        referenceIds,
        referenceMatch,
        rarityComparable: sameRoleRarity.length > 0,
        winPct: ((totalWins + draws * 0.5) / (STAGES.length * TRIALS_PER_STAGE)) * 100,
        early: stageRates[0],
        mid: stageRates[1],
        late: stageRates[2],
        averageRounds: totalRounds / (STAGES.length * TRIALS_PER_STAGE),
        draws,
      })
    }

    const sorted = [...results].sort((a, b) => a.winPct - b.winPct)
    console.log(`\n=== HERO RARITY-AWARE ROLE SCAN (${totalBattles} battles, 96 per hero) ===`)
    console.log(`Run seed: ${runSeed}. Each run randomizes complementary role pools, anchor heroes/order, peer references, side assignment, and battle RNG. Reference peers are still selected from same role+range+rarity first. Stages use real bonus-skill unlock checks, 3 equipped slots, and side-swapped trials. Legal skill-point profiles: Early Lv10 [3,1,1]/0 wins; Mid Lv35 [4,3,2]/30 wins; Late Lv65 [5,5,3]/80 wins. Bonus skills start at Lv1.`)
    for (const row of sorted) {
      console.log(
        `${row.id.padEnd(22)} ${row.role.padEnd(9)} ${row.rarity.padEnd(12)} ${row.winPct.toFixed(1).padStart(5)}% (E:${row.early.toFixed(0)} M:${row.mid.toFixed(0)} L:${row.late.toFixed(0)}) refs=${row.referenceIds.join(",")} [${row.referenceMatch}${row.rarityComparable ? "; scored" : "; cross-rarity only, informational"}] avgR=${row.averageRounds.toFixed(1)} draws=${row.draws}`,
      )
    }

    const scoredRows = sorted.filter((row) => row.rarityComparable)
    const unscoredRows = sorted.filter((row) => !row.rarityComparable)
    const outliers = scoredRows.filter((row) => row.winPct < 35 || row.winPct > 65)
    console.log(`\nRarity-comparable heroes: ${scoredRows.length}; cross-rarity informational only: ${unscoredRows.length}`)
    console.log(`Potential role-relative outliers among rarity-comparable heroes (screening threshold <35% or >65%): ${outliers.length}`)
    for (const row of outliers) console.log(`  ${row.id}: ${row.winPct.toFixed(1)}%`)
    console.log(`Total battle draws: ${totalDraws}`)
    if (drawDiagnostics.length > 0) {
      console.log("Draw diagnostics (turn-cap snapshots):")
      for (const draw of drawDiagnostics) console.log(JSON.stringify(draw))
    }

    assert.equal(results.length, 68, "Expected the complete 68-hero roster")
    assert.equal(totalBattles, 68 * STAGES.length * TRIALS_PER_STAGE)
    assert.ok(totalDraws <= Math.floor(totalBattles * 0.01), `Turn-cap draws exceeded 1% of battles (${totalDraws}/${totalBattles})`)
    assert.ok(results.every((row) => Number.isFinite(row.winPct) && row.winPct >= 0 && row.winPct <= 100))
  },
)

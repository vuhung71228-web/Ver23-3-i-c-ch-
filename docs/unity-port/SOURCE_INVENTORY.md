# Unity Port — Source Inventory

Audit snapshot: source branch `main`, commit `689e03feed4b30d8f61c8e1c07160bffb5295f60`.

## Verified repository facts

- 555 tracked paths in the recursive Git tree.
- 62 paths under `lib/game/` (including directories).
- 16 existing game test files.
- 388 files under `public/`: 235 JPG, 145 WebP, 4 PNG, 3 MP3, 1 MP4.
- Main combat engine: 461,165 characters in the fetched TypeScript source.
- Main state store: 187,084 characters.
- Shared game type definitions: 28,237 characters.
- Hero data source: 59,860 characters; 68 hero-template IDs detected by scanning `id: "h_..."` entries.
- Skill data source: 128,496 characters; 280 object-entry declarations detected in the skill data file. This count includes all matching object entries and is not asserted to be 280 player skills.
- Item data source: 113,860 characters; entries are grouped into arrays such as weapons/armor/trinkets and should be counted by a structured exporter rather than a rough text scan.

## Game modules

### Domain and data
- `lib/game/types.ts`
- `lib/game/data/heroes.ts`
- `lib/game/data/skills.ts`
- `lib/game/data/items.ts`
- `lib/game/data/rarity.ts`
- `lib/game/data/factions.ts`
- `lib/game/data/blessings.ts`
- `lib/game/data/blessings-meta.ts`
- `lib/game/data/quests.ts`
- `lib/game/data/skill-tree.ts`
- `lib/game/data/order-innates.ts`
- `lib/game/data/balance-scaling.ts`

### Combat and AI
- `lib/game/engine/combat.ts`
- `lib/game/engine/targeting.ts`
- `lib/game/engine/mitigation.ts`
- `lib/game/engine/tactical-ai-v5.ts`
- `lib/game/engine/apex-search-ai.ts`
- `lib/game/engine/ai.worker.ts`
- `lib/game/raid-balance.ts`

### Progression and meta systems
- `lib/game/progression.ts`
- `lib/game/equip-roll.ts`
- `lib/game/equip-score.ts`
- `lib/game/hero-filter.ts`
- `lib/game/training.ts`
- `lib/game/settings.ts`

### State and online services
- `lib/game/state/store.tsx`
- `lib/game/state/test-account.ts`
- `lib/game/services/cloud-save.ts`
- `lib/game/services/pvp-session.ts`
- `lib/game/services/pvp.ts`
- `lib/game/services/use-cloud-save.ts`

### Presentation assets and effects
- `lib/game/vfx/`
- `lib/game/audio/`
- `lib/game/avatar/`
- `public/` (388 media assets in the audited tree)

## Existing test files

- `lib/game/blessings-balance.test.ts`
- `lib/game/bugfixes.test.ts`
- `lib/game/combat-speed.test.ts`
- `lib/game/combat-tanking.test.ts`
- `lib/game/combat-targeting.test.ts`
- `lib/game/engine/mitigation.test.ts`
- `lib/game/equip-roll.test.ts`
- `lib/game/hero-filter.test.ts`
- `lib/game/moba-items.test.ts`
- `lib/game/progression.test.ts`
- `lib/game/stage2-mechanics.test.ts`
- `lib/game/stage3-equipment.test.ts`
- `lib/game/stage4-budgets.test.ts`
- `lib/game/stage5-balance.test.ts`
- `lib/game/stage6-pacing.test.ts`
- `lib/game/vfx/skill-vfx-map.test.ts`

## Architectural observations

1. The source is a Next.js/React/TypeScript game application, not a standalone HTML Canvas codebase.
2. The combat engine imports numerous game data and subsystem modules. Porting only `combat.ts` would be insufficient; its dependencies must be mapped and migrated together.
3. `store.tsx` mixes game state transitions with React hooks, UI notifications, and online service calls. In Unity, extract a pure domain/state layer first, then attach Unity UI and platform services through adapters.
4. The web app uses Supabase for cloud save/PvP. Preserve backend contracts and review authentication/session behavior before attempting a Unity client.
5. Visual assets are numerous. Audit dimensions, formats, duplicates, and usage before importing them; do not blindly import all web assets into the mobile build.
6. The 68 hero-template count is a source scan of this exact audited commit; future source changes must trigger a fresh export and validation.

## Audit limitations

- This was a GitHub source inspection, not a local checkout or Unity Editor run.
- Existing tests were inventoried but not executed in this audit.
- No Unity compilation, gameplay test, Android test, or PC build has been performed.
- Asset dimensions, runtime references, and unused files still require automated inspection in a desktop/cloud environment.

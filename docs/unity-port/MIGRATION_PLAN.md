# Unity Port — Migration Plan

## Goal

Port the existing web game to Unity for Windows and Android while preserving gameplay rules, data, progression, balance, and existing player-facing features. The web version on `main` remains the reference implementation and must not be modified by the port.

## Source repository audit

- Source branch: `main`
- Source commit audited: `689e03feed4b30d8f61c8e1c07160bffb5295f60`
- Current app: Next.js 15.3.2, React 19, TypeScript 5.7.3, Tailwind CSS 4, Supabase JS.
- Repository contains 555 tracked paths at the time of audit.
- Existing game tests: 16 files using Node's test runner.
- Core modules:
  - `lib/game/types.ts`: shared game types.
  - `lib/game/data/heroes.ts`, `skills.ts`, `items.ts`, `rarity.ts`, `factions.ts`, `blessings.ts`, `quests.ts`, `skill-tree.ts`, `order-innates.ts`: game data and rules.
  - `lib/game/engine/combat.ts`: main combat engine (large, highly interconnected module).
  - `lib/game/engine/targeting.ts`, `mitigation.ts`, `tactical-ai-v5.ts`, `apex-search-ai.ts`: combat subsystems.
  - `lib/game/state/store.tsx`: app/game state and actions.
  - `lib/game/services/`: cloud save and PvP services.
  - `lib/game/vfx/`, `lib/game/audio/`, `public/`: effects, audio, and assets.

## Non-negotiable migration rules

1. Do not edit or delete the source game on `main`.
2. All Unity-port work happens on the separate `unity-port` branch.
3. Preserve stable IDs, numerical values, rarity definitions, skill effects, cooldowns, targeting rules, progression, economy, and save compatibility.
4. Do not rewrite the entire combat engine in one pass.
5. Port deterministic rules first; compare Unity results against the TypeScript reference before migrating presentation.
6. Every migrated subsystem needs parity tests using identical inputs and expected outputs.
7. Do not claim a Unity build or device test passed until it has actually been run in Unity.
8. Keep PC and Android presentation/input adapters separate from shared gameplay logic.

## Target Unity architecture

Suggested project layout (create/validate with Unity Editor when a desktop/cloud editor is available):

- `Assets/Game/Core/`: domain models, IDs, enums, deterministic utilities.
- `Assets/Game/Data/`: imported JSON data and ScriptableObject definitions.
- `Assets/Game/Combat/`: combat state, turn flow, damage, mitigation, targeting.
- `Assets/Game/AI/`: tactical decision systems.
- `Assets/Game/Progression/`: hero growth, XP, skill unlocks, economy.
- `Assets/Game/Inventory/`: equipment, items, rolls, shops.
- `Assets/Game/Meta/`: quests, blessings, factions, skill trees, events.
- `Assets/Game/Save/`: versioned save DTOs and migration.
- `Assets/Game/Services/`: cloud save and PvP adapters.
- `Assets/Game/UI/Shared/`, `PC/`, `Mobile/`: shared views and platform-specific layouts.
- `Assets/Game/Presentation/Animation/`, `VFX/`, `Audio/`: visual/audio presentation.
- `Assets/Tests/EditMode/`, `PlayMode/`: automated tests.

## Migration phases

### Phase 0 — Source audit (in progress)
- Record source commit and repository structure.
- Inventory data modules, engine dependencies, tests, assets, and external services.
- Identify browser-only APIs and React-specific state/UI code.

### Phase 1 — Data contract and export
- Define versioned, engine-neutral JSON schemas.
- Export hero, skill, item, rarity, faction, blessing, quest, skill-tree, and progression data.
- Validate counts, IDs, references, and numeric values against TypeScript.
- Keep generated exports reproducible; never hand-edit generated data.

### Phase 2 — Deterministic gameplay core
Port in small units:
1. Core models and enums.
2. Stats and progression calculations.
3. Damage and mitigation.
4. Targeting and turn order.
5. Skill resolution and status effects.
6. Equipment/passives/blessings.
7. Tactical AI and advanced search.
8. Full battle state machine.

### Phase 3 — Meta-game systems
- Summoning/gacha and rates.
- Roster, inventory, equipment rolls, shops, economy.
- Quests, events, training, skill tree, factions.
- Save/load and version migration.
- Cloud save and PvP integration, subject to backend compatibility review.

### Phase 4 — Unity presentation
- Rebuild menus and screens with Unity UI.
- Add responsive PC/mobile layouts and input adapters.
- Port sprites, avatars, animation, VFX, and audio.
- Keep presentation from changing combat calculations.

### Phase 5 — Parity, performance, and release
- Run identical deterministic scenarios in web and Unity.
- Compare combat logs, outcomes, progression, and reward calculations.
- Profile Android and Windows separately.
- Optimize assets and memory; target package size below 1 GB.
- Produce signed/release builds only after actual editor/device validation.

## Current environment limitation

Work can begin from Android through GitHub and AI-assisted source analysis. A full Unity Editor project cannot be compiled, run, or exported from the Android phone alone. Unity Editor validation and final Windows/Android builds are deferred until a supported desktop or cloud computer is available.

---
applies_to: ["src/**", "tests/**", "vite.config.ts"]
---

# Standard: Frontend Engineering & Static Hosting

> **Logical ID:** `standards/frontend-engineering` | Declarative end-state only.

## Standard & Applicability

- **Purpose:** Guarantee type safety, deterministic simulation logic, fast interactive rendering, and zero-backend GitHub Pages compatibility across the StarRupture Base Designer codebase.
- **Scope (`applies_to`):** `src/**`, `tests/**`, `vite.config.ts`
- **Exceptions:** None permitted.

## Dependencies

- `architecture/system-architecture` — [../architecture/system-architecture.md](../architecture/system-architecture.md)

## Mandatory Rules & Anti-Patterns

- **RULE-1 (TypeScript Strictness):** `tsconfig.json` MUST enable `"strict": true`, `"noUnusedLocals": true`, and `"noUnusedParameters": true`. Source files MUST NOT use untyped `any` except at validated JSON parsing boundaries.
- **RULE-2 (Pure Simulation Isolation):** All thermal, production, and rail throughput calculations under `src/engine/` MUST be pure deterministic TypeScript functions with zero React, DOM, or `localStorage` dependencies so they execute identically in Vitest and the browser.
- **RULE-3 (GitHub Pages Relative Base):** `vite.config.ts` MUST configure `base: './'` (or an environment-driven repository base path) so static assets resolve cleanly when hosted under a GitHub Pages subpath (`https://<user>.github.io/<repo>/`).
- **RULE-4 (Zero Backend Calls):** Runtime code MUST NOT issue network requests to external APIs or require a backend server. All game data and design persistence MUST work fully offline.
- **RULE-5 (Mandatory Unit & Contract Tests):** Every `Given-When-Then` scenario in `.spec/features/` and every Draft 2020-12 schema contract in `.spec/shared/` MUST be backed by automated Vitest tests.
- **ANTI-1 (UI-Coupled Math):** Embedding heat, production, or rail capacity math directly inside React JSX components is prohibited; all metrics MUST flow from `simulateBase()`.

## Verification

- **Automated Checks & Review Gate:** `npm run typecheck`, `npm test` (Vitest), `npm run build` (Vite production bundle), and `pwsh -NoProfile -File scripts/Test-SpecGraph.ps1`.

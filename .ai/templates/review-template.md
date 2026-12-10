# Review Template

## Review Type

- **Mode:** `Spec Review (Phase 2 Two-Tier)` | `Spec Alignment Review (Phase 3c Two-Pass)`
- **Target Spec IDs / Diff Scope:** [List spec IDs or changed paths]

## Tier 1 / Pass 1 Output

- **Tier 1 Validator (`pwsh -NoProfile -File scripts/Test-SpecGraph.ps1`):** `Pass` / `Fail` (Blast radius by hop + state neighbors)
- **Pass 1 Neutral Diff Summary (for Alignment Review — written before reading `.spec/`):**
  - Inputs / Outputs:
  - State Mutations & Side Effects:
  - Edge-Case Branches:

## Tier 2 / Pass 2 Findings

| Severity | Category | Impacted Artifact | Description | Recommended Action / Loop-Back |
| :--- | :--- | :--- | :--- | :--- |
| `High/Med/Low` | `Contradiction` / `State-File` / `RFC 2119` / `Missing in Code` / `Undocumented in Spec` / `Behavioral Drift` | `path:line` | [Details] | [Fix / Phase 1/2 / Phase 3b / Phase 0] |

## Verdict

- **Result:** `Pass` / `Fail`
- **Next Step:** [Proceed to next phase or execute loop-back]

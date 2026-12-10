---
description: Synchronizes user-facing and contributor documentation in Docs/ with .spec/features/ and .spec/architecture/.
---

# Update Docs

Use this workflow at the end of `/spec-driven-workflow` (Phase 3d) or whenever `.spec/features/` or `.spec/architecture/` changes.

## Steps

1. **Identify Spec Changes:**
   - Review modified or newly added files in `.spec/features/` and `.spec/architecture/`.

2. **Locate Target `Docs/` Files:**
   - Map each changed spec to its corresponding user-facing or contributor documentation in `Docs/` (e.g., feature guides, configuration references, architecture overviews, or API/CLI docs).
   - If a new feature or architectural component has no corresponding doc, create one in `Docs/` following existing `Docs/` structure.

3. **Synchronize Content:**
   - Translate `Given-When-Then` behaviors, configuration options, schemas, and architectural boundaries into clear, accurate `Docs/` prose and examples.
   - Keep `Docs/` focused on user/contributor guidance; do not copy internal agent workflow rules into `Docs/`.
   - Remove or update deprecated instructions that no longer match `.spec/`.

4. **Verify Accuracy:**
   - Check that all file paths, command examples, schema fields, and cross-document links in `Docs/` are valid and match the current `.spec/` state.

5. **Report:**
   - List all created or updated `Docs/` file paths and note any remaining documentation gaps.

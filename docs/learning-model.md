# Learning Model

## Path structure

A **path** is a named learning journey, optionally scoped to one department. Paths are assigned to people automatically via assignment rules (on join or structure change).

### Four stages

Stages run in a fixed sequence. Each unlocks only after all modules in the previous stage are complete.

| Order | Stage kind | Typical use |
|---|---|---|
| 1 | `common` | Mandatory content for all staff regardless of department or role |
| 2 | `department` | Content specific to the person's department |
| 3 | `role` | Content specific to the person's role level |
| 4 | `certificate` | Advanced or formal certification content |

The order is enforced by `STAGE_ORDER` in `packages/db/src/tenant/paths.ts`. `isStageUnlocked()` checks that all earlier stages are complete before exposing a stage.

### Modules and items

Each stage contains one or more **modules** in a defined order. Each module contains one or more **library items** in a defined order.

```
Path
└── Stage (common | department | role | certificate)
    └── Module
        └── Library item (content or assessmentOnly)
```

## Two-gate module completion

Modules complete through two gates. There is **no manual "Mark as complete" button**.

### Gate 1: all content items viewed

When a person views a library item in a module context (`?moduleId=`), `recordItemView()` writes to `item_views`. After each view, the system checks whether all non-`assessmentOnly` items in the module have been viewed by that person. When the last item is viewed, `completeModule()` fires automatically.

- `assessmentOnly` items are excluded from Gate 1 counting.
- Gate 1 fires on the server during the page render (`apps/web/src/app/library/[id]/page.tsx`).
- `completeModule()` is idempotent (uses `onConflictDoUpdate`); it is safe to call on every render.

### Gate 2: knowledge check passed

When a person submits a knowledge check attempt and the score meets the passing threshold, `completeModule()` fires again. This is the only gate for a module that consists solely of an `assessmentOnly` item.

Gate 2 fires inside the assessment submission server action.

### Change alert check

Before Gate 1 or Gate 2 completes a module, `canCompleteModule()` verifies:

1. The person has an active assignment that includes the module.
2. The person has no outstanding change alert acknowledgements for items in the module.

If either check fails, `completeModule()` returns `false` without writing a completion record.

## `assessmentOnly` items

A library item with `assessmentOnly = true` is a pure quiz item.

- It shows only the quiz UI when accessed via `/library/<id>?moduleId=<moduleId>`.
- It never shows a body, video or attachment.
- It is excluded from Gate 1 view counting.
- It is included in module item ordering and navigation.
- `createLibraryItem()` does not accept `assessmentOnly`; insert directly via Drizzle into `libraryItems`, then call `publishDraft()`.

The condition that switches the learner page to quiz mode:

```ts
const isAssessmentItem = item.assessmentOnly && !!assessment && !!moduleId;
```

## Assessment scoring

- Passing score is set per assessment (e.g. 70 means 70%).
- Score = (correct responses / total questions) × 100.
- Attempts are recorded in full; there is no limit on retries by default.
- A passing attempt fires Gate 2 completion.

## Naming conflicts

| Intended function | Correct name | Avoid |
|---|---|---|
| Delete an assessment question | `deleteAssessmentQuestion` | `deleteQuestion` (used by aptitude module) |
| Upsert an assessment answer option | `upsertAssessmentOption` | `upsertOption` / `upsertQuestion` (used by aptitude module) |

Both correct names are exported from `packages/db/src/tenant/assessments.ts`.

## Open questions

- **Certificate stage:** present in schema and constants but implementation in the learner UI was not verified during this audit.
- **Attestations:** `setRequiresAttestation()` exists in `packages/db/src/tenant/library.ts` and an `/admin/attestations` route exists. Full workflow not audited.

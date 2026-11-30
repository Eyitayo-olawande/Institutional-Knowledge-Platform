# Domain Model

All entities below live in the tenant database (`mantle_tenant_<name>`). The control database holds only tenant-level configuration (see [docs/architecture.md](architecture.md)).

## Authentication

Managed by Better Auth (ADR 0019). Tables follow Better Auth's own schema.

| Table | Purpose |
|---|---|
| `user` | Signed-in accounts; `roles` column holds comma-separated role names |
| `session` | Active sessions, linked to user |
| `account` | OAuth provider links (Google, Microsoft) |
| `verification` | One-time code tokens |

**Sign-up is disabled.** People arrive only via staff import. Development uses seeded fictional people.

## Organisational structure

| Table | Purpose |
|---|---|
| `departments` | Top-level organisational units |
| `units` | Sub-groups within a department |
| `locations` | Physical or virtual work locations |
| `role_levels` | Seniority bands (e.g. Officer, Manager, Director) |
| `structure_names` | Wording overrides for structure labels per tenant |
| `people` | One row per employee; references department, unit, location, role level |
| `employment_events` | Immutable history of join, move, leave, role change events |

`people.status` enum: `active` or `left`. Soft deletion is handled via `left` status plus employment event, not row deletion.

## Knowledge library

### Areas and content types

| Table | Purpose |
|---|---|
| `learning_areas` | Groupings of content (`kind`: common or department) |
| `content_types` | Categories such as Policy, Procedure, Guidance |
| `area_access_grants` | Which role levels can see a given area |

### Library items

| Table | Purpose |
|---|---|
| `library_items` | One row per document or knowledge check; tracks status and visibility |
| `library_item_versions` | Immutable version history; published version is the current body |
| `library_item_files` | Attached files (PDFs, images, video); links to `files` table |
| `files` | Uploaded file metadata; `conversion_status` tracks PDF readiness |

**Item lifecycle:** `draft` → `published` → `retired`. Retired items are never deleted.

**`assessmentOnly` flag:** when `true`, the item shows only the quiz UI when accessed via `?moduleId=`. It has no body or video. It is excluded from Gate 1 view counting. See [docs/learning-model.md](learning-model.md).

**Item visibility:** `area` (accessible to all in the area), `role_level`, or `restricted`.

### Change alerts

When a published item is updated with a `change_classification` of `important` or `critical`, a change alert is raised. Learners who have already viewed the item must acknowledge it before they can complete affected modules.

| Table | Purpose |
|---|---|
| `item_applicability_rules` | Which people must acknowledge an item update |
| `notices` | Notification records for change alerts and other events |
| `delivery_records` | Delivery status per person per notice |

`canCompleteModule()` checks for outstanding change alerts before allowing module completion.

## Learning paths

| Table | Purpose |
|---|---|
| `paths` | A named learning journey; optionally scoped to a department |
| `path_stages` | One of four stage kinds (see [docs/learning-model.md](learning-model.md)) within a path |
| `modules` | A named collection of library items |
| `module_items` | Ordered items within a module |
| `stage_modules` | Ordered modules within a stage |
| `assignment_rules` | Rules that auto-assign a path to people on join or structure change |
| `assignments` | A person's active path assignment, with stage-level progress |
| `module_progress` | Per-person per-module completion record |
| `item_views` | Per-person per-item view record (Gate 1 tracking) |

## Assessments (knowledge checks)

In-module quiz items. Separate from pre-employment aptitude tests.

| Table | Purpose |
|---|---|
| `assessments` | One assessment per `assessmentOnly` library item; holds passing score |
| `assessment_questions` | Questions belonging to an assessment |
| `assessment_options` | Answer options for a question; one option has `is_correct = true` |
| `assessment_attempts` | A person's attempt at an assessment (score, passed/failed) |
| `assessment_responses` | Per-question responses within an attempt |

**Naming conflict:** `deleteQuestion` and `upsertQuestion` are exported from `packages/db/src/tenant/aptitude.ts`. The assessment module uses `deleteAssessmentQuestion` and `upsertAssessmentOption` to avoid collisions.

## Aptitude testing (pre-employment)

Separate from in-module assessments. Used for candidate screening.

| Table | Purpose |
|---|---|
| `candidates` | Pre-employment candidates (not `people`) |
| `aptitude_tests` | A named test with sections and time limits |
| `aptitude_sections` | Sections within a test (`general_aptitude` or `company_knowledge`) |
| `aptitude_questions` | Questions in a section |
| `aptitude_options` | Answer options for a question |
| `aptitude_assignments` | Which candidates are assigned to which test |
| `aptitude_attempts` | A candidate's test attempt |
| `aptitude_responses` | Per-question responses within an attempt |

Candidates authenticate with a PIN, not via Better Auth. PINs are generated and distributed separately.

## Training nominations

| Table | Purpose |
|---|---|
| `training_nominations` | Requests to send a person to external training; status: pending, approved, rejected |

## Activity log

Every data mutation writes to `activity_log`. The `actor` column is `user:<userId>` for person-initiated changes or `system:<script>` for seed/migration scripts. This is a write-once audit trail; no row is ever updated or deleted.

## Wording overrides

| Table | Purpose |
|---|---|
| `wording_labels` | Per-tenant overrides for structural terms (e.g. rename "Department" to "Division") |

Wording is resolved at render time via `t()` with the tenant's label map applied on top of the base translation file.

# Roles, Permissions and Feature Flags

Permissions are enforced server-side on every request. Never rely on client-side hiding alone.

## Roles

Roles are stored as comma-separated strings on the `user.roles` column in the tenant database. One person can hold several roles simultaneously.

| Role | Description |
|---|---|
| `learner` | Standard employee: views library and their own learning path |
| `line_manager` | Learner + views direct reports' team progress |
| `content_owner` | Manages library content and nominates for training |
| `compliance_reviewer` | Reviews compliance status (read-only on library) |
| `learning_administrator` | Full admin access across all features |
| `group_viewer` | Cross-tenant group reporting view (limited scope) |
| `external_learner` | External person with library access only |

## Permission actions

Checked via `requirePermission(action)` in `apps/web/src/server/session.ts`. Redirects to `/` if the signed-in person lacks the action.

| Action | Default roles |
|---|---|
| `library.view` | learner, line_manager, content_owner, compliance_reviewer, learning_administrator |
| `library.edit` | content_owner, learning_administrator |
| `library.all_areas` | learning_administrator |
| `areas.manage` | learning_administrator |
| `paths.edit` | content_owner, learning_administrator |
| `people.view` | learning_administrator |
| `people.import` | learning_administrator |
| `roles.manage` | learning_administrator |
| `structure.manage` | learning_administrator |
| `wording.edit` | learning_administrator |
| `activity.view` | learning_administrator |
| `nominations.manage` | content_owner, line_manager, learning_administrator |
| `candidates.manage` | learning_administrator |
| `reports.view` | learning_administrator |
| `team.view` | line_manager, learning_administrator |

### DB-driven grants override

The static table above is the fallback. The control database can store a grants map (`packages/db/src/tenant/`) that overrides the defaults for a tenant. `loadGrants(db)` loads these at request time; `can(roles, action, grants)` applies them. The override mechanism exists but its admin UI is not yet built (assumed from code structure).

## Feature flags

Per-tenant switches stored in `mantle_control.feature_switches`. Checked via `requireFeature(tenant, feature)`, which redirects to `/` when off.

| Flag | Default | Controls |
|---|---|---|
| `people_import` | **on** | Staff CSV import feature |
| `knowledge_library` | off | Library, modules, learning paths |
| `learning_paths` | off | Structured path assignments |
| `aptitude_testing` | off | Pre-employment aptitude test suite |

Add new flags in `packages/db/src/control/features.ts` (`FEATURES` constant). Unfinished features must default to `false`.

## Enforcement pattern

```ts
// Page or action requires both sign-in and permission:
const ctx = await requirePermission("library.edit");

// Page also requires a feature switch:
await requireFeature(ctx.tenant, "knowledge_library");

// Permission-only check without feature guard:
const ctx = await requirePermission("people.view");
```

Both helpers live in `apps/web/src/server/session.ts`.

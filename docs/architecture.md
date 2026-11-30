# Architecture

## Application structure

Monorepo with npm workspaces (`apps/*` and `packages/*`).

| App / Package | Role |
|---|---|
| apps/web | Customer-facing Next.js app (learner, manager, admin routes) |
| apps/console | Internal admin console for managing tenants (dev only until sign-in exists) |
| apps/worker | Background job processor |
| packages/core | Shared utilities, config loading |
| packages/db | Drizzle schemas, migrations, tenant and control DB clients, all data-access functions |
| packages/documents | Document processing (DOCX/PPTX/XLSX → PDF via LibreOffice) |
| packages/memory | Persistent memory helpers |
| packages/platform | Identity (RBAC), tenancy resolution, notifications, translation, demo data |
| packages/ui | Shared React component library |

## Technology stack

| Layer | Choice | Reference |
|---|---|---|
| Web framework | Next.js (App Router) | ADR 0002 |
| Language | TypeScript, strict mode (`exactOptionalPropertyTypes: true`) | — |
| ORM | Drizzle ORM with PostgreSQL | ADR 0018 |
| Authentication | Better Auth, one instance per tenant database | ADR 0019 |
| Runtime | Node 20+ (`.nvmrc`) | docs/local_development.md |
| File conversion | LibreOffice (`soffice`) for DOCX/PPTX/XLSX → PDF | ADR 0021 |
| Translation | JSON files in `apps/*/messages/<locale>.json`, via `t()` | ADR 0011 |

**Package manager note:** `package-lock.json` is present and all project docs and scripts use `npm`. A `pnpm-lock.yaml` also exists but no `packageManager` field is set and no `pnpm-workspace.yaml` is present. Use `npm` until this is explicitly resolved.

## Database architecture

Every request uses two databases. Never read tenant personal data from the control database or write it there.

### Control database (`mantle_control`)

Holds platform-wide, non-personal configuration:

| Table | Purpose |
|---|---|
| `tenants` | One row per customer; domain, database name, tier, status |
| `plans` | Subscription plans |
| `groups` | Multi-tenant groups (e.g. for group reporting) |
| `releases` | Which release each tenant instance runs |
| `tenant_releases` | Per-tenant release pin |
| `feature_switches` | Per-tenant on/off for optional features |

### Tenant database (`mantle_tenant_<name>`)

One database per customer. All personal and business data lives here. See [docs/domain-model.md](domain-model.md) for the full entity list.

## Tenant resolution

Every request follows this chain before any data is read:

1. Extract the hostname from the request (e.g. `sununigeria.mantle360.com`).
2. Look up the tenant in `mantle_control.tenants` by `domain`.
3. Connect to that tenant's database (pooled per process).
4. Load the authenticated user's session from the tenant database (Better Auth).
5. Check the requested permission via `requirePermission()` or feature flag via `requireFeature()`.

The resolution lives in `apps/web/src/server/session.ts` and `apps/web/src/server/tenant.ts`. Lint rules block direct database drivers outside `packages/db`.

## Key platform modules

| Module | Location | Responsibility |
|---|---|---|
| Identity / RBAC | `packages/platform/src/identity/` | Roles, actions, `can()`, DB-driven grants, Better Auth instances |
| Tenancy | `packages/platform/src/tenancy/` | Tenant record types, control DB helpers |
| Translation | `packages/platform/src/translation.ts` | `t()` lookup with wording-label overrides |
| Notifications | `packages/platform/src/notifications/` | In-app and email notice delivery |
| Demo data | `packages/platform/src/demo/` | Fictional content for local development |

## Open questions

- **Offline support (Epic E8):** ADR 0002 commits to installable PWA with offline modules. Implementation status not verified in this audit.
- **Email provider (ADR 0008):** Unresolved at time of ADR 0019; codes currently go to a local dev outbox file and production cannot send. Status unknown.

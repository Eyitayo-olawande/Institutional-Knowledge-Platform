# Production Deployment

## Infrastructure

| Item | Value |
|---|---|
| Provider | DigitalOcean (London, lon1) |
| Server IP | 134.209.27.242 |
| OS | Ubuntu 22.04 LTS |
| App directory | `/var/www/ikp` |
| Production branch | `claude/reports-insights-phase1` |
| Process manager | PM2 (`ikp-web`, port 4000) |
| Reverse proxy | nginx → `localhost:4000` |
| TLS | Let's Encrypt (auto-renewed by Certbot) |

## SSH access

```bash
ssh root@134.209.27.242
```

Your key: `~/.ssh/id_ed25519`

## Deployment sequence

Run every step in order. Do not skip migrations before rebuilding — the app will crash on start if a migration is missing.

### 1. Pull new code

```bash
cd /var/www/ikp
git pull origin claude/reports-insights-phase1
```

### 2. Run any new tenant migrations

Check which migrations have not been applied yet, then run each in sequence:

```bash
# Find the tenant DB name
psql "$MANTLE_PG_SERVER_URL/mantle_control" -c "SELECT database_name FROM tenants;"
```

Then apply each pending migration (replace `mantle_tenant_sunu` with the tenant DB if different):

```bash
# Example — only run files that are genuinely new since last deploy
psql "postgres://mantle:<password>@localhost:5432/mantle_tenant_sunu" \
  -f packages/db/migrations/tenant/<migration_file>.sql
```

Credentials are in `/var/www/ikp/.env` (`MANTLE_PG_SERVER_URL`). Never commit them.

### 3. Rebuild

```bash
npm run build
```

> The server has 512 MB RAM. If the build fails with an out-of-memory error, increase swap first:
> ```bash
> sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
> ```

### 4. Restart the app

```bash
pm2 restart ikp-web
pm2 save
```

### 5. Verify

```bash
pm2 status         # ikp-web should show "online"
curl -I http://localhost:4000   # should return HTTP 200 or 302
```

Then check https://sununigeria.mantle360.com in a browser.

## Rollback

```bash
cd /var/www/ikp
git log --oneline -10          # find the last good commit
git checkout <commit-hash>     # detach to that state
npm run build
pm2 restart ikp-web
```

To fully revert: `git checkout claude/reports-insights-phase1` and repeat the deploy from the previous commit.

## Other PM2 processes on this server

| Name | Purpose |
|---|---|
| `strapi` | CMS / content API |
| `webhook` | Git webhook listener |

## Deployment for this release (Phase 2 + Phase 3)

This release adds two new migrations that must run once against `mantle_tenant_sunu`:

```bash
psql "postgres://mantle:<password>@localhost:5432/mantle_tenant_sunu" \
  -f packages/db/migrations/tenant/0024_structure_archive.sql

psql "postgres://mantle:<password>@localhost:5432/mantle_tenant_sunu" \
  -f packages/db/migrations/tenant/0025_configurable_roles.sql
```

What they do:
- **0024**: adds `archived_at` column to `departments`, `units`, `role_levels`
- **0025**: creates `tenant_roles` table and seeds 7 system roles — the app will crash on start if this is missing

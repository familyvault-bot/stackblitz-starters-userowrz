# Runtime Configuration

## Known from source

- Worker runtime: Cloudflare Workers.
- D1 binding name: `DB`.
- Origin variable: `APP_ORIGIN`.
- Deployment/source type: single embedded HTML/JavaScript Worker plus JSON API.
- The source references the `/api/` route family but does not establish the public domain or deployment routes.

## Not established

- Worker name.
- Account or database identifier.
- Database name.
- Whether `APP_ORIGIN` is configured.
- Routes and custom domains.
- Compatibility date.
- Whether an authoritative Wrangler configuration exists.
- Deployment or source-control location.

## Access result

No Wrangler executable, Wrangler configuration, Cloudflare credential variable, or D1 binding metadata was available in this workspace. No secret value was requested or inspected.

**Last verified:** 2026-12-12.

**References:** `../deployed-source/FamilyVault_worker_0097f665.js`.

**Unresolved items:** Every runtime configuration field listed above.

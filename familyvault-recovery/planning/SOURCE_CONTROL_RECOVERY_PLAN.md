# Source-Control Recovery Plan

## Objective

Recover deployed revision `0097f665` into source control without changing production or D1.

## Required evidence

- Destination repository or a GitHub-accessible copy.
- Exact `worker.js` revision.
- `wrangler.jsonc`.
- Existing package metadata and migration files.
- Cloudflare binding names with secret values withheld.
- Migration history and deployment procedure.

## Recovery sequence

1. Preserve the exact deployed source and checksum in a recovery branch or isolated artifact repository.
2. Confirm the checksum matches the deployed revision source before splitting files.
3. Recover and review schema/migration history before adding migrations.
4. Separate embedded UI and API source only after behavior is captured and tests exist.
5. Create a preview/test D1 environment for read and mutation tests.
6. Commit implementation changes only after rollback and privacy review.
7. Deploy only through an explicitly approved production process.

## Rollback requirements

- Retain the unchanged deployed source.
- Record the deployed revision and Worker/D1 compatibility.
- Revert application code independently from D1 changes.
- Use migration rollback or forward-fix evidence; do not assume one SQL statement reverses production data.

**Last verified:** 2026-12-12.

**References:** `../deployed-source/FamilyVault_worker_0097f665.js`, `../audits/AUDIT_0097f665.md`.

**Unresolved items:** Destination repository access and complete Wrangler/migration files.

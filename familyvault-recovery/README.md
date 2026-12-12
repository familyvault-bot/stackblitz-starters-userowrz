# FamilyVault Recovery Package

This directory is an isolated, read-only recovery package for deployed FamilyVault revision `0097f665`.

## Authoritative artifacts

- `deployed-source/FamilyVault_worker_0097f665.js` contains the exact attached recovered deployed source; only the `.txt` suffix was removed.
- `audits/AUDIT_0097f665.md` contains the accepted technical baseline.
- `Hunter_McCabe_Family_Tree_FULL_SOURCE_NOTES_6.xlsx` is the master genealogy authority. It defines six evidence areas: family flowchart, person histories, confidential medical notes, Australia-wide BDM audit, sources/research log, and relationship register. The attachment is 37,506 bytes and its SHA-256 is `b0d011c8f85f67d9a0a2ec14d203fd561f7b33f496c59f857892db21f6f7d7ec`; private workbook details are not copied into this package.

## Worker integrity status

The deployed revision has one verified executable representation with two line-ending representations:

- **Canonical future source-control representation (LF):** 29,595 characters, 29,615 UTF-8 bytes, 38 LF line breaks, trailing newline, SHA-256 `98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623`.
- **Preserved recovery/upload artefact (CRLF):** 29,653 UTF-8 bytes, 38 CRLF line breaks, trailing newline, SHA-256 `375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6`.

Converting the complete deployed LF module to CRLF produces exactly the preserved 29,653-byte recovery artefact and hash. No executable/source-code difference was found. Phase 2 Worker-source integrity is therefore passed. The CRLF recovery artefact remains unchanged.

Cloudflare reports that the applicable API does not expose a usable script etag for this integrity check. Use the established SHA-256 values above; do not treat an etag as the source-integrity gate.

## Local preview correction

`local-preview/worker.js` is a generated LF derivative for local preview/test work only. It fixes the source-confirmed submissions INSERT arity mismatch using the 11-column list supplied in the Cloudflare transfer evidence. The source SQL migration file is not present locally, so the column list was not independently read from that file. The preserved production Worker remains unchanged; do not deploy the preview derivative.

The local recovery suite currently passes 18/18 tests; the separate committer suite passed 121/121 during this session. These are local unit tests only, not D1 or deployed Worker tests.

Other source-confirmed route, role, approval, candidate, privacy, and branch concerns are catalogued in `audits/PHASE_2A_SOURCE_RECONCILIATION.md`; they remain unmodified pending schema and workflow review.

## Documentary files

- `governance/` records evidence, privacy, and AI operating rules.
- `planning/` records safe implementation phases, source-control recovery, and missing information.

These documents are planning evidence, not replacement code or migration instructions.

## Resume instructions

A future AI should:

1. Verify the deployed source checksum against the authoritative revision.
2. Obtain the source-controlled destination, Wrangler configuration, and migration/schema evidence.
3. Inspect D1 schema and constraints without exposing secrets or live private records.
4. Follow Phase 0 and remain read-only until a verified isolated preview environment exists.
5. Do not infer unresolved genealogy or promote candidates.
6. Preserve auditability and rollback at every step.

## Production status

No production change, D1 change, migration, deployment, remote push, or production endpoint mutation occurred while creating this package.

## Live repository audit

- Local branch: `familyvault-preview-recovery`.
- Existing committer suite: 121 tests passing.
- Recovery Phase 2A suite: 12 tests passing.
- Master workbook: present, 37,506 bytes, SHA-256 `b0d011c8f85f67d9a0a2ec14d203fd561f7b33f496c59f857892db21f6f7d7ec`.
- Workbook sheets: family flowchart, person histories, confidential medical notes, Australia-wide BDM audit, sources/research log, and relationship register.
- Original CRLF Worker artefact remains unchanged.
- No production destination `wrangler.jsonc`, migration, or Worker implementation files are present in this checkout.

**Last verified:** 2026-12-12.

**Unresolved items:** Actual D1 schema/configuration, source-control destination, live runtime behavior, and reconciliation of the workbook with future D1 rows.

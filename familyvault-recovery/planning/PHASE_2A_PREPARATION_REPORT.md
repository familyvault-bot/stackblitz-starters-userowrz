# Phase 2A Local Preview Preparation Report

## Scope

This report records local-only preparation completed against the authoritative deployed revision `0097f665-2793-4f51-96b7-37ef18605cdc`. It does not claim production access or runtime deployment.

## Wrangler reconciliation

The supplied runtime evidence establishes:

- Worker name: `hunter-mccabe-family-tree`
- Compatibility date: `2026-12-10`
- D1 binding: `DB`
- Production D1 name: `hunter-mccabe-family-tree`
- `APP_ORIGIN` configured
- `OWNER_ADMIN_EMAIL` configured as plain text
- workers.dev enabled
- No custom domains or cron schedules
- No static assets
- Observability enabled
- No secret_text bindings

The authoritative `hunter-mccabe-family-tree/wrangler.jsonc` is not present in the accessible workspace. Therefore exact file-by-file mismatches cannot be established. No mismatch is inferred.

## Migration baseline verdict

**NOT_SAFE_AS_BASELINE**

The migration `hunter-mccabe-family-tree/migrations/0001_existing_schema.sql` and the recovered D1 CREATE TABLE metadata are not available together in this workspace. A table, column, constraint, index, trigger, or positional-SQL comparison cannot be completed.

## Source-control inventory

Authoritative implementation files documented for the destination but absent locally:

- `worker.js`
- `wrangler.jsonc`
- `package.json`
- `migrations/0001_existing_schema.sql`
- `README.md`
- `.github/copilot-instructions.md`

Local recovery files are documentary or test-only. The current `.gitignore` covers dependencies, build output, local env files, and common secrets. `.env*.local` is ignored.

## Sensitive/unsafe scan

No secret value or authenticated URL was copied into the recovery package. The recovered Worker source contains binding and route references only. Local preview fixtures use `.invalid` domains and synthetic identifiers.

No personal names, dates, places, relationships, or medical details from the workbook were used in fixtures.

## Local files

- `familyvault-recovery/preview/wrangler.preview.jsonc`
- `familyvault-recovery/preview/preview-guard.mjs`
- `familyvault-recovery/fixtures/synthetic-fixtures.json`
- `familyvault-recovery/local-preview/prepare-worker.mjs`
- `familyvault-recovery/local-preview/worker.js`
- `familyvault-recovery/schema/submissions-columns.transfer-evidence.json`
- `familyvault-recovery/tests/phase2a.test.mjs`
- `familyvault-recovery/tests/submissions-insert-regression.test.mjs`

The `.gitattributes` rule remains planned only; no root or recovery `.gitattributes` file currently exists.

## Preview design

The proposed preview uses a distinct Worker name, synthetic `.invalid` origin, preview environment marker, synthetic database identifier placeholder, and no production route. The preview configuration must be provisioned only after a genuinely new non-production D1 database and preview Worker are available.

The guard fails closed when:

- `FAMILYVAULT_ENV != preview`
- Worker name equals the production name
- missing production database ID comparison input or preview database ID equals it
- missing production APP_ORIGIN comparison input or preview origin equals it
- preview origin is missing or not synthetic
- preview database ID is unresolved or a placeholder

No convenience fallback weakens these checks.

The comparison inputs are required by the local guard but are intentionally absent from `wrangler.preview.jsonc`; any future preview runner must supply them from a protected, non-committed source before it may proceed.

## Synthetic fixture summary

Fixtures cover synthetic admin/member/pending accounts, approved/candidate/private person records, approved/candidate relationships, pending/approved/rejected submissions, audit records, tree metadata, evidence statuses, and visibility states.

## Test status

The isolated local recovery tests verify source hash normalization, 11-column submission shape evidence, allowlists, candidate separation, synthetic IDs, self-link/cycle/duplicate-link helpers, preview guard behavior, absence of production D1 UUIDs in preview/test files, and the submission arity correction. The current suite result is 18/18 passing.

These tests do **not** execute against D1 or the deployed Worker. The separate committer suite result is 121/121 passing.

## Submission INSERT reconciliation

The preserved Worker source has a `submissions` INSERT with 12 placeholders and 12 bound values. The Cloudflare transfer evidence supplied for this phase lists 11 `submissions` columns. The exact migration file is not available in the local workspace, so this comparison relies on the supplied column-list evidence rather than direct inspection of the SQL file.

A separate `local-preview/worker.js` derivative removes one placeholder and its corresponding trailing null, preserving the other source bytes after LF normalization. It is 29,608 bytes with SHA-256 `78b13743beab7becd2cf912bd2f2ab27569af9aef5a1e42fb67effbde50ac178`. `local-preview/prepare-worker.mjs` verifies the preserved source checksum and canonical LF hash before generating the derivative. The preserved recovery Worker remains unchanged. This correction is local-only and not deployed.

## Worker integrity

- CRLF recovery SHA-256: `375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6`
- LF canonical SHA-256: `98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623`
- The recovered CRLF Worker remains unchanged.

**Last verified:** 2026-12-12.

**References:** Recovered Worker revision, Phase 1 audit, workbook evidence rules, and this isolated local preparation.

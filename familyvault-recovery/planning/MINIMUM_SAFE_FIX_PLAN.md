# Minimum Safe Fix Plan

This plan contains no production-ready replacement code.

## Phase 0: evidence and source control

**Exact problem:** The deployed Worker is a coupled monolith and the recovery revision is not confirmed in source control.

**Risk:** Untraceable changes, difficult rollback, and loss of exact deployed behavior.

**Intended behavior:** Preserve the deployed artefact, repository source, migration history, and release revision.

**Required evidence:** Destination repository, Wrangler configuration, migration history, and deployed commit/revision mapping.

**Approach:** Store the exact source and audit, then recover UI, handler, and schema files separately.

**Tests:** Integrity checksum; source/revision comparison; repository clean state.

**Rollback:** Retain unchanged revision `0097f665` and do not alter production until approved.

**Production gate:** Source-control owner approval plus confirmed rollback target.

## Phase 1: schema and configuration

**Exact problem:** Table layouts and constraints are unknown.

**Risk:** Positional inserts, duplicate records, broken foreign links, and unsafe migrations.

**Intended behavior:** Documented, constraint-backed D1 schema.

**Required evidence:** `wrangler.jsonc`, migration files, `PRAGMA`/schema export, live non-sensitive row metadata.

**Approach:** Inventory D1 in an isolated or read-only investigation context; propose migrations only after conflicts are resolved.

**Tests:** Clean-schema migration, constraints, duplicate rejection, foreign-key behavior, JSON shape, rollback.

**Rollback:** Stop migrations and restore the previous migration snapshot.

**Production gate:** Explicit schema owner approval.

## Phase 2: isolated preview

**Exact problem:** No isolated test environment is confirmed.

**Risk:** Direct testing could alter production genealogy or sessions.

**Intended behavior:** Separate preview Worker and test D1.

**Required evidence:** Preview deployment capability and test database provisioning.

**Approach:** Copy only approved synthetic fixtures; never export private production records.

**Tests:** Route, auth, privacy, approval, transaction, and export test matrix.

**Rollback:** Delete/disable preview resource and preserve test data outside production.

**Production gate:** Security and privacy test sign-off.

## Phase 3: security, privacy, and integrity

Fix in priority order:

1. Member role access versus `/api/tree`.
2. Privacy-safe exports.
3. Atomic submission approval.
4. Candidate/evidence separation.
5. Submitted-field allowlisting.
6. Origin/CSRF verification.
7. Duplicate and referential constraints.
8. JSON 400/409/422 handling.
9. Audit coverage and CSP consistency.

**Rollback:** Revert only the approved preview/release bundle and restore schema data from a verified snapshot.

**Production gate:** Separate admin, privacy, and rollback approval.

## Phase 4 onward

Restore member access/Admin controls, improve branch/cycle behavior, implement candidate review, then expand biography/research features. Autonomous research and AI features are deferred until evidence, privacy, and review controls are operational.

**Last verified:** 2026-12-12.

**References:** `../audits/AUDIT_0097f665.md`, deployed Worker source, and governance documents.

**Unresolved items:** D1 schema/configuration, repository location, live record validation, role intent, and workbook-to-D1 reconciliation.

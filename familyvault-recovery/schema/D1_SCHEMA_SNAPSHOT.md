# D1 Schema Snapshot

## Authority

No authoritative D1 connection or Wrangler configuration was available in this workspace.

## Discovery status

No `CREATE TABLE` definitions or complete column/type definitions can be claimed from a locally inspected migration file.

The Worker references these application tables:

- `users`
- `sessions`
- `people`
- `parent_links`
- `metadata`
- `rate_limits`
- `audit_log`
- `health_history`
- `submissions`

The Cloudflare transfer details supplied for this phase additionally report that the `submissions` table has 11 columns in the following order: `id`, `submitted_by`, `type`, `payload`, `rationale`, `evidence_status`, `status`, `created_at`, `reviewed_by`, `reviewed_at`, `review_note`.

Transfer-reported schema facts (not independently checked against the absent SQL file): only `sessions.user_id -> users.id` has an explicit foreign key; no explicit application indexes or triggers were reported; other foreign keys were not reported for parent links, health history, submissions submitter, audit actor, or linked person.

Additional tables remain unknown.

## Required read-only evidence

When authoritative access is granted, capture only:

- `sqlite_master` rows for application tables
- `PRAGMA table_xinfo`
- primary-key, unique-key, foreign-key, and index metadata
- trigger definitions
- migration-history tables
- non-secret table names and aggregate counts

Do not copy password values, session values, CSRF values, private living-person data, or medical records.

**Last verified:** 2026-12-12.

**References:** Deployed revision `0097f665` Worker source and recovery audit.

**Unresolved items:** Exact CREATE TABLE text, column types/nullability/defaults, primary and unique constraints, complete foreign key definitions, indexes, triggers, and direct comparison with `migrations/0001_existing_schema.sql`.

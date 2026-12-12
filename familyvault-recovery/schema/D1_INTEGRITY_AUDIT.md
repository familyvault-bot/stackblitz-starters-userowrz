# D1 Integrity Audit

## Authority

No authoritative D1 database was accessible. No queries that read or mutate production data were executed.

## Known integrity risks from Worker source

- Positional inserts are used for users, people, parent links, sessions, and submissions.
- Approval data changes, metadata changes, submission status changes, and audit inserts are separate statements.
- Duplicate people, duplicate parent links, orphan references, self-links, invalid roles/statuses, and evidence/visibility values depend on unknown D1 constraints.
- Malformed JSON handling depends on actual stored values and application parsing behavior.

## Transfer-reported existing-schema weaknesses

The supplied Cloudflare inspection reports:

- The only explicit foreign key is `sessions.user_id -> users.id`.
- No foreign keys were reported for parent/child links, health-history person, submission submitter, audit actor, or user linked person.
- No explicit application indexes or triggers were reported.
- There is no existing D1 migration ledger.

These are transfer-reported observations, not independently inspected from the D1 system tables or the absent schema SQL file.

The supplied `submissions` column list contains 11 columns. The preserved Worker uses 12 placeholders and binds 12 values for submission creation; a local-only regression and corrected derivative now record this discrepancy.

## Privacy-safe checks deferred

The following can be performed after read-only D1 access:

- Total row counts by table
- Duplicate person/key counts
- Duplicate parent/child pair counts
- Orphan parent/child reference counts
- Self-link and cycle counts
- Malformed JSON counts
- Evidence-status, visibility, role, and submission-status frequencies
- Metadata keys and non-sensitive values
- Pending-submission count

No row identities or private field values should be included in the report.

**Last verified:** 2026-12-12.

**References:** Deployed revision `0097f665` audit and source.

**Unresolved items:** Every live integrity measurement.

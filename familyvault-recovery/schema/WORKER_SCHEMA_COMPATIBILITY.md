# Worker/Schema Compatibility

## Positional SQL statements requiring exact schema validation

The deployed source contains positional SQL that must match deployed column order:

- `INSERT INTO users VALUES(?,?,?,?,?,?,?,?,?,?)`
- `INSERT INTO sessions VALUES(?,?,?,?,?,?)`
- `INSERT INTO people VALUES(?,?,?,?,?,?,?)`
- `INSERT INTO parent_links VALUES(?,?,?,?)`
- `INSERT INTO submissions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)` in preserved deployed source
- `INSERT INTO audit_log VALUES(?,?,?,?,?,?,?,?)`
- `INSERT INTO rate_limits VALUES(?,?,1)`

## Submissions arity defect

The preserved deployed Worker has 12 placeholders and binds 12 values for submission creation. The Cloudflare transfer evidence supplied with this phase reports 11 columns in `submissions`, in this order: `id`, `submitted_by`, `type`, `payload`, `rationale`, `evidence_status`, `status`, `created_at`, `reviewed_by`, `reviewed_at`, `review_note`.

The migration file itself was not present in the local workspace, so this is verified against the preserved Worker and the provided schema column-list evidence, not by opening `0001_existing_schema.sql`.

The smallest supported correction is to bind 11 values in the same order: submission ID, submitter ID, type, JSON payload, rationale, evidence status, pending status, creation time, then three null values for reviewer ID, review time, and review note. Do not change the schema to fit the 12-value code.

`local-preview/worker.js` is a generated, local-only derivative with the extra SQL placeholder and extra trailing `null` removed. The preserved deployed Worker is unchanged. The derivative is not approved for production deployment.

## Compatible facts from source only

- The source uses the binding `env.DB`.
- The source assumes specific names and aliases for users, sessions, people, links, metadata, submissions, audit logs, and health history.
- The source assumes `metadata.key='tree_version'`.
- The source assumes submission payload JSON is readable as `s.payload`.
- The source assumes people data is JSON stored in `people.data`.

## Cannot be established

- Whether table column counts match each positional insert.
- Whether every named column exists with the assumed type.
- Whether constraints and indexes protect the rows.
- Whether existing rows conform to source assumptions.
- Whether malformed JSON exists.

**Last verified:** 2026-12-12.

**References:** Deployed revision `0097f665` source and recovery audit.

**Unresolved items:** Complete D1 schema and live record compatibility.

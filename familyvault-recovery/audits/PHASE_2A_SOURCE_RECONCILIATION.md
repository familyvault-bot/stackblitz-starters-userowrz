# Phase 2A Source Reconciliation

## Evidence scope

- Deployed code evidence: `../deployed-source/FamilyVault_worker_0097f665.js`, preserved unchanged and checksum-verified.
- Schema evidence: Cloudflare transfer details supplied in the project conversation.
- The transferred `migrations/0001_existing_schema.sql`, `wrangler.jsonc`, README, package file, and Copilot instructions are not present in the local workspace. No claims below imply those files were directly opened.

## Submissions INSERT

**Invariant:** Every `INSERT INTO submissions` must name/target exactly the deployed schema's 11 columns in the documented order and bind exactly 11 values.

**Confirmed from preserved Worker:** `POST /api/submissions` has 12 SQL placeholders and 12 bound values.

**Schema evidence supplied for this phase:** 11 columns: `id`, `submitted_by`, `type`, `payload`, `rationale`, `evidence_status`, `status`, `created_at`, `reviewed_by`, `reviewed_at`, `review_note`.

**Smallest local correction:** The local-preview derivative removes one placeholder and one trailing `null`. The three remaining nulls map to reviewer ID, review time, and review note. It preserves all preceding fields and their order.

**Tests:** `tests/submissions-insert-regression.test.mjs` verifies the preserved-source defect, schema column count, corrected SQL/bind count and order, and that the local derivative differs from canonical source only by these two intended arity substitutions.

**Boundary:** No schema file was locally available, no D1 execution occurred, and the correction is not deployed.

## Other confirmed Worker findings

These are source-confirmed in the preserved Worker. They have not been changed in this focused step:

| Finding | Source evidence | Safe next handling |
|---|---|---|
| UI export path mismatch | PAGE requests `/api/export`; backend implements `/api/admin/export` | Add a route-contract test and change only the preview UI once role presentation is addressed |
| Member tree access mismatch | `/api/tree` rejects non-admin roles; PAGE presents approved-account access and invokes tree load | Do not grant member access until intended scope and privacy filtering are defined |
| Registration has no form | `POST /api/register` exists; PAGE has sign-in form only | Add access-request UX only after behavior/status wording is decided from product policy |
| Admin controls missing | Admin endpoints exist; PAGE shows only export and privacy text | Add controls with explicit role checks and auditable actions after safe workflow design |
| Approval not atomic | Data writes, tree-version change, audit, and submission state are separate D1 calls | Requires actual D1 batch/transaction support and schema testing |
| Arbitrary update merge | `update_person` merges all submitted `p.changes` into person JSON | Requires field allowlist and evidence/privacy policy before changing semantics |
| Candidate promotion risk | Add-person defaults visibility to `approved_family`; parent-link approval hardcodes that visibility | Must preserve candidate state and require explicit evidence-aware decision |
| Raw export | Admin export selects raw people, links, submissions, and audit rows | Must define sensitive-field filtering and export audit policy |
| Branch closure | Branch filter repeatedly traverses each connected parent-child edge | Add graph fixtures and agree desired branch boundary before changing algorithm |
| Link integrity | Source has no explicit self-link, cycle, or duplicate-link checks before insert | Actual D1 constraints are unavailable; add application-level validation only after schema review |
| Evidence-state validation | Submission evidence status is accepted as client text; update merges arbitrary changes | Preserve distinct statuses; do not permit evidence escalation |
| Living/medical privacy | `safePerson()` removes health/medical; non-admin redaction exists but tree is admin-only; export bypasses filtering | Keep living/minor private and medical out of ordinary responses/export |

This list does not assert runtime exploitation or live database contents. D1 enforcement remains unknown except for the transfer-provided schema facts recorded in `../schema/D1_INTEGRITY_AUDIT.md`.

## Recovery representation

- Canonical LF SHA-256: `98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623`
- Preserved CRLF SHA-256: `375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6`
- Local preview derivative is regenerated from the CRLF evidence only after both source hashes pass.

**Last verified:** 2026-12-12.

**References:** Preserved Worker, Cloudflare transfer details supplied for this phase, and local regression test source.

**Unresolved items:** Direct access to the exported source/configuration files; full schema types/constraints/indexes; D1 integrity and atomicity behavior.

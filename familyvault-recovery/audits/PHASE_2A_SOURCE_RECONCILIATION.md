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

## Priority 2: `/api/tree` role and UI contract

**Current source contract:** `/api/tree` first requires an approved, unexpired authenticated session, then returns `403 Admin required` for every role other than `admin`. Synthetic Worker-fetch tests confirm anonymous requests receive 401, member/contributor sessions receive 403 before any people query, and admin requests reach the tree query.

**Front-end expectation:** After either `/api/me` succeeds or the login request succeeds, the embedded page calls `showApp()` and then `load()`. `load()` requests `/api/tree` and calls `render()` only after that request succeeds. Home, Family tree, People, and Research navigation is present without role-specific frontend gating. Because the API helper throws on non-2xx responses, a member/contributor cannot complete the post-login tree load. The login handler writes the error to the login message node after `showApp()` has hidden that section; the boot path unhides the login section but leaves the app section visible.

**Privacy evidence:** `safePerson()` always removes `health` and `medical`; for non-admin roles it also removes `birth`, `dob`, `places`, and `life` for living people. It does not filter records by `privacy`, `visibility`, or `evidenceStatus`; the tree helper maps every person and parent link. Therefore `safePerson()` alone is not a sufficient policy for exposing the tree to non-admin users. A broader route would require explicit handling of restricted/private people, candidate and unresolved evidence, and relationships, while preserving all evidence states.

**Decision status: DEFERRED PENDING PRODUCT/POLICY DECISION.** Existing project material describes approved-member access and a family-facing tree, but does not establish which records or relationships ordinary members/contributors may see.

- **Interpretation A — intentionally admin-only:** Preserve the route restriction and later align the interface so a member is not led into a tree load they cannot perform. This keeps the current server boundary but limits ordinary members' genealogy access.
- **Interpretation B — approved member/contributor tree access:** Add access only with a documented visibility policy and server-side filtering. Merely removing the admin check while relying on `safePerson()` could expose restricted/private identities, candidate/unresolved records, or links; medical values are currently removed by the helper, but no broader record-level privacy policy is encoded there.

No access-control or UI behavior was changed in Priority 2. Tests use synthetic IDs and synthetic placeholder values only.

## Priority 3: registration endpoint and PAGE contract

**Current UI:** The embedded PAGE has only a sign-in form; it has no registration form, button, link, or request-access flow. It contains no pending-registration explanation. A pending account attempting sign-in receives the generic `Invalid sign-in` response.

**Current backend contract:** `POST /api/register` is implemented. A provided Origin must exactly match `APP_ORIGIN`, but a missing Origin is accepted. A mismatch or exhausted limit returns 429 `Request blocked`. The endpoint rate-limits by `cf-connecting-ip` (falling back to `unknown`) to 5 attempts per 3,600 seconds; the rate-limit check occurs before input validation. Email must be nonempty and is trimmed/lowercased; `displayName` must be truthy and is truncated to 100 characters; password must be at least 12 characters. The password is stored as a salted PBKDF2-SHA-256 hash with 100,000 iterations. No email-format validation is present in this route.

A successful request inserts a `member` with `pending` status and returns HTTP 201 `{ "status": "pending" }`. It does not create a session or set an authentication cookie. `/api/login` only accepts accounts whose status is `approved`, so a newly registered account cannot authenticate until an Admin approves it through the Admin member-approval route. Approval retains the `member` role; it does not elevate the account. Pending sign-in failures are not distinguished from other invalid sign-ins.

**Security evidence:** Tests exercise matching, mismatched, and absent Origin behavior; the fifth/sixth request boundary; required fields and password length; pending status; lack of automatic authentication; generic pending sign-in failure; and successful Admin approval followed by member login. Registration stores a password hash and source contains no credential logging. Tests and mock accounts use synthetic values only.

**Product decision: DEFERRED PENDING PRODUCT/POLICY DECISION.** The source and existing audit establish that the endpoint exists and that the UI is absent, but do not establish whether the route is intended as a user-visible self-registration flow or retained capability for invitation/Admin-mediated provisioning. The prior audit recommends either adding registration/access-request and Admin controls or removing unsupported routes; it does not choose between them.

- **Interpretation A — self-registration intended:** Add a user-facing, privacy-reviewed request flow that clearly explains pending review and does not imply immediate access.
- **Interpretation B — invitation/Admin-mediated:** Keep registration out of the public UI and decide whether the route should remain reachable or be retired in a future, authorized change.
- **Interpretation C — unresolved intent:** Keep current behavior unchanged until the product owner decides whether new accounts may self-request access, who can approve them, and what the pending-user experience should say.

No registration UI or backend behavior was changed. Even after approval, member login still encounters the Priority 2 `/api/tree` authorization mismatch; this priority does not change that separate contract.

## Priority 4: Admin PAGE and backend contract

The preserved Worker has eight routes guarded by `me.role==='admin'` after the shared approved-session check. GET routes do not call `mutateOK`; POST mutations require Admin role plus `mutateOK`, which checks matching CSRF token and `originOK` (a missing Origin is accepted). The owner setup path returns 404 before session lookup and performs no operation.

| Route | Method / gate | Classification and behavior | Audit behavior | PAGE control |
|---|---|---|---|---|
| `/api/tree` | GET, authenticated Admin | Sensitive family read; `safePerson()` omits `health`/`medical`, but Admin receives all people and parent links | None | Family Tree/People sections load this outside Admin view |
| `/api/health/summary` | GET, authenticated Admin | Lower-risk aggregate read, still health-sensitive; groups counts by branch, generation, condition category, and evidence status; no person ID returned | None | None |
| `/api/health/private` | GET, authenticated Admin | Sensitive medical/health-history read (`SELECT *`) | `read_sensitive` audit before query | None |
| `/api/admin/members` | GET, authenticated Admin | Sensitive account read: email, display name, role, status, creation time | None | No member list |
| `/api/admin/members/:id/(approve\|reject\|suspend)` | POST, Admin plus CSRF/Origin check | Mutation: changes account status; reject/suspend also delete sessions | User-action audit after writes | No pending account review or status controls |
| `/api/admin/submissions` | GET, authenticated Admin | Sensitive read: full submission rows and parsed proposed payload | None | No submission queue |
| `/api/admin/submissions/:id/(approve\|reject)` | POST, Admin plus CSRF/Origin check | Mutation: applies supported genealogy change on approval and updates submission status | Approval invokes `approve` audit inside `applySubmission`; rejection audits after status update | No approval/rejection controls |
| `/api/admin/export` | GET, authenticated Admin | Sensitive export of raw people, parent links, submissions, and audit rows | `export` audit before reads | One “Download genealogy export” button; preserved PAGE calls historical `/api/export`, while the local derivative uses `/api/admin/export` after Priority 1 |
| `/api/owner/setup` | Any request immediately returns 404 | Dead/disabled; no read or mutation | None | None |

`POST /api/submissions` is a separate authenticated, CSRF-checked, rate-limited member submission intake route; it inserts pending submissions and audits `submit`. It is not an Admin-only endpoint, but feeds the Admin review endpoints above. There is no dedicated audit-history API; audit rows are only included in `/api/admin/export`.

**Exact Admin view:** The Admin navigation/view is not role-gated in PAGE, so authenticated non-admins can see the same section; backend role checks remain authoritative and reject their protected requests. The section has static “Administration” and “Privacy boundary” cards, explanatory text saying member approvals, submissions, and audit history remain protected Admin functions, and exactly one control: “Download genealogy export.” It has no member listing/actions, pending account review, submission list/review, approval/rejection, health summary/private view, or audit-history view. The export control is already present; the other capabilities are backend/UI contract gaps.

**Audit gaps:** No audit record is written for tree reads, aggregate health summary reads, member listing, or submission listing. Private health reads and exports are audited before data reads. Member status changes are audited after status/session writes. Submission approvals audit after genealogy writes but before final submission status update; rejection audits after status update. These ordering and coverage facts identify partial-write/audit gaps without changing behavior. Export also returns raw person data rather than applying `safePerson()`.

**Exposure decision:** Existing governance establishes that sensitive exports require explicit Admin action and auditing; this matches the existing export control. It does not establish that private health, member-management, submission-review, or audit-history controls should be added to PAGE. The PAGE text describes member approvals/submissions/audit as Admin functions, but does not define the UI workflow, visibility, or approval policy. Those missing controls are **DEFERRED PENDING PRODUCT/POLICY DECISION**. The aggregate health summary is lower risk than raw health records but remains health-sensitive and has no current PAGE control. Owner setup remains disabled. No controls or backend behavior were changed; tests use source assertions and no real family/medical data.

## Recovery representation

- Canonical LF SHA-256: `98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623`
- Preserved CRLF SHA-256: `375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6`
- Local preview derivative is regenerated from the CRLF evidence only after both source hashes pass.

**Last verified:** 2026-12-12.

**References:** Preserved Worker, Cloudflare transfer details supplied for this phase, and local regression test source.

**Unresolved items:** Direct access to the exported source/configuration files; full schema types/constraints/indexes; D1 integrity and atomicity behavior.

## Recovery continuation checkpoint

### Priority status

- Priority 1: **COMPLETE AND VALIDATED**
- Priority 2: **DEFERRED PENDING PRODUCT/POLICY DECISION**
- Priority 3: **DEFERRED PENDING PRODUCT/POLICY DECISION**
- Priority 4: **BLOCKED / DOCUMENTED BUT NOT VALIDATED**
- Priorities 5–10: **NOT STARTED**

Priority 4 inventory and analysis are preserved above. Its first targeted test execution had 1 pass and 2 assertion failures; those assertions were corrected. `node --check` and `git diff --check` for the Priority 4 changes passed. The corrected `admin-ui-contract.test.mjs` rerun was blocked by the runtime with: “A later permission denial still binds this targeted test rerun.” Do not characterize that test as passing. The full recovery suite and committer suite have not been run after adding the Priority 4 test.

The last fully completed test baseline before Priority 4 was recovery **26 passed, 0 failed** and committer **121 passed, 0 failed**; `git diff --check` passed. This baseline does not validate Priority 4.

### Next-session gate

First run:

```sh
node --test familyvault-recovery/tests/admin-ui-contract.test.mjs
```

Only if it passes, run `cd familyvault-recovery && npm test`; only if that suite passes, run `cd familyvault-committer && npm test`; then run `git diff --check`. Priority 5 must not begin until the targeted test and complete recovery suite pass.

### Integrity and environment

- Branch: `familyvault-recovery-package`; worktree contains local recovery-package changes only.
- Local derivative: 29,614 bytes; SHA-256 `cc434398887d6b200004ac22908be5b4eaf5d17c599597376c7f37a63263be76`.
- Preserved CRLF Worker: 29,653 bytes; SHA-256 `375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6`.
- Canonical LF SHA-256: `98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623`.
- The preserved Worker remains unchanged. No production, D1, Cloudflare, or PR changes occurred. The PR was last observed open and was not touched. The derivative is local-only; no preview deployment occurred.
- Global Evidence Library: **PROPOSED / READ-ONLY ARCHITECTURE ANALYSIS COMPLETED / IMPLEMENTATION NOT YET VERIFIED**.
- Genealogy and privacy rules remain unchanged.

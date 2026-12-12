# Phase 2 Test Matrix

## Source integrity

### T-29 — Deployed Worker representation integrity

**Purpose:** Verify that source-control and recovery representations correspond to the authoritative deployed revision.

**Required checks:**

1. Verify the canonical LF representation:
   - line endings: LF
   - size: 29,615 UTF-8 bytes
   - newline count: 38
   - CRLF count: 0
   - trailing newline: yes
   - SHA-256: `98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623`

2. Verify the preserved CRLF recovery/upload artefact:
   - line endings: CRLF
   - size: 29,653 UTF-8 bytes
   - newline count: 38 CRLF line breaks
   - trailing newline: yes
   - SHA-256: `375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6`

3. Verify the LF-to-CRLF transformation:
   - replace each LF line break with CRLF
   - confirm 29,653 output bytes
   - confirm the preserved CRLF SHA-256
   - confirm no JavaScript token, string, SQL statement, HTML, CSS, route, binding reference, or executable behavior differs

**Expected result:** Both representations validate; the CRLF representation is evidence-only and the LF representation is canonical for future source control.

**Status:** Passed for integrity once the canonical and preserved representations are available in the test environment.

## Phase 2A local harness

Local pure tests passed for T-29 line-ending equivalence, 11-placeholder shape documentation, submission allowlisting, protected-field separation, synthetic fixtures, candidate relationship separation, self-link/cycle/duplicate-link helpers, preview guard rejection, absence of the production D1 identifier in preview/test files, and the submission arity correction. The recovery suite currently reports 18/18 passing.

No local test result establishes D1 runtime behavior.

## Authentication and privacy

- Verify cookie/session requirements and approved-status enforcement.
- Verify origin/CSRF behavior under deployment.
- Verify member access once the intended member role scope is established.
- Verify living-person and sensitive fields are excluded from normal responses and ordinary exports.
- Verify health/private access is admin-only and audited.

## Role and route behavior

- Verify broken `/api/export` mismatch is corrected safely.
- Verify all Admin controls are role-gated and present only when authorized.
- Verify registration, pending, rejected, and suspended states.

## Approval and transactions

- Verify explicit candidate and approved genealogy separation.
- Verify approval/rejection/defer/request-evidence outcomes.
- Verify atomic genealogy, metadata, submission-status, and audit updates.
- Verify repeated, unknown, and malformed submission IDs.

## Data integrity

- Verify duplicate people and parent-link prevention.
- Verify orphan prevention and self-link/cycle policies.
- Verify evidence/visibility/status enum constraints.
- Verify JSON shape validation.

## Tree behavior

- Verify branch selection does not expand to an unintended connected component.
- Verify cycle-safe generation calculation.
- Verify pan, zoom, fit, branch focus, and responsive behavior.

**Last verified:** 2026-12-12.

**References:** Revision `0097f665` source, deployed integrity hashes, Phase 1 audit, and workbook evidence.

**Unresolved items:** Production-independent D1 schema, preview environment, runtime configuration, and synthetic test fixtures.

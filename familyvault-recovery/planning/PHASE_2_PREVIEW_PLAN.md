# Phase 2 Preview Plan

## Purpose

Phase 2 provides an isolated preview/test environment before implementation of fixes. It does not authorize deployment, production D1 changes, migrations, or production mutation endpoint calls.

## Worker integrity gate

**PASSED — Worker source integrity**

- Deployed Worker: `hunter-mccabe-family-tree`
- Deployed version: `0097f665-2793-4f51-96b7-37ef18605cdc`
- Canonical future source-control representation: LF
- Canonical LF SHA-256: `98e51707ab467ec2333cdf2003ff2837ce8c3ff56b88583c8560bf5a137e6623`
- Preserved original recovery/upload evidence: CRLF
- Preserved CRLF SHA-256: `375243ccc98e7ab8470a0d1bd5ebdf21ed81fafd27733a77493966afd69574e6`
- Canonical LF is 29,595 characters / 29,615 UTF-8 bytes with 38 LF line breaks and a trailing newline.
- Preserved CRLF is 29,653 UTF-8 bytes with 38 CRLF line breaks and a trailing newline.
- LF-to-CRLF conversion reproduces the preserved recovery artefact exactly. No executable/source-code difference exists.

The original CRLF recovery artefact remains unchanged. Future source-control and test files should use LF normalization.

## Source-control requirement

When source-control normalization is implemented, add the following planned `.gitattributes` rule:

```text
*.js text eol=lf
```

This is documented only; no `.gitattributes` file or source-control change is made here.

The local preview guard requires production D1 ID and production APP_ORIGIN comparison inputs but does not store them in the preview Wrangler file. A future runner must supply these inputs from a protected, non-committed source; the guard rejects missing comparison values.

## Remaining Phase 2 preconditions

These remain separate and have not been established unless already resolved by Phase 1 evidence:

- Authoritative source-controlled destination.
- Read-only `wrangler.jsonc` or equivalent.
- Complete D1 schema and migration history.
- Database binding and database identifier metadata.
- Configured `APP_ORIGIN` value and public route/domain metadata.
- Isolated preview Worker and test D1 database.
- Synthetic fixtures that contain no private living-person or medical information.
- Explicit production approval and rollback procedure.

Do not mark these preconditions passed merely because Worker integrity is resolved.

## Phase 2 documentation scope

Phase 2 may establish test design and environment prerequisites only. It must not:

- Modify production source or D1.
- Create or apply migrations.
- Call production mutation endpoints.
- Deploy a Worker.
- Push remote changes.

**Last verified:** 2026-12-12.

**References:** Deployed source checksum evidence, recovery audit, Phase 1 schema and runtime findings.

**Unresolved items:** All remaining preview environment and D1 prerequisites listed above.

# Outstanding Information

## Source and configuration

- Authoritative destination repository or source-controlled copy.
- `wrangler.jsonc` or its equivalent.
- Actual D1 schema and migration history.
- Binding names and non-secret runtime variable names.
- Actual `APP_ORIGIN`.
- Deployed revision-to-repository mapping.
- Read-only Cloudflare/D1 authorization.
- The recovered `hunter-mccabe-family-tree/wrangler.jsonc` and `migrations/0001_existing_schema.sql` were not present in the accessible workspace, so exact runtime and migration reconciliation remains unavailable.
- Cloudflare transfer message reports 11 `submissions` columns; the actual `0001_existing_schema.sql` file is still unavailable for direct local verification.
- The workbook is present locally, but no workbook-to-D1 reconciliation is possible until D1 schema and non-sensitive live row metadata are accessible.

## Database

- Table primary keys, foreign keys, indexes, defaults, and column order.
- JSON shapes in `people` and submission payloads.
- Existing duplicate people or parent links.
- Existing cyclic or invalid parent-child relationships.
- Live metadata shape and `tree_version` behavior.
- Evidence that approval and audit operations can be batched atomically.

## Product and governance

- Intended roles and read scope for approved members.
- Admin responsibility and approval policy.
- Candidate/evidence schema requirements.
- Consent model for photos, stories, and living people.
- Exact export/privacy requirements.
- Non-sensitive workbook reconciliation status between the workbook and any recovered D1 people/link rows.

## Runtime behavior

- Cookie and origin behavior in deployment.
- Rate-limit concurrency behavior.
- CSP behavior under browsers.
- Expected status codes and malformed-input behavior.
- Non-sensitive deployed health and audit record counts.

**Last verified:** 2026-12-12.

**References:** Deployed Worker audit and source.

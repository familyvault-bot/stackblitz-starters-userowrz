# Evidence and Privacy Rules

## Evidence states

Every research or genealogy record must preserve one or more explicit states:

- `family-provided`
- `candidate/unverified`
- `unresolved`
- `collaborative-tree lead`
- `publicly supported`
- `verified dates/burial`
- `restricted`

## Evidence handling

- Never convert a research lead, possible match, or same-name record into an approved person or relationship automatically.
- Keep candidate information separate from approved genealogy.
- Approval must be explicit, auditable, reversible, and restricted to an authorized reviewer.
- Record provenance, source URL, access date, extracted claim, and confidence where available.
- Absence of a public record does not disprove family testimony.
- Do not infer a relationship that the authoritative genealogy workbook leaves unresolved.
- Preserve negative searches and rejected candidates as auditable research outcomes.

The master workbook provides additional evidence-status examples:

- Public memorial verification may verify dates and burial only, not medical cause or diagnosis.
- Recent births remain restricted by historical-index coverage.
- Collaborative-tree and candidate links remain unproved.
- Family-provided relationships remain family testimony until independently documented.
- The relationship register marks unresolved branches and connecting relationships as leads or unresolved entries.

## Privacy

- Living-person information is private by default.
- Medical/highly sensitive information must not enter normal family-tree responses or ordinary exports.
- Photos and stories require appropriate permission and consent controls.
- Health-summary views must remain aggregate and non-identifying unless an approved administrator is explicitly reviewing a protected private view.
- Sensitive exports require explicit administrator action and auditing.
- Do not copy living-person details or individual medical information into recovery documents.

## Social and external sources

- Facebook or social-platform integration is future opt-in only.
- Do not scrape private profiles or assume permission.
- Social links and screenshots are not authority to promote a candidate automatically.
- Public support is one evidence state, not approval.

## Secrets and identifiers

- Never store passwords, API tokens, cookies, secret values, authenticated URLs, private credentials, or session identifiers in project files.
- Avoid placing individual authentication data in logs or exports.

**Last verified:** 2026-12-12.

**References:** Deployed revision `0097f665` audit and the supplied FamilyVault governance requirements.

**Unresolved items:** Actual D1 privacy fields, evidence schema, consent model, and workbook-to-D1 reconciliation.

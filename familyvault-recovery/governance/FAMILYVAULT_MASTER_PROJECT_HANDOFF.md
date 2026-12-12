# FamilyVault Master Project Handoff

## Purpose

This recovery package preserves evidence and a safe implementation sequence for FamilyVault. It is documentary and is not an implementation or deployment instruction set.

## Source-confirmed facts

- Production revision: `0097f665`.
- Runtime: one Cloudflare Worker serving embedded HTML/CSS/JavaScript and JSON API routes.
- D1 binding referenced by source: `DB`.
- Origin validation references `APP_ORIGIN`.
- Source SQL references `users`, `sessions`, `people`, `parent_links`, `metadata`, `rate_limits`, `audit_log`, `health_history`, and `submissions`.
- The source is a deployed monolith with no source-confirmed source-control revision.

## Project decisions

- FamilyVault is a private family-history application with approved-member access.
- Living-person information is private by default.
- Medical information is confidential and excluded from normal responses and ordinary exports.
- Research discoveries enter an Admin review queue.
- Candidate and approved genealogy remain distinct.
- No approved person or relationship may be created automatically from a lead or public result.
- Approval must be explicit, auditable, reversible, and evidence-backed.
- The product should remain free or within free tiers where realistically possible.
- The current free address remains preserved until deliberately changed.

## Workbook authority

The attached master workbook is authoritative for genealogy reference and unresolved relationships. It establishes, in evidence-only terms:

- `family-provided`
- `candidate/unverified`
- `unresolved`
- `collaborative-tree lead`
- `publicly supported`
- `verified dates/burial`
- `restricted`

The relationship register expressly preserves several uncertain or unresolved connections and must not be converted into approved links. In particular, candidate ancestral records, exact connecting branches, and relationships left as unresolved or lead status remain separate research subjects.

The workbook also distinguishes public burial/date verification from medical verification and classifies recent births and living-person records as restricted. Individual names, living-person details, and medical details are intentionally not repeated in this recovery package.

## AI operating model

The AI may analyze, plan, draft, review, prepare research, and implement autonomously only within available evidence and safety constraints. Daniel performs external account, website, upload, download, login, visual review, permission, or approval actions.

The AI must not ask for a technical choice that available evidence can resolve. When Daniel must send material elsewhere, provide a clearly labelled COPY & PASTE block.

## Governance

- See `EVIDENCE_AND_PRIVACY_RULES.md`.
- See `AI_OPERATING_RULES.md`.
- Follow `../audits/AUDIT_0097f665.md`.
- Follow `../planning/MINIMUM_SAFE_FIX_PLAN.md`.

## Implementation sequence

0. Preserve evidence and recover source control.
1. Obtain and validate D1 schema/configuration.
2. Create an isolated test/preview environment.
3. Implement security, privacy, and data-integrity fixes.
4. Restore member access and Admin controls.
5. Improve branch and tree behavior.
6. Implement candidate/evidence separation.
7. Expand biography and research features.
8. Consider autonomous research or AI companion features only after governance controls operate.

**Last verified:** 2026-12-12.

**References:** Recovered revision `0097f665`; deployed Worker audit and Worker artefact.

**Unresolved items:** Actual D1 schema/configuration, source-controlled repository, live runtime behavior, workbook-to-D1 reconciliation, and authoritative implementation history.

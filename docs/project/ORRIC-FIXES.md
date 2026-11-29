# Orric found it, we fixed it (D-050)

Running record for the "Orric found it, we fixed it" post. Each row: what Orric saw on a real public API, what
Breakra said before, what it says now, and where the fix landed. Verified with Orric's repro and a curated
benchmark case. The fixes ship together in npm 0.4.0 (rule set and engine 0.3.0); Orric then re-runs its
comparisons to confirm.

| # | Found on | Breakra before (0.3.1) | Breakra after | Fix |
|---|---|---|---|---|
| 14 | Outline `POST /documents.viewed`: `sort` went from any string to `updatedAt` / `createdAt` | **SAFE** (false safe: two "values added") | **REVIEW**: one `request.enum_introduced`, "callers sending other values may be rejected" | #69 |
| — | (mirror of #14, found while fixing it) a request enum dropped entirely | REVIEW (false alarm: "values removed") | SAFE: `request.enum_removed`, the field now accepts any value | #69 |
| 1 | Resend, Revolut, Oh Dear, Melissa (OpenAPI 3.1.2 specs) | refused (`UNSUPPORTED_OPENAPI_VERSION`) | accepted (3.1.0–3.1.2) | #69 |
| 3 | OpenAI: values inside `x-*` vendor extensions (975 in one diff) | REVIEW (unknown) | SAFE: documentation only | #70 |
| 4 | OpenAI: values inside `example` objects (62 in one diff) | REVIEW (unknown) | SAFE: documentation only | #70 |
| 2 | OpenAI `POST /images/*` `output_format`: inline enum inside `anyOf` moved to a shared enum that adds `gif`/`svg` | REVIEW ("png, jpeg removed", "default changed") | SAFE: `enum_value_added` | #70 |
| 16 | WorkOS `GET /events`: one path took 115 s to analyse (a 128 → 138-option `oneOf` whose options changed) | ~2 minutes, past the hosted 30 s cap | refused in under 0.1 s (`SPEC_TOO_COMPLEX`, "compare only the paths you use"); unions that only gain options, like GitHub's, still check normally | #71 |
| — | (found while releasing) GitHub 18→19 `GET /orgs/{org}/rulesets`: a `oneOf` of `$ref` options, listed in our benchmark as likely over-reporting | REVIEW: 8 "property removed" + 4 "became optional" | none: the options are compared as the schemas they point to | #70 |

## Round 2 (Orric's 0.4.0 re-verification, 2026-11-29)

Orric confirmed all six fixes above on 0.4.0 (10/10 repros; Outline, Resend, OpenAI and WorkOS re-run) and found three more.
Fixed on branch `claude/funny-fermi-mcic89-orric-round2`, unreleased (version bump and regenerated outputs go in one release PR).

| # | Found on | Breakra before (0.4.0) | Breakra after | Fix |
|---|---|---|---|---|
| 22 | OpenAI `POST /organization/spend_limit` (+ project variant): a one-member `oneOf` with a `discriminator` replaced by `{$ref, description}` | REVIEW: 8 false rows ("recipients, subject_prefix, type removed", "allOf narrowed"); **regression in 0.4.0** (0.3.1: one `unknown`) | one `unknown` (the discriminator change), nothing removed | `resolveAnnotatedRefs` |
| 21 | OpenAI `POST /images/edits` response `output_format`: inline `png, webp, jpeg` → `{$ref: shared enum (+ gif, svg), description}` | REVIEW: "enum removed, may now return any value", "type changed" | REVIEW: `enum_value_added` × 2 (gif, svg), same as without the sibling | `resolveAnnotatedRefs` |
| 20 | Both #14 repros: one `request.enum_introduced` change | `summary.potentially_breaking: 2` with `total_changes: 1` | counts add up to `total_changes` and the listed changes | count after de-duplication |

**Checked on Orric's 8 real comparisons (0.4.0 → this branch, packed build through Orric's `audit.ts`):** Outline ×2, Resend ×2 and
WorkOS f426cad..846304f unchanged. OpenAI bd55201..2a24dea: 8 false rows → 0 (#22). OpenAI 3db76f5..bd55201: wrong `enum_removed`,
`type_changed` and `enum_introduced` rows gone; 16 more correct `enum_value_added`; a request `ttl` that 0.4.0 called "accepted any value,
now only 30m/12h" (false: the old schema was a `$ref` to an enum with a description) is now "12h added" (compatible). WorkOS 62d110f..f426cad:
3 false `property_removed` on `POST /data-integrations/{slug}/credentials` replaced by `schema_variant_added` ×2 and one `unknown`.
Two first attempts were rejected by this check and refined: resolving refs inside real unions (and before the `$ref`-option inlining)
lost the `$ref` pairing on OpenAI's 33-option event union (+170 false rows); deciding per document inlined a target on one side only
(OpenAI `ResponseUsage` gained a nested `$ref`). The final rule: real-union options untouched, `$ref`-option inlining first, and one
decision per reference for both documents.

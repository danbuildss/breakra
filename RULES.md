# Breakra — Compatibility Rule Set 0.3.0

Implemented in `src/core/classify.ts`. Covered by `tests/rules.test.ts`, `tests/bakeoff.test.ts`, and cross-checked against oasdiff (`scripts/oracle.ts`).
Every finding has `rule` = `<direction>.<kind>`. Bump `RULE_SET_VERSION` (`src/version.ts`) on **any** change to these rules.

## Classes

| Class | Meaning |
|---|---|
| `breaking` | Existing callers **will** fail. Used only where that's certain (a removed operation). |
| `potentially_breaking` | **May** break consumers depending on how they use the API. Review needed. |
| `unknown` | Changed in a way rule set 0.3.0 doesn't evaluate. Never silently ignored. |
| `compatible` | Existing well-behaved consumers are unaffected. |
| `non_contract` | Documentation or metadata only. |

The overall `compatibility` is the most severe class present, in the order breaking > potentially_breaking > unknown > compatible. `non_contract` alone gives `compatible`.
Wording rule: findings say "may break", never "will break" (except `operation_removed`).

## Core principle for schemas

| Direction | Narrowing (fewer valid values) | Widening (more valid values) | Other change |
|---|---|---|---|
| **request** (parameters, request bodies) | `potentially_breaking` (callers' existing values may be rejected) | `compatible` | `potentially_breaking` |
| **response** (response bodies, headers) | `compatible` | `potentially_breaking` (consumers may receive values they don't handle) | `potentially_breaking` |

Keyword effects:
- **Narrowing:** adding or tightening `maximum`, `maxLength`, `maxItems`, `maxProperties`, `minimum`, `minLength`, `minItems`, `minProperties`; adding `pattern`, `format`, `multipleOf`, `enum`, `exclusiveMaximum/Minimum: true`, `uniqueItems: true` or `additionalProperties: false`; removing an enum value; removing a `oneOf`/`anyOf` branch; adding an `allOf` branch; `nullable` true → false; `number` → `integer`.
- **Widening:** the reverse of each of the above, including `integer` → `number`.
- **A whole `enum` introduced or dropped** is one finding, not one per value (D-050): `enum_introduced` (request: potentially_breaking, the field accepted any value; response: compatible) and `enum_removed` (request: compatible; response: potentially_breaking). Values added to or removed from an existing `enum` are still reported one by one.
- **Documentation nested in a schema** (D-050): any change inside `example`, `examples`, `description`, `externalDocs`, `xml` or an `x-*` extension at a schema keyword position is `non_contract`. A property *named* `x-…` (under `properties`) is still part of the contract.
- **`$ref` options of `anyOf`/`oneOf`** (D-050): an option that is only a local `$ref` to a schema with no further `$ref`s is compared as that schema, so moving an inline enum into a shared component is reported by its real effect.
- **Changed (potentially breaking both ways):** any other `type` change; `pattern`, `format` or `multipleOf` replaced; `readOnly`/`writeOnly` changed.

## Rules

| Area | Change | Class |
|---|---|---|
| Operation | removed | **breaking** |
| | added | compatible |
| | marked deprecated | compatible |
| | `operationId` changed (affects generated SDKs) | potentially_breaking |
| | operation `servers` changed | potentially_breaking |
| | `callbacks` changed | unknown |
| | summary / description / tags | non_contract |
| Parameter (request) | required parameter added (or any `path` parameter) | potentially_breaking |
| | optional parameter added | compatible |
| | parameter removed | potentially_breaking |
| | optional → required | potentially_breaking |
| | required → optional | compatible |
| | `style` / `explode` / `allowReserved` / `allowEmptyValue` / `content` changed | potentially_breaking |
| | schema changed | per the schema principle (request) |
| | deprecated | compatible |
| Request body | required body added | potentially_breaking |
| | optional body added | compatible |
| | body removed | potentially_breaking |
| | optional → required / required → optional | potentially_breaking / compatible |
| | media type added / removed | compatible / potentially_breaking |
| | `encoding` changed | potentially_breaking |
| Schema property | property added | compatible (a new *required* request property is reported separately as `property_became_required`) |
| | property removed | potentially_breaking (both directions) |
| | became required | request: potentially_breaking · response: compatible |
| | became optional | request: compatible · response: potentially_breaking |
| | `default` changed | request: potentially_breaking · response: non_contract |
| | `discriminator`, inside `not`, unrecognised keywords | unknown |
| Response | status added | compatible |
| | success status (2xx, `default`) removed | potentially_breaking |
| | error status removed | compatible |
| | media type added | compatible |
| | media type removed | success: potentially_breaking · error: compatible |
| | header added / removed | compatible / potentially_breaking |
| | header required → optional / optional → required | potentially_breaking / compatible |
| Security | requirement added where there was none | potentially_breaking (compatible if it includes `{}`, i.e. optional) |
| | requirement removed | compatible |
| | alternative added (OR) / removed | compatible / potentially_breaking |
| | extra scheme required (AND) / no longer required | potentially_breaking / compatible |
| | OAuth scope added / removed | potentially_breaking / compatible |
| | security scheme added / changed / removed | compatible / potentially_breaking / potentially_breaking |
| Document | `servers` changed | potentially_breaking |
| | `info`, `openapi`, `tags`, `externalDocs`, `x-*` | non_contract |
| | changed `$ref` that can't be resolved locally (external) | unknown (targets are never fetched) |
| | changes to unused `components` | not reported (components affect the contract only where referenced, and are reported there) |

## Rule set 0.2.0: OpenAPI 3.1 additions (engine 0.2.0)

| Change | Request side | Response side |
|---|---|---|
| `type` list gains a type (e.g. `"string"` → `["string", "null"]`) | compatible (accepts more) | potentially_breaking (may return more) |
| `type` list loses a type | potentially_breaking | compatible |
| `type` list replaced by an unrelated one | potentially_breaking | potentially_breaking |
| numeric `exclusiveMinimum` / `exclusiveMaximum` (3.1) added or tightened | potentially_breaking | compatible |
| numeric `exclusiveMinimum` / `exclusiveMaximum` removed or loosened | compatible | potentially_breaking |
| `const` added (removed) | potentially_breaking (compatible) | compatible (potentially_breaking) |
| `const` changed | potentially_breaking | potentially_breaking |
| `examples` list entries | non_contract | non_contract |
| `webhooks`, `jsonSchemaDialect`, `$defs`, other 3.1-only document parts | unknown (document) | unknown (document) |

In 3.0 documents, boolean `exclusiveMinimum` / `exclusiveMaximum` keep their 0.1.0 meaning (a modifier on `minimum` / `maximum`).

## Engine 0.3.1 (rule set 0.3.0 unchanged; D-050 round 2)

Orric's 0.4.0 re-run on public APIs; no rule changed, only what the rules are applied to and how results are counted.

- A `$ref` whose siblings are all annotations (`description`, `title`, `summary`, `example(s)`, `externalDocs`, `$comment`, `deprecated`, `x-*`; allowed in OpenAPI 3.1) is compared as the schema it points to. Before, it was compared as an unresolved `allOf` wrapper: an inline enum moved to `{$ref: superset enum, description}` read as "enum removed" and "type changed", and a one-member `oneOf` replaced by such a `$ref` read as its properties removed (a 0.4.0 regression). Options of a real `anyOf`/`oneOf` keep their `$ref`.
- `summary` counts each listed change once (an introduced request enum was counted once per value).

## Rule set 0.3.0 (engine 0.3.0, D-050)

Fixes from issues found by Orric on public APIs; the rules themselves are listed above.

- A whole `enum` introduced (dropped) is one `enum_introduced` (`enum_removed`) finding: potentially_breaking on the request side and compatible on the response side (the reverse for dropped). Before, an introduced request enum read as values added (a false safe).
- Changes inside `example`, `examples`, `description`, `externalDocs`, `xml` and `x-*` anywhere in a schema are `non_contract` (they were `unknown`).
- A leaf `$ref` option of `anyOf`/`oneOf` is compared as the schema it points to, so moving an inline option to a shared component is not reported as values removed.
- OpenAPI 3.1.2 is accepted (3.1.0–3.1.2).
- Engine limit: a `oneOf`/`anyOf` over 24 options (64 in the local tools) whose options are both replaced and added is refused with `SPEC_TOO_COMPLEX`, because comparing it takes minutes. Unchanged unions, and unions that only gain or only lose options, are compared normally.

## Verdict and version advice (engine 0.2.0)

| Highest class present | `verdict` | `suggested_version_bump` |
|---|---|---|
| `breaking` | `block` | `major` |
| `potentially_breaking` or `unknown` | `review` | `major` (conservative) |
| `compatible` | `safe` | `minor` |
| only `non_contract` | `safe` | `patch` |
| no changes | `safe` | `none` |

With `uses`, `impact.verdict` applies the same mapping to the changes on the listed operations, plus changes with no operation (document-wide, such as global security), which reach every caller.

## Known differences from oasdiff (documented in `tests/oracle-differences.json`)

Breakra is deliberately more conservative than oasdiff v1.33.0 in two places, per the master brief §10:
- **Authentication added:** oasdiff rates it INFO; Breakra rates it potentially_breaking.
- **Optional response property removed:** oasdiff rates it INFO; Breakra rates it potentially_breaking.

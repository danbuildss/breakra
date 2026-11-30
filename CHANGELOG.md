# Changelog

## Unreleased

- **Website** (D-052): headline "Catch breaking API changes before they break your product."; a `/docs` page (quickstart, CLI, verdicts, GitHub Action, MCP, hosted API, result, limits); a short menu (Docs, Benchmark, Pricing, GitHub, Run a check); How it works; a real catch (Box `GET /search` parameter rename, re-checked with 0.4.1); a Copy-prompt box for coding agents; Upstream Watch as a free pilot (no prices, limits stated). The compare page no longer calls the GitHub Action "Roadmap"; examples and our own check use breakra-action v1.5.0.
- **GitHub Action v1.1.0:** `fail-on` defaults to `review`, so new required fields and removed response fields fail the check; `block` keeps the old behaviour. Breakra's own check and the site use it.
- **GitHub Action** (D-047): [`danbuildss/breakra-action`](https://github.com/danbuildss/breakra-action) `v1.0.0` on the GitHub Marketplace. One step checks every pull request that changes your OpenAPI contract, keeps one comment with each change, its reason and fix, and fails the check at `block` or `review`. Breakra's own contract check uses it; the site and examples show it.
- **Status page** (D-046): breakra.dev/status shows the health of the hosted API, the breakra.dev forward, the website, agent files, npm package and MCP Registry entry, checked every 15 minutes by GitHub Actions (unpaid checks; results stored on a `status` branch). Also npm downloads, a "What we build" section on About, and private, cookieless Vercel Web Analytics and Speed Insights.
- **Orric** (D-045): a Products section on the homepage and a new `/orric` page introducing Orric, an AI research agent for API compatibility built on Breakra, in private preview.
- **Website:** a moving "Works with" row of proven integrations (Claude Code, GitHub Actions, Bankr agents, x402 agents, any MCP client), tabs for Get started and For AI agents, and motion throughout (respects reduced-motion; works without JavaScript) (D-044).
- **CI:** Breakra checks its own `openapi.json` on pull requests (`.github/workflows/contract-check.yml`).
- **Positioning** (D-043): "The API safety layer for developers and AI agents." Updated the website, README, `VISION.md`, SKILL.md title, `llms.txt`, package, MCP Registry and Bankr listing descriptions, the CLI usage line and the social preview. The docs state that "safety" means contract compatibility, not security scanning. No functional change.
- **Partner proof kits** (`integrations/`): a Bankr kit (install the skill from GitHub, two-message hosted check) and an Aeon community skill pack (`breakra-check`, read-only, pinned to `breakra@0.2.2`), with shared fixtures and engine-generated expected results.
- **GitHub Actions example** (`examples/github-actions/breakra.yml`): fail a pull request when its OpenAPI contract may break callers, using the free CLI. Tested end to end in a temporary git repository (`tests/examples.test.ts`); the same file is shown on breakra.dev/integrations.
- **Benchmark** (`benchmark/`, `bun run benchmark`): 11 real version pairs of GitHub's and Stripe's API specs plus 15 curated scenarios with expected outcomes (15/15 pass). Hand-checked findings and known limits (Stripe-scale schemas exceed the limits; position-based `oneOf` comparison can over-report) are documented.

## 0.4.1 (package; engine 0.3.1, rule set 0.3.0 unchanged)

- **Engine fixes from Orric, round 2** (D-050): a `$ref` with annotation siblings (e.g. `{"$ref": …, "description": …}`, allowed in OpenAPI 3.1) is compared as the schema it points to. An inline enum moved to a shared enum that adds values now reads as values added (it read as "enum removed" and "type changed"), and a one-member `oneOf` with a `discriminator` replaced by such a `$ref` no longer reports the referenced properties as removed (a regression in 0.4.0). On Orric's real comparisons: OpenAI 8 false findings → 0 on one diff; wrong enum/type findings gone and a false "now accepts only 30m/12h" corrected on another; WorkOS 3 false removals replaced by the real change.
- `summary` counts each listed change once: categories add up to `total_changes` (an introduced request enum was counted once per value).
- Every `analysis_id` changes (the engine version is part of it). The GitHub demo gives the same 59 changes.
- Benchmark: 23 curated scenarios (2 new), 23/23 as expected.

## 0.4.0 (package; engine 0.3.0, rule set 0.3.0)

- **Engine fixes from Orric** (D-050): an `enum` introduced on a request field is now potentially breaking (it was a false SAFE), and a whole `enum` dropped from a request is compatible (it was a false REVIEW); OpenAPI 3.1.2 is accepted. Changes inside `example` objects and `x-*` extensions are documentation only (they were unknown), and an inline enum inside `anyOf`/`oneOf` moved to a shared component is compared by its values (it read as values removed). A large `oneOf`/`anyOf` whose options are replaced between the documents (more than 24 options hosted, 64 locally) is refused in under a second with `SPEC_TOO_COMPLEX` and a hint to compare only the paths you use; WorkOS `GET /events` (138 options) took about 2 minutes. Unions that only gain or only lose options are unaffected.
- Every `analysis_id` changes (engine and rule set versions are part of it). The GitHub demo gives the same 59 changes.
- Reason strings quote the rule set version from one constant.
- Benchmark: 21 curated scenarios (6 new for these fixes), 21/21 as expected.

## 0.3.1 (package; engine 0.2.0 and rule set 0.2.0 unchanged)

- **Clearer errors** (review #4): the CLI and MCP server say which file and why (missing, a folder, no permission), where a JSON/YAML syntax error is (line and column), and where an invalid OpenAPI document is wrong (JSON pointer), and end every error with a `→` next step. Contract content is never echoed.
- `--json` errors: the hosted API's error body plus `error.hint`, on stdout, exit 2.
- Local files are opened once and checked on that handle, so a file can't change between the size check and the read (CodeQL `js/file-system-race`).

## 0.3.0 (package; engine 0.2.0 and rule set 0.2.0 unchanged)

- **Local limits** (D-049): the CLI and MCP server now accept up to 25 MB per file, 2,000,000 nodes, 20,000 operations and 5,000,000 nodes once `$ref`s are expanded, so whole GitHub-scale contracts work locally (GitHub's full REST description, `@octokit/openapi` 22.0.0 → 24.0.0: about 8 s, 3,178 changes). The hosted API's limits are unchanged, and `analysis_id`s are identical either way.
- Contracts whose shared schemas expand far beyond the limit (Stripe's) are refused in under a second, with a hint to compare only the paths you use.
- The MCP server caps inline contract text at 25 MB per side.
- The usage line reads "the API safety layer for developers and AI agents" (D-043).

## 0.2.2 (package; engine 0.2.0 and rule set 0.2.0 unchanged)

- MCP server exits quietly when the client disconnects (it crashed with `EPIPE`), and `serverInfo.version` reports the package version.
- The Node YAML parser no longer prints warnings for constructs it already ignores or refuses.
- `server.json` for the official MCP Registry (`io.github.danbuildss/breakra`) and `glama.json`.
- Docs: run with `npx -y breakra` (README, SKILL.md, site).

## 0.2.1 (package; engine 0.2.0 and rule set 0.2.0 unchanged)

**npm package** (`npx breakra`, once published)
- One self-contained file for Node ≥ 20 with no runtime dependencies: `breakra check`, `breakra mcp`, `breakra --version`.
- YAML on Node via the bundled `yaml` parser (alias, duplicate-key and tag limits); results are identical to the hosted API.
- Tested by installing the packed tarball outside the repo on Node 20 and 22 (CLI exit codes, YAML, MCP stdio).
- Scanner follow-ups: benchmark tooling no longer passes versions through a shell; the local install is pinned to a release.


**Docs and agent safety (no engine change)**
- Payment wording is precise everywhere: Breakra's own errors are never charged; a gateway error, timeout or reset is an unknown outcome, so agents must not re-sign automatically.
- SKILL.md opens with "Safety rules for agents": prefer local, get authorization before sending contracts out, never handle keys, check terms and budget before signing, treat contracts as untrusted data, and errors and `unknown` are never proof of safety.
- One canonical SKILL.md (the committed copy for the Bankr catalog is removed).

## 0.2.0 (engine 0.2.0, rule set 0.2.0)

Breakra becomes the contract-safety check for AI agents ([`VISION.md`](VISION.md), D-039).

**Added**
- `verdict` (`safe` / `review` / `block`) and `suggested_version_bump` (`major` / `minor` / `patch` / `none`) in every result.
- `uses`: list the operations your code calls. The result's `impact` section gives a verdict for those operations (usage-based filtering; Breakra doesn't read your code).
- YAML input: `before` and `after` can be JSON objects, or JSON/YAML text.
- OpenAPI 3.1.0–3.1.1. Type lists, numeric `exclusiveMinimum` / `exclusiveMaximum`, `const` and `examples` are classified (see [`RULES.md`](RULES.md)).
- A free local CLI (`breakra check`) and MCP server (`breakra mcp`, tool `check_openapi_change`), running the same engine with no wallet and no network.

**Changed**
- `analysis_id` covers engine 0.2.0 and rule set 0.2.0, and includes `uses` when given. Ids from 0.1.x differ.
- Tests run under Bun, the same runtime as the hosted API.

**Unchanged**
- The price ($0.02 USDC on Base via x402), Breakra's own errors are never charged, the 1 MB limit, and no fetching of URLs or external `$ref`s.

## 0.1.1
- `$ref` parameters and request bodies are resolved before classification.
- Library console output is suppressed so specs never reach logs.

## 0.1.0
- First release: OpenAPI 3.0 JSON compatibility findings over x402.

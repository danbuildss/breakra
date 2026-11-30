/** Keeps breakra.dev (site/) truthful: every number and example on the page must match the code (D-037). */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIMITS } from "../src/core/limits";
import { ENGINE_VERSION } from "../src/version";

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
const html = read("site/index.html");
// Visible text of the page, for content assertions only (never used as sanitised HTML).
const text = html
  .split(/<[^>]*>/)
  .join("")
  .replaceAll("&nbsp;", " ");
const response = JSON.parse(read("examples/response.json"));
const request = JSON.parse(read("examples/request.json"));
const LIVE_URL = "https://x402.bankr.bot/0xb98f0de777eea8c481b64e33d3e0066cea38fa91/breakra-analyze";

describe("site/index.html content", () => {
  it("shows the live endpoint, price and limits", () => {
    expect(text).toContain(LIVE_URL);
    expect(text).toContain("$0.02 USDC on Base, only on a 200");
    expect(LIMITS.maxBodyBytes).toBe(1024 * 1024);
    expect(text).toContain("≤ 1 MB");
    expect(text).toContain("OpenAPI 3.0.0–3.0.4 or 3.1.0–3.1.2");
    expect(text).toContain(`Engine ${ENGINE_VERSION}`);
    expect(text).toContain("npx -y breakra check"); // the free local path (npm) is on the page
  });

  it("the response excerpt quotes the real engine output", () => {
    const c = response.changes.find((x: { id: string }) => x.id === "change-002");
    for (const v of [
      c.reason,
      c.recommended_action,
      c.compatibility,
      c.location.name,
      response.compatibility,
      response.verdict,
      response.suggested_version_bump,
    ]) {
      expect(text).toContain(`"${v}"`);
    }
    for (const k of ["total_changes", "breaking", "potentially_breaking"] as const) {
      expect(text).toMatch(new RegExp(`"${k}": ${response.summary[k]}\\b`));
    }
  });

  it("the request excerpt matches examples/request.json", () => {
    const params = request.after.paths["/orders"].get.parameters;
    const added = params.find((p: { name: string }) => p.name === "customer_id");
    expect(added).toMatchObject({ in: "query", required: true });
    expect(request.before.paths["/orders"].get.parameters.map((p: { name: string }) => p.name)).toEqual([
      "limit",
    ]);
  });

  it("loads nothing from other origins and has no inline script or style (CSP-safe)", () => {
    for (const m of html.matchAll(
      /<(?:script|link(?![^>]*rel="canonical")|img)\b[^>]*(?:src|href)="([^"]+)"/g,
    )) {
      expect(m[1], m[1]).toMatch(/^\//);
    }
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(html).not.toMatch(/\sstyle="/);
    expect(html).not.toMatch(/<style\b/);
  });
});

describe("vercel.json", () => {
  it("sets a strict Content-Security-Policy and security headers", () => {
    const cfg = JSON.parse(read("vercel.json"));
    const headers = Object.fromEntries(
      cfg.headers[0].headers.map((h: { key: string; value: string }) => [h.key, h.value]),
    );
    expect(headers["Content-Security-Policy"]).toContain("default-src 'none'");
    expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(headers["Strict-Transport-Security"]).toContain("max-age=");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
  });
});

describe("vercel.json build settings", () => {
  it("serves site/ as-is: no install, no build of the API bundle", () => {
    const cfg = JSON.parse(read("vercel.json"));
    expect(cfg.outputDirectory).toBe("site");
    expect(cfg.framework).toBeNull();
    expect(cfg.buildCommand).not.toMatch(/bun|npm|build\.ts/);
    expect(cfg.installCommand).not.toMatch(/bun|npm|yarn|pnpm/);
  });
});

describe("agent files on breakra.dev", () => {
  it("vercel.json publishes SKILL.md and openapi.json from the repo root at deploy (single source)", () => {
    const cfg = JSON.parse(read("vercel.json"));
    expect(cfg.buildCommand).toBe("cp SKILL.md site/skill.md && cp openapi.json site/openapi.json");
    expect(cfg.redirects).toContainEqual({ source: "/SKILL.md", destination: "/skill.md", permanent: true });
    expect(html).toContain('href="/skill.md"');
    // D-019 amendment: owner-approved credit at the bottom of the page.
    expect(html).toContain('Built by <a href="https://somehowinternet.app" rel="noopener">SOMEHOW</a>');
    expect(html).not.toMatch(/CORTX/i);
    expect(html).toContain('href="/openapi.json"');
  });
});

describe("breakra.dev/api/analyze (D-038)", () => {
  it("forwards to the live Bankr endpoint and is listed for x402 discovery", () => {
    const cfg = JSON.parse(read("vercel.json"));
    expect(cfg.rewrites).toEqual([{ source: "/api/analyze", destination: LIVE_URL }]);
    const wellKnown = JSON.parse(read("site/.well-known/x402"));
    expect(wellKnown).toEqual({ version: 1, resources: ["https://breakra.dev/api/analyze"] });
  });
});

describe("website v2 homepage", () => {
  it('"See it work" is exactly the engine output for the curated cases (scripts/site-demo.ts)', async () => {
    const { demoHtml, START, END } = await import("../scripts/site-demo");
    const block = html.slice(html.indexOf(START) + START.length, html.indexOf(END)).trim();
    expect(block).toBe((await demoHtml()).trim());
  });

  it("the benchmark numbers match benchmark/results.json", () => {
    const bench = JSON.parse(read("benchmark/results.json"));
    const gh = bench.real.cases.filter((c: { source: string }) => c.source === "github");
    const n = (v: string) => gh.filter((c: { verdict: string }) => c.verdict === v).length;
    expect(text).toContain(`${gh.length}GitHub API version pairs compared`);
    expect(text).toContain(`${n("block")} · ${n("review")} · ${n("safe")}block · review · safe`);
    expect(text).toContain(`${bench.curated.passed}/${bench.curated.total}curated scenarios as expected`);
  });

  it("publishes /llms.txt and links it", () => {
    const llms = read("site/llms.txt");
    expect(llms).toMatch(/^# Breakra\n/);
    expect(llms).toContain("https://breakra.dev/skill.md");
    expect(html).toContain('href="/llms.txt"');
  });

  it("labels unbuilt products as research, and the shipped GitHub Action as live", () => {
    expect(html).not.toMatch(/GitHub Action <span class="tag">roadmap/);
    expect(html).toContain('<a href="/integrations#ci">GitHub Action</a>');
    expect(html).toMatch(/Impact <span class="tag">research<\/span>/);
    expect(read("site/compare.html")).not.toMatch(/GitHub Action<\/th><td>Roadmap/);
  });

  it("keeps the primary menu short, links real docs, and offers Upstream Watch honestly (D-052)", () => {
    const header = html.slice(html.indexOf("<!-- header:start -->"), html.indexOf("<!-- header:end -->"));
    const nav = header.slice(header.indexOf('<nav class="nav"'), header.indexOf("</nav>"));
    expect([...nav.matchAll(/<a /g)].length).toBeLessThanOrEqual(4);
    expect(header).toContain('href="/docs"');
    expect(header).toContain("Run a check");
    expect(html).not.toContain('github.com/danbuildss/breakra#readme">Docs');
    const watch = html.slice(
      html.indexOf('id="watch"'),
      html.indexOf("</div>", html.indexOf('id="watch"')) + 400,
    );
    expect(watch).toContain("Pilot");
    expect(watch).toContain("can't promise warning before every change");
    expect(watch).toContain("not a security scan");
    expect(html).not.toMatch(/\$49|\$199|<form\b/); // no prices or sign-up form until pilot terms are approved
  });
});

describe("website v2 inner pages", async () => {
  const { PAGES, block, renderPage, benchmarkHtml } = await import("../scripts/site-pages");
  const pages = Object.fromEntries(PAGES.map((p) => [p, read(`site/${p}.html`)])) as Record<
    (typeof PAGES)[number],
    string
  >;

  it("every page is exactly what scripts/site-pages.ts renders (shared header and footer, benchmark tables)", () => {
    for (const p of PAGES) expect(pages[p], p).toBe(renderPage(p, pages[p]));
    for (const p of PAGES) {
      expect(block(pages[p], "header")).toBe(block(html, "header"));
      expect(block(pages[p], "footer")).toBe(block(html, "footer"));
    }
    expect(block(pages.benchmark, "bench")).toBe(benchmarkHtml());
  });

  it("each page is CSP-safe, has its own canonical URL and is in the sitemap", () => {
    const sitemap = read("site/sitemap.xml");
    for (const p of PAGES) {
      const page = pages[p];
      for (const m of page.matchAll(
        /<(?:script|link(?![^>]*rel="canonical")|img)\b[^>]*(?:src|href)="([^"]+)"/g,
      ))
        expect(m[1], `${p}: ${m[1]}`).toMatch(/^\//);
      expect(page).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
      expect(page).not.toMatch(/\sstyle="/);
      expect(page).not.toMatch(/<style\b/);
      expect(page).not.toMatch(/CORTX/i);
      expect(page).toContain(`<link rel="canonical" href="https://breakra.dev/${p}">`);
      expect(sitemap).toContain(`<loc>https://breakra.dev/${p}</loc>`);
    }
  });

  it("every internal link on every page resolves to a file in site/ (or a file copied in at deploy)", () => {
    const atDeploy = new Set(["/skill.md", "/openapi.json", "/api/analyze"]);
    const all: Array<[string, string]> = [["index", html], ...Object.entries(pages)];
    for (const [name, page] of all) {
      for (const m of page.matchAll(/href="(\/[^"#?]*)/g)) {
        const path = m[1] ?? "";
        if (path === "/" || atDeploy.has(path)) continue;
        const file = /\.[a-z0-9]+$/.test(path) ? path : `${path}.html`; // cleanUrls
        expect(() => read(`site${file}`), `${name}: ${path}`).not.toThrow();
      }
    }
  });

  it("the compare page states the documented oasdiff differences", () => {
    const diffs = JSON.parse(read("tests/oracle-differences.json"));
    expect(diffs.length).toBe(3); // 2 behaviours (authentication added, optional response field removed)
    expect(pages.compare).toContain("Authentication added");
    expect(pages.compare).toContain("Optional response field removed");
  });

  it("the security page states the real limits", () => {
    const t = pages.security.split(/<[^>]*>/).join(""); // visible text, for assertions only
    expect(t).toContain("≤ 1 MB");
    expect(t).toContain(`nesting depth ${LIMITS.maxDepth}`);
    expect(t).toContain(`${LIMITS.maxNodes.toLocaleString("en-US")} nodes`);
    expect(t).toContain(`${LIMITS.maxOperations.toLocaleString("en-US")} operations`);
    expect(t).toContain(`${LIMITS.maxExpandedNodes.toLocaleString("en-US")} nodes after expanding`);
  });
});

describe("logo (brand kit)", () => {
  const pathOf = (svg: string) => svg.match(/ d="([^"]+)"/)?.[1];
  it("the header and footer logo is the published logo, and the favicon is the published mark", () => {
    const logo = pathOf(read("site/logo/breakra-logo-black.svg"));
    const mark = pathOf(read("site/logo/breakra-mark-black.svg"));
    expect(logo).toBeTruthy();
    expect(pathOf(read("site/logo/breakra-logo-offwhite.svg"))).toBe(logo);
    expect(pathOf(read("site/logo/breakra-mark-offwhite.svg"))).toBe(mark);
    const inline = [...html.matchAll(/<svg class="logo"[^>]*><path[^>]* d="([^"]+)"/g)].map((m) => m[1]);
    expect(inline).toEqual([logo, logo]); // header + footer
    expect(pathOf(read("site/favicon.svg"))).toBe(mark);
  });

  it("the README graphics and the social preview use the published logo", () => {
    const logo = pathOf(read("site/logo/breakra-logo-black.svg"));
    for (const f of [
      "docs/assets/hero.svg",
      "docs/assets/how-it-works.svg",
      "docs/assets/social-preview.svg",
    ]) {
      expect(read(f), f).toContain(` d="${logo}"`);
      expect(read(f), f).not.toMatch(/>breakra<\/text>/);
    }
    expect(read("site/og.png").length).toBe(read("docs/assets/social-preview.png").length);
  });
});

describe("works-with row and motion (D-044)", () => {
  it("lists only integrations proven to work, each with a local logo file", () => {
    const items = [...html.matchAll(/<ul class="marquee-track">([\s\S]*?)<\/ul>/g)][0]?.[1] ?? "";
    const names = [...items.matchAll(/<li>[\s\S]*?>\s*([^<]+?)\s*<\/li>/g)].map((m) => m[1]);
    // Proof for each: Claude Code (claude mcp list: Connected), GitHub Actions (contract-check.yml run),
    // Bankr agents (integrations/bankr/FINDINGS.md), x402 agents (live hosted API), MCP (official Inspector).
    expect(names).toEqual(["Claude Code", "GitHub Actions", "Bankr agents", "agents", "Any MCP client"]);
    for (const m of items.matchAll(/src="(\/logos\/works\/[^"]+)"/g)) {
      expect(() => read(`site${m[1]}`), m[1]).not.toThrow();
    }
    expect(read("site/logos/works/CREDITS.md")).toContain("no endorsement implied");
  });

  it("motion is progressive and respects reduced motion", () => {
    const bootJs = read("site/boot.js").trim();
    expect(bootJs).toContain('document.documentElement.classList.add("js");');
    const { PAGES } = {
      PAGES: [
        "index",
        "integrations",
        "benchmark",
        "security",
        "compare",
        "pricing",
        "about",
        "contact",
        "brand",
        "blog",
      ],
    };
    for (const p of PAGES) expect(read(`site/${p}.html`), p).toContain('<script src="/boot.js"></script>');
    const css = read("site/styles.css");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toMatch(/\.js \[data-reveal\] \{/); // hidden states only apply when JS runs
    expect(read("site/app.js")).toContain('matchMedia("(prefers-reduced-motion: reduce)")');
  });
});

describe("Orric (D-045)", () => {
  const orric = read("site/orric.html");
  const text = (h: string) =>
    h
      .split(/<[^>]*>/)
      .join(" ")
      .replace(/\s+/g, " ");
  it("is labelled private preview everywhere it appears, with Breakra Core as the live product", () => {
    expect(html).toContain('Orric <span class="tag">private preview</span>');
    const products = html.slice(
      html.indexOf('id="products"'),
      html.indexOf("</section>", html.indexOf('id="products"')),
    );
    expect(text(products)).toContain("Live Breakra Core");
    expect(text(products)).toContain("Private preview");
    expect(text(orric)).toContain("Private preview");
    expect(text(orric)).toContain("isn't open yet");
  });

  it("makes no unverified claims: no forms, no findings or numbers, and security only as out of scope", () => {
    expect(orric).not.toMatch(/<form\b/i);
    expect(orric).not.toMatch(/<button\b(?![^>]*data-theme-toggle)(?![^>]*class="copy")/i);
    const main = text(orric.slice(orric.indexOf('<main id="main">'), orric.indexOf("</main>")));
    expect(main).not.toMatch(/\b\d{2,}\s*(repos|repositories|findings|issues|scans|vulnerabilities)/i);
    for (const m of main.matchAll(/vulnerabilit\w*/gi)) {
      expect(main.slice(Math.max(0, m.index - 20), m.index)).toMatch(/not security\s*$/);
    }
    expect(main).toContain("never from the model");
  });
});

describe("status page and analytics (D-046)", () => {
  const vercel = JSON.parse(read("vercel.json"));
  const status = read("site/status.html");
  const pages = readdirSync(join(root, "site")).filter((f) => f.endsWith(".html"));

  it("allows the GitHub status data only on /status, and never deploys the status branch", () => {
    const rules = vercel.headers as Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    const csp = (r: (typeof rules)[number]) =>
      r.headers.find((h) => h.key === "Content-Security-Policy")?.value;
    for (const r of rules) {
      const v = csp(r);
      if (!v) continue;
      if (r.source === "/status") expect(v).toContain("connect-src 'self' https://raw.githubusercontent.com");
      else expect(v).not.toContain("raw.githubusercontent.com");
    }
    expect(vercel.git.deploymentEnabled.status).toBe(false);
    expect(read(".github/workflows/status.yml")).toMatch(/git push[^\n]*status/);
  });

  it("loads first-party Vercel analytics on every page, and nothing third-party", () => {
    for (const p of pages) {
      const h = read(`site/${p}`);
      expect(h, p).toContain('<script src="/_vercel/insights/script.js" defer></script>');
      expect(h, p).toContain('<script src="/_vercel/speed-insights/script.js" defer></script>');
      for (const m of h.matchAll(/<script[^>]*src="([^"]+)"/g)) expect(m[1], p).toMatch(/^\//);
    }
  });

  it("makes no static health claim: status comes only from the stored data", () => {
    const main = status.slice(status.indexOf('<main id="main">'), status.indexOf("</main>"));
    expect(main).not.toMatch(/operational|uptime \d|100%/i);
    expect(status).toContain(
      'data-status-src="https://raw.githubusercontent.com/danbuildss/breakra/status/status.json"',
    );
    expect(read("site/status.js")).toContain("No checks recorded yet");
  });

  it("folds checks into 24 recent runs and at most 90 days", async () => {
    const { fold, SERVICES } = await import("../scripts/status-check.mjs");
    const results = Object.fromEntries(
      SERVICES.map((s: { id: string }) => [s.id, { ok: true, ms: 1, detail: "ok" }]),
    );
    results.website = { ok: false, ms: 1, detail: "HTTP 500" };
    let doc: any = null;
    const start = Date.parse("2026-01-01T00:00:00Z");
    for (let i = 0; i < 100; i++) doc = fold(doc, new Date(start + i * 86400000).toISOString(), results, 7);
    doc = fold(doc, new Date(start + 99 * 86400000 + 60000).toISOString(), results, 7);
    expect(doc.recent).toHaveLength(24);
    expect(Object.keys(doc.daily)).toHaveLength(90);
    expect(doc.recent[0]).toMatchObject({ ok: SERVICES.length - 1, total: SERVICES.length });
    const last = doc.daily[new Date(start + 99 * 86400000).toISOString().slice(0, 10)];
    expect(last.website).toEqual([0, 2]);
    expect(last.npm).toEqual([2, 2]);
    expect(doc.started).toBe("2026-01-01");
    expect(doc.stats.npm_downloads_last_week).toBe(7);
  });
});

describe("Orric desk (D-048)", () => {
  const vercel = JSON.parse(read("vercel.json"));
  const rule = vercel.headers.find((r: { source: string }) => r.source === "/orric/(.*)");
  const header = (k: string) => rule.headers.find((h: { key: string }) => h.key === k)?.value;
  const js = read("site/orric/desk.js");

  it("is private: noindex, no-store, kept out of robots and the sitemap", () => {
    expect(header("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(header("Cache-Control")).toBe("no-store");
    expect(read("site/robots.txt")).toContain("Disallow: /orric/");
    expect(read("site/sitemap.xml")).not.toContain("/orric/desk");
    expect(read("site/orric/desk.html")).toContain('<meta name="robots" content="noindex, nofollow">');
  });

  it("only the desk may call api.github.com; the public /orric page keeps the strict policy", () => {
    expect(header("Content-Security-Policy")).toContain("connect-src 'self' https://api.github.com");
    for (const r of vercel.headers) {
      const csp = r.headers.find((h: { key: string }) => h.key === "Content-Security-Policy")?.value ?? "";
      if (r.source !== "/orric/(.*)") expect(csp).not.toContain("api.github.com");
    }
  });

  it("treats the feed as untrusted: textContent only, https links only, no inline code", () => {
    expect(js).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/);
    expect(js).toMatch(/\^https:\\\/\\\//);
    expect(read("site/orric/desk.html")).not.toMatch(/<script(?![^>]*\bsrc=)|<style|\son\w+=/i);
  });
});

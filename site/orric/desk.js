// Orric desk: private dashboard. Reads desk/desk.json from the PRIVATE research repo with the owner's read-only key.
// No data is stored on this site. Every value from the feed is inserted with textContent (issue text is untrusted).

const REPO = "danbuildss/breakra-research";
const API = `https://api.github.com/repos/${REPO}/contents`;
const KEY = "orric-desk-key";
const ACTIONS = `https://github.com/${REPO}/actions`;

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = String(text);
  return e;
};
const plain = (md) =>
  String(md || "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "");
const store = {
  get() {
    try {
      return sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set(v, remember) {
    try {
      (remember ? localStorage : sessionStorage).setItem(KEY, v);
    } catch {}
  },
  clear() {
    try {
      sessionStorage.removeItem(KEY);
      localStorage.removeItem(KEY);
    } catch {}
  },
};
let TOKEN = null;
const day = (iso) =>
  iso
    ? new Date(iso).toLocaleDateString(undefined, {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    : "—";
const dayTime = (iso) =>
  iso
    ? `${day(iso)}, ${new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })} UTC`
    : "—";
const chip = (text, kind) => el("span", `chip${kind ? ` ${kind}` : ""}`, text);
// Feed values are untrusted: external links must be https, in-page links must be fragments.
const safeHref = (href) => (/^https:\/\//.test(String(href)) ? String(href) : "#");
const safeAnchor = (href) => (/^#[A-Za-z][\w-]*$/.test(String(href)) ? String(href) : "#");
const link = (text, href, cls) => {
  const a = el("a", cls || "", text);
  a.href = safeHref(href);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
};
const gh = (path) => `https://github.com/${REPO}/blob/main/${path}`;
const li = (n, text) => {
  const x = el("li");
  if (n !== null) x.append(el("b", "", n));
  x.append(document.createTextNode(text));
  return x;
};

async function copy(text, btn) {
  const t = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = "Copied";
  } catch {
    btn.textContent = "Copy failed";
  }
  setTimeout(() => {
    btn.textContent = t;
  }, 1500);
}

async function ghFetch(path, raw = true) {
  const res = await fetch(`${API}/${path}?ref=main`, {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    cache: "no-store",
  });
  if (res.status === 401) throw new Error("That key isn't valid (or it expired).");
  if (res.status === 404 || res.status === 403)
    throw new Error(
      "That key can't read the research repo. Give it read access to Contents on breakra-research.",
    );
  if (!res.ok) throw new Error(`GitHub said ${res.status}. Try again in a minute.`);
  return res;
}

async function download(path, btn) {
  const t = btn.textContent;
  btn.textContent = "Downloading…";
  try {
    const blob = await (await ghFetch(path)).blob();
    const a = el("a");
    a.href = URL.createObjectURL(blob);
    a.download = path.split("/").pop();
    document.body.append(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 2000);
    btn.textContent = t;
  } catch (_e) {
    btn.textContent = "Failed";
    setTimeout(() => {
      btn.textContent = t;
    }, 2000);
  }
}

function renderStatus(d) {
  const st = d.status || {};
  const state = st.state || "ok";
  const title =
    state === "ok"
      ? "Orric is running"
      : state === "attention"
        ? "Orric needs a look"
        : "Orric hasn't scanned in over a week";
  $("status-dot").className = `dot big ${state === "ok" ? "" : state}`;
  $("status-title").textContent = title;
  $("last-scan").replaceChildren(
    document.createTextNode(`${day(st.last_scan_at)} `),
    el("span", "", state === "ok" ? "✅" : "⚠️"),
  );
  $("next-scan").textContent = dayTime(d.next_scan);
  $("breakra-version").textContent = st.pinned_breakra ? `${st.pinned_breakra}` : "—";
  const note = $("status-note");
  const problems = [
    ...(d.failed_scans || []).map((f) => `${f.api}: scan failed`),
    ...(st.health || []).map(plain),
  ];
  if (state !== "ok") {
    note.hidden = false;
    note.replaceChildren(
      document.createTextNode(`${problems.join(" · ") || title}. `),
      link("Open GitHub Actions", ACTIONS),
    );
  } else note.hidden = true;
  $("top-status-text").textContent =
    state === "ok" ? "Running" : state === "attention" ? "Needs a look" : "Stalled";
  $("top-status").querySelector(".dot").className = `dot ${state === "ok" ? "" : state}`;
}

function renderSteps(d) {
  const w = d.week || {};
  $("step-1").replaceChildren(
    li(w.scanned ?? 0, "APIs checked"),
    li(w.changed ?? 0, "had changes"),
    li(w.failures ?? 0, w.failures === 1 ? "failure" : "failures"),
  );
  $("step-2").replaceChildren(
    li(w.api_changes ?? 0, "API changes"),
    li(w.worth_a_look ?? 0, "worth a look"),
    li(w.new_breakra_issues ?? 0, "new Breakra bugs"),
  );
  $("step-3").replaceChildren(
    li(w.posts ?? 0, w.posts === 1 ? "post to share" : "posts to share"),
    li(w.replies ?? 0, w.replies === 1 ? "reply" : "replies"),
    li(w.blog_drafts ?? 0, w.blog_drafts === 1 ? "blog draft" : "blog drafts"),
  );
}

function renderNeeds(d) {
  const list = $("needs");
  list.replaceChildren();
  const needs = d.needs_you || [];
  needs.forEach((n, i) => {
    const row = el("li", "need");
    row.append(el("span", "need-n", i + 1));
    const l = el("span", "need-l", n.label);
    const a = el("a", "btn-line btn-sm", "Open");
    a.href = safeAnchor(n.anchor);
    row.append(l, el("span", "need-t", `~${n.minutes} min`), a);
    list.append(row);
  });
  if (needs.length < 3) {
    const row = el("li", "need done");
    row.append(
      el("span", "need-n", "✓"),
      el(
        "span",
        "need-l",
        needs.length ? "Nothing else. You're done after that." : "Nothing needs you this week. You're done.",
      ),
    );
    list.append(row);
  }
}

function renderPost(d) {
  const s = d.shiplog;
  const checks = $("post-checks");
  if (!s?.post) {
    $("post-text").textContent = "No post this week. Quiet weeks are fine.";
    $("post-meta").textContent = "";
    checks.className = "chip";
    checks.textContent = "";
    $("copy-post").hidden = true;
    $("copy-thread").hidden = true;
    $("post-verdict").textContent = "Skip";
    $("post-reason").textContent = "Nothing worth posting this week.";
    return;
  }
  checks.className = `chip ${s.checks === "passed" ? "ok" : s.checks === "failed" ? "bad" : ""}`;
  checks.textContent =
    s.checks === "passed"
      ? "✓ checks passed"
      : s.checks === "failed"
        ? "checks failed: see check.md"
        : "checks not run";
  $("post-text").textContent = s.post;
  $("post-meta").textContent =
    `${s.post_length}/280 characters · draft from ${s.date}${s.thread.length ? ` · thread of ${s.thread.length}` : ""}`;
  $("copy-post").hidden = false;
  $("copy-post").onclick = (e) => copy(s.post, e.currentTarget);
  $("copy-thread").hidden = !s.thread.length;
  $("copy-thread").onclick = (e) => copy(s.thread.join("\n\n"), e.currentTarget);
  const imgs = $("image-buttons");
  imgs.replaceChildren();
  (d.images || []).forEach((p, i) => {
    const b = el("button", "btn-line", `Download image ${i + 1}`);
    b.type = "button";
    b.onclick = () => download(p, b);
    imgs.append(b);
  });
  const verdictWord = { post: "Post it", maybe: "Maybe", quiet: "Skip" }[s.signal] || s.signal;
  $("post-verdict").textContent = verdictWord;
  const flat = plain(s.recommendation)
    .replace(/\s*\n\s*-?\s*/g, " ")
    .replace(/\bpost\.md\b/g, "the post")
    .replace(/\b(\w+)\.md\b/g, "$1");
  // first sentence after "Signal: x." (a sentence ends at ". " so version numbers like 0.4.0 stay whole)
  $("post-reason").textContent = (
    /^Signal: \w+\.\s*(.*?\.)(?=\s|$)/.exec(flat)?.[1] ||
    flat.split(/\.\s/)[0] ||
    ""
  ).trim();
  $("post-sources").textContent = plain(s.sources);
}

function renderThreads(d) {
  const o = d.opportunities,
    list = $("thread-list");
  list.replaceChildren();
  const engage = o ? o.entries.filter((e) => e.recommendation === "Engage") : [];
  $("threads-meta").textContent = o
    ? `${engage.length} worth a reply, from ${o.candidates} public GitHub issues · replies say you built Breakra`
    : "";
  if (!engage.length) {
    list.append(el("p", "small", "No threads worth a reply this week."));
    return;
  }
  for (const e of engage) {
    const row = el("div", "thread"),
      top = el("div", "thread-top");
    top.append(link(e.title, e.url));
    const right = el("span", "actions-inline");
    right.append(chip(`Breakra: ${e.can || "?"}`));
    const b = el("button", "btn-line btn-sm", "Copy reply");
    b.type = "button";
    b.onclick = () => copy(e.reply, b);
    right.append(b);
    top.append(right);
    row.append(top, el("p", "small", e.discussing));
    const det = el("details");
    det.append(el("summary", "", "Show the suggested reply"), el("blockquote", "", e.reply));
    row.append(det);
    list.append(row);
  }
}

function renderFound(d) {
  const api = $("api-list");
  api.replaceChildren();
  const rows = d.api_changes || [];
  if (!rows.length) api.append(el("p", "small", "No API changed since the previous scan."));
  for (const r of rows) {
    const row = el("div", "row");
    row.append(el("span", "", r.api));
    const v = String(r.verdict || "").replace("no_changes", "no change");
    row.append(
      el("span", `v ${["block", "review", "safe"].includes(r.verdict) ? r.verdict : ""}`, v.toUpperCase()),
    );
    row.append(
      el(
        "span",
        "small",
        r.paths != null
          ? `${r.paths} path${r.paths === 1 ? "" : "s"}${r.not_assessed ? ` · ${r.not_assessed} not assessed` : ""}`
          : "",
      ),
    );
    row.append(
      r.finding
        ? link(r.worth_a_look ? "Worth a look ↗" : "Details ↗", gh(r.finding), "small")
        : el("span", "small", ""),
    );
    api.append(row);
  }
  const bi = d.breakra_issues || {};
  const open = bi.top || [],
    fixed = bi.fixed || 0,
    confirmedOpen = bi.confirmed || 0,
    observed = bi.observed || 0;
  $("bk-meta").textContent = `${fixed} fixed · ${confirmedOpen} open · ${observed} observed, not yet reduced`;
  const total = fixed + confirmedOpen + observed || 1,
    bar = $("bk-bar");
  bar.replaceChildren();
  for (const [n, cls] of [
    [fixed, "b-fixed"],
    [confirmedOpen, "b-open"],
    [observed, "b-obs"],
  ]) {
    const i = el("i", cls);
    i.style.width = `${(100 * n) / total}%`;
    bar.append(i);
  }
  bar.setAttribute("aria-label", `${fixed} fixed, ${confirmedOpen} open, ${observed} observed`);
  const box = $("bk-open");
  box.replaceChildren();
  if (!open.length) box.append(el("p", "small", "No open confirmed issues."));
  for (const i of open) {
    const r = el("div", "bk-row");
    r.append(el("span", "bk-id", `#${i.id}`), el("span", "", i.title));
    box.append(r);
  }
  const btn = $("copy-fixes");
  btn.hidden = !d.fix_list;
  btn.onclick = () => copy(d.fix_list, btn);
}

function renderNumbers(d) {
  const c = d.counter,
    box = $("numbers");
  box.replaceChildren();
  if (!c) return;
  const L = c.lifetime;
  const items = [
    [L.apis_analyzed, "public APIs analyzed"],
    [L.comparisons_completed, "contract comparisons"],
    [L.breakra_issues.confirmed, "Breakra issues confirmed"],
    [L.breakra_issues.fix_merged, "Breakra fixes shipped"],
  ];
  for (const [n, t] of items) {
    const x = el("div", "num");
    x.append(el("b", "", n), el("span", "", t));
    box.append(x);
  }
  const ad = c.adoption || {},
    measured = ["developer_trials", "repeat_usage", "paid_x402_calls"].some((k) => ad[k] != null);
  const x = el("div", `num${measured ? "" : " none"}`);
  x.append(
    el(
      "b",
      "",
      measured
        ? `${ad.developer_trials ?? "–"} / ${ad.repeat_usage ?? "–"} / ${ad.paid_x402_calls ?? "–"}`
        : "Not measured yet",
    ),
    el("span", "", "adoption: trials · repeat use · paid calls"),
  );
  box.append(x);
  $("numbers-note").textContent =
    `As of ${c.as_of} · breakra@${c.pinned_breakra}${L.breakra_issues.fix_by_refusal ? ` · ${L.breakra_issues.fix_by_refusal} of the fixes is a fast "too complex" refusal, not an analysis` : ""}`;
  $("updated").textContent = `Desk updated ${dayTime(d.generated)}.`;
}

function render(d) {
  renderStatus(d);
  renderSteps(d);
  renderNeeds(d);
  renderPost(d);
  renderThreads(d);
  renderFound(d);
  renderNumbers(d);
}

function show(signedIn) {
  $("signin").hidden = signedIn;
  $("desk").hidden = !signedIn;
  $("signout").hidden = !signedIn;
  $("top-status").hidden = !signedIn;
}

async function start(token) {
  TOKEN = token;
  try {
    const d = await (await ghFetch("desk/desk.json")).json();
    render(d);
    show(true);
    $("load-error").textContent = "";
    return true;
  } catch (e) {
    TOKEN = null;
    show(false);
    $("signin-error").textContent = e.message;
    return false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  $("signin-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const t = $("token").value.trim();
    if (!t) return;
    if (await start(t)) {
      store.set(t, $("remember").checked);
      $("token").value = "";
    } else store.clear();
  });
  $("signout").addEventListener("click", () => {
    store.clear();
    TOKEN = null;
    show(false);
    $("signin-error").textContent = "";
  });
  const saved = store.get();
  if (saved)
    start(saved).then((ok) => {
      if (!ok) store.clear();
    });
  else show(false);
});

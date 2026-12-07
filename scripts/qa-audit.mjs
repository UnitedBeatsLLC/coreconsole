#!/usr/bin/env node
/**
 * qa-audit.mjs — self-contained E2E route / console / network audit over CDP.
 *
 * WHY THIS EXISTS: the audit needs to answer "does every route render and is it
 * clean?", not "does a link appear". Sampling pages hides the failures that matter
 * (hydration mismatch, a 404'd chunk, an unguarded API). This drives a real browser
 * over a complete route manifest and records everything the page says about itself.
 *
 * It attaches to an ALREADY-RUNNING browser via CDP (default Edge on :9222) and
 * opens its own tab, so it never disturbs the user's existing tabs or profile.
 *
 * Usage:
 *   node scripts/qa-audit.mjs --base http://localhost:3010/aicrm [--cdp http://127.0.0.1:9222]
 *                             [--keep] [--json out.json]
 *                             [--login email:password]
 *
 * Flags:
 *   --base   Base URL INCLUDING basePath (required), e.g. http://localhost:3010/aicrm
 *   --cdp    CDP HTTP endpoint (default http://127.0.0.1:9222)
 *   --keep   Leave the audit tab open instead of closing it
 *   --json   Write the full machine-readable result to a file
 *   --login  Authenticate as this user first and sweep WITH the session cookie.
 *            Format `email:password`. Flips the expectation: protected routes
 *            should now return 200, and a 401 on one becomes a finding.
 *
 * WHY --login EXISTS: the unauthenticated sweep proves the gate holds, which is
 * necessary but not sufficient — it never exercises a component with real data
 * flowing. A CRUD path can be correctly guarded and still be broken. Running the
 * same sweep authenticated is what closes that gap.
 *
 * DELIBERATE SAFETY POSTURE: the sweep is read-only. Authenticated mode performs
 * only the login call plus GETs, so it reads the demo dataset without creating,
 * changing or deleting anything — nothing to clean up, no risk to real data.
 * Write paths are covered by unit tests instead of pointed at a live database.
 *
 * Unauthenticated mode additionally asserts the guard: protected endpoints are
 * called WITHOUT credentials and a 200 on one is reported as a security finding.
 */

const args = process.argv.slice(2);
const arg = (name, dflt) => {
  const i = args.indexOf(name);
  return i === -1 ? dflt : args[i + 1];
};
const flag = (name) => args.includes(name);

const BASE = arg("--base")?.replace(/\/+$/, "");
const CDP = (arg("--cdp") || "http://127.0.0.1:9222").replace(/\/+$/, "");
const KEEP = flag("--keep");
const JSON_OUT = arg("--json");
const LOGIN = arg("--login");

// Set once login succeeds. Flips every expectation below from "must be guarded"
// to "must actually work".
let AUTHED = false;

if (!BASE) {
  console.error("Usage: node scripts/qa-audit.mjs --base http://localhost:3010/aicrm [--cdp http://127.0.0.1:9222] [--keep] [--json out.json]");
  process.exit(2);
}

/* ─────────────────────────── route manifest ─────────────────────────── */

// Pages: real UI routes. `/contacts/:id` uses a syntactically-valid but
// non-existent id on purpose — we want to see the NOT-FOUND path, not a crash.
const PAGES = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/contacts",
  "/contacts/00000000-0000-0000-0000-000000000000",
];

// API routes grouped by expected behaviour when called UNAUTHENTICATED.
// A protected route that answers 200 here is a security finding, not a pass.
const API_PROTECTED = [
  "/api/auth/me",
  "/api/auth/logout",
  "/api/contacts",
  "/api/contacts/export",
  "/api/leads/00000000-0000-0000-0000-000000000000",
  "/api/tasks",
  "/api/properties",
  "/api/team",
  "/api/pipelines",
  "/api/pipelines/board",
  "/api/campaigns",
  "/api/social",
  "/api/vault",
  "/api/secrets",
  "/api/router",
  "/api/hypernexus",
  "/api/hypernexus/tools",
  "/api/hypernexus/workflows",
  "/api/workflows",
  "/api/funnels",
  "/api/communications",
];

// Routes expected to be reachable without a session.
const API_PUBLIC = [
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/verify-email",
  "/api/help",
];

/* ───────────────────────────── CDP plumbing ───────────────────────────── */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newTarget() {
  const res = await fetch(`${CDP}/json/new?about:blank`, { method: "PUT" });
  if (!res.ok) throw new Error(`CDP refused new tab: ${res.status}`);
  return res.json();
}

async function closeTarget(id) {
  try {
    await fetch(`${CDP}/json/close/${id}`);
  } catch {
    /* best-effort: a tab we cannot close is not worth failing the audit over */
  }
}

/** Minimal CDP client over the target's page websocket. */
function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  const pending = new Map();
  const listeners = new Map();
  let seq = 0;

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) {
        reject(new Error(msg.error.message));
      } else {
        resolve(msg.result);
      }
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of listeners.get(msg.method)) fn(msg.params);
    }
  };

  const open = new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = (e) => reject(new Error("CDP websocket error: " + (e.message || "connect failed")));
  });

  return {
    open,
    send(method, params = {}) {
      const id = ++seq;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
        // A hung CDP call must not stall the whole sweep.
        setTimeout(() => {
          if (pending.has(id)) {
            pending.delete(id);
            reject(new Error(`CDP timeout: ${method}`));
          }
        }, 30000);
      });
    },
    on(method, fn) {
      if (!listeners.has(method)) listeners.set(method, []);
      listeners.get(method).push(fn);
    },
    close() {
      try {
        ws.close();
      } catch {}
    },
  };
}

/* ───────────────────────────── page sweep ───────────────────────────── */

async function auditPage(cdp, path, findings) {
  const url = BASE + path;
  // Reset per-navigation telemetry so findings attribute to the right route.
  const local = { console: [], exceptions: [], network: [], status: null, title: "", notes: [] };
  // Telemetry collection gate. The API sweep runs via Runtime.evaluate in whatever
  // page happens to be loaded, so its intentional unauthenticated probes (which are
  // SUPPOSED to 401) were being attributed to the last-visited page and reported as
  // "network problems". A QA tool that cries wolf is worse than none, so collection
  // is switched off once the page sweep ends.
  let collecting = true;

  const onConsole = (p) => {
    if (["error", "warning", "assert"].includes(p.type)) {
      const text = (p.args || [])
        .map((a) => (a.value !== undefined ? String(a.value) : a.description || a.type))
        .join(" ");
      local.console.push({ type: p.type, text: text.slice(0, 500) });
    }
  };
  const onException = (p) => {
    const d = p.exceptionDetails || {};
    local.exceptions.push({
      text: (d.exception?.description || d.text || "unknown exception").slice(0, 800),
      url: d.url,
      line: d.lineNumber,
    });
  };
  const onNetFail = (p) => {
    if (!collecting) return;
    // Aborts from our own navigation teardown are noise; real failures are not.
    if (p.blockedReason || p.errorText === "net::ERR_ABORTED") return;
    local.network.push({ kind: "failed", url: (p.request?.url || "").slice(0, 300), reason: p.errorText });
  };
  const onResp = (p) => {
    if (!collecting) return;
    if (p.response.status >= 400) {
      local.network.push({ kind: "http", status: p.response.status, url: (p.response.url || "").slice(0, 300) });
    }
    if (p.type === "Document") local.status = p.response.status;
  };
  const onLog = (p) => {
    if (!collecting) return;
    const e = p.entry || {};
    if (["error", "warning"].includes(e.level)) {
      local.network.push({ kind: "log", level: e.level, text: (e.text || "").slice(0, 400), url: (e.url || "").slice(0, 200) });
    }
  };

  cdp.on("Runtime.consoleAPICalled", onConsole);
  cdp.on("Runtime.exceptionThrown", onException);
  cdp.on("Network.loadingFailed", onNetFail);
  cdp.on("Network.responseReceived", onResp);
  cdp.on("Log.entryAdded", onLog);

  try {
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Log.enable");
    await cdp.send("Network.enable");

    await cdp.send("Page.navigate", { url });
    // Give hydration + lazy chunks a real chance to settle and to fail visibly.
    await sleep(2200);

    // Scroll the full document so lazy sections / below-fold fetches actually run.
    await cdp.send("Runtime.evaluate", {
      expression: "window.scrollTo(0, document.body.scrollHeight)",
    });
    await sleep(900);

    const [title, readyState, bodyLen, nextData] = await Promise.all([
      cdp.send("Runtime.evaluate", { expression: "document.title", returnByValue: true }),
      cdp.send("Runtime.evaluate", { expression: "document.readyState", returnByValue: true }),
      cdp.send("Runtime.evaluate", { expression: "(document.body && document.body.innerText || '').length", returnByValue: true }),
      cdp.send("Runtime.evaluate", {
        expression: "!!document.querySelector('#__next') || !!document.querySelector('main') || document.body.children.length > 0",
        returnByValue: true,
      }),
    ]);

    local.title = title.result?.value ?? "";
    local.readyState = readyState.result?.value ?? "";
    local.bodyTextLen = bodyLen.result?.value ?? 0;
    local.hasContent = !!nextData.result?.value;

    // Blank/white-screen detection: a rendered route must produce visible text.
    if ((local.bodyTextLen || 0) < 40 && local.status !== 404) {
      local.notes.push("SUSPECT BLANK SCREEN — body text under 40 chars");
    }
  } catch (err) {
    local.notes.push("navigation error: " + err.message);
  }

  findings.push({ path, url, ...local });
  collecting = false;
  return local;
}

/** API probe straight through the page's origin (same-origin, no auth). */
async function auditApi(cdp, path, findings, expectProtected) {
  const url = BASE + path;
  let status = null,
    bodyHead = "",
    err = null;
  try {
    const r = await cdp.send("Runtime.evaluate", {
      expression: `fetch(${JSON.stringify(url)}, {method:'GET', credentials:'same-origin'}).then(async r => JSON.stringify({s:r.status, t:(await r.text()).slice(0,300)})).catch(e => JSON.stringify({s:0, t:'FETCH_ERR '+e.message}))`,
      awaitPromise: true,
      returnByValue: true,
    });
    const parsed = JSON.parse(r.result.value);
    status = parsed.s;
    bodyHead = parsed.t;
  } catch (e) {
    err = e.message;
  }

  const notes = [];
  if (AUTHED) {
    // Authenticated sweep: these routes are SUPPOSED to answer 200 now. A 401 here
    // means the session cookie did not reach the handler — a real functional bug,
    // not a security pass.
    if (expectProtected && (status === 401 || status === 403)) {
      notes.push(`AUTH: authenticated request was rejected with ${status} — session not reaching the handler?`);
    }
  } else {
    // Unauthenticated sweep: assert the gate holds.
    if (expectProtected && status === 200) {
      notes.push("SECURITY: unauthenticated request returned 200 on a protected route");
    }
    if (expectProtected && (status === 401 || status === 403 || status === 302 || status === 307)) {
      /* correctly guarded */
    }
  }
  if (status >= 500) notes.push(`server error on ${expectProtected ? "protected" : "public"} route: ${status}`);
  if (status === 0) notes.push("network failure: " + (err || bodyHead));

  findings.push({
    path,
    url,
    kind: "api",
    expectProtected,
    status,
    bodyHead,
    console: [],
    exceptions: [],
    network: [],
    notes,
  });
  return status;
}

/* ─────────────────────────────── main ─────────────────────────────── */

async function main() {
  console.log(`CDP : ${CDP}`);
  console.log(`BASE: ${BASE}\n`);

  const target = await newTarget();
  const cdp = connect(target.webSocketDebuggerUrl);
  await cdp.open;

  const findings = [];
  const started = Date.now();

  // AUTHENTICATED MODE: log in from inside the page so the browser stores the
  // session cookie for this origin. Everything after this — page sweep AND api
  // sweep — then runs with the real session, exercising the data path rather than
  // just the gate. `credentials:'same-origin'` on the later fetches picks it up.
  if (LOGIN) {
    const sep = LOGIN.indexOf(":");
    const email = LOGIN.slice(0, sep);
    const password = LOGIN.slice(sep + 1);
    console.log("── LOGIN ───────────────────────────────────");
    try {
      // Navigate to the origin first so the cookie has somewhere to live.
      await cdp.send("Page.enable");
      await cdp.send("Page.navigate", { url: BASE + "/login" });
      await sleep(1500);
      const r = await cdp.send("Runtime.evaluate", {
        expression: `fetch(${JSON.stringify(BASE + "/api/auth/login")},{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({email:${JSON.stringify(email)},password:${JSON.stringify(password)}})}).then(async r=>JSON.stringify({s:r.status,t:(await r.text()).slice(0,200)})).catch(e=>JSON.stringify({s:0,t:'ERR '+e.message}))`,
        awaitPromise: true,
        returnByValue: true,
      });
      const res = JSON.parse(r.result.value);
      // Confirm the cookie actually landed rather than trusting the 200.
      const me = await cdp.send("Runtime.evaluate", {
        expression: `fetch(${JSON.stringify(BASE + "/api/auth/me")},{credentials:'same-origin'}).then(r=>r.status)`,
        awaitPromise: true,
        returnByValue: true,
      });
      AUTHED = res.s === 200 && me.result.value === 200;
      console.log(`login=${res.s}  me=${me.result.value}  -> ${AUTHED ? "AUTHENTICATED" : "NOT AUTHENTICATED"}`);
      if (!AUTHED) {
        console.log(`  ↳ falling back to unauthenticated sweep. body: ${res.t}`);
      }
    } catch (e) {
      console.log(`  ↳ login failed (${e.message}); falling back to unauthenticated sweep`);
    }
    console.log("");
  }

  console.log("── PAGE SWEEP ──────────────────────────────");
  for (const p of PAGES) {
    const r = await auditPage(cdp, p, findings);
    const errCount = r.console.filter((c) => c.type === "error").length + r.exceptions.length;
    const netBad = r.network.length;
    const mark = r.notes.length ? "!!" : errCount || netBad ? "⚠ " : "ok";
    console.log(`${mark} ${r.status ?? "--"} ${p}  (title=${JSON.stringify((r.title || "").slice(0, 32))}, text=${r.bodyTextLen}, err=${errCount}, net=${netBad})`);
    for (const n of r.notes) console.log(`     ↳ ${n}`);
  }

  console.log(`\n── API SWEEP (${AUTHED ? "authenticated" : "unauthenticated"}) ─────────────`);
  for (const p of API_PROTECTED) await auditApi(cdp, p, findings, true);
  for (const p of API_PUBLIC) await auditApi(cdp, p, findings, false);

  // Re-print the API rows grouped so a mixed list stays readable.
  for (const f of findings.filter((f) => f.kind === "api")) {
    const mark = f.notes.length ? "!!" : "ok";
    const want = f.expectProtected ? (AUTHED ? "session" : "guarded") : "public";
    console.log(`${mark} ${String(f.status ?? "--").padStart(3)} ${want.padEnd(7)} ${f.path}`);
    for (const n of f.notes) console.log(`     ↳ ${n}`);
  }

  if (!KEEP) await closeTarget(target.id);
  cdp.close();

  /* ─────────────────────── roll-up report ─────────────────────── */
  const pages = findings.filter((f) => f.kind !== "api");
  const apis = findings.filter((f) => f.kind === "api");

  const consoleErrors = pages.flatMap((f) =>
    f.console.filter((c) => c.type === "error" || c.type === "assert").map((c) => ({ route: f.path, ...c }))
  );
  const exceptions = pages.flatMap((f) => f.exceptions.map((e) => ({ route: f.path, ...e })));
  const netProblems = pages.flatMap((f) => f.network.map((n) => ({ route: f.path, ...n })));
  const secFindings = apis.filter((a) => a.notes.some((n) => n.startsWith("SECURITY")));
  // In authenticated mode the equivalent failure is a protected route rejecting a
  // valid session — a functional bug rather than a security hole, but still a FAIL.
  const authFindings = apis.filter((a) => a.notes.some((n) => n.startsWith("AUTH:")));
  const apiErrors = apis.filter((a) => a.status === 0 || a.status >= 500);

  console.log("\n══════════════ ROLL-UP ══════════════");
  console.log(`Mode                 : ${AUTHED ? "AUTHENTICATED" : "unauthenticated"}`);
  console.log(`Pages visited        : ${pages.length}`);
  console.log(`API routes probed    : ${apis.length}`);
  console.log(`Console errors       : ${consoleErrors.length}`);
  console.log(`Uncaught exceptions  : ${exceptions.length}`);
  console.log(`Network problems     : ${netProblems.length}`);
  console.log(`Auth-guard findings  : ${secFindings.length}`);
  console.log(`Session-reject finds : ${authFindings.length}`);
  console.log(`API server errors    : ${apiErrors.length}`);
  console.log(`Elapsed              : ${((Date.now() - started) / 1000).toFixed(1)}s`);

  if (consoleErrors.length) {
    console.log("\n── CONSOLE ERRORS ──");
    for (const e of consoleErrors.slice(0, 40)) console.log(`  [${e.route}] ${e.text}`);
  }
  if (exceptions.length) {
    console.log("\n── UNCAUGHT EXCEPTIONS ──");
    for (const e of exceptions.slice(0, 40)) console.log(`  [${e.route}] ${e.text} (${e.url}:${e.line})`);
  }
  if (netProblems.length) {
    console.log("\n── NETWORK PROBLEMS ──");
    // Dedupe: a single failed fetch surfaces TWICE — once as Network.responseReceived
    // (the 4xx) and once as Log.entryAdded (the browser's own console error for it).
    // Counting both inflates the number and buries the real signal, so collapse by
    // route+url+status before reporting.
    const seen = new Set();
    const unique = netProblems.filter((n) => {
      const key = `${n.route}|${n.url || n.text || ""}|${n.status || n.level || ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    console.log(`  (${netProblems.length} raw events -> ${unique.length} unique)`);
    for (const n of unique.slice(0, 40)) console.log(`  [${n.route}] ${n.kind} ${n.status || n.level || ""} ${n.url || n.text || ""} ${n.reason || ""}`);
  }
  if (secFindings.length) {
    console.log("\n── AUTH GUARD ──");
    for (const s of secFindings) console.log(`  ${s.path} -> ${s.status}`);
  }
  if (authFindings.length) {
    console.log("\n── SESSION REJECTED ──");
    for (const s of authFindings) console.log(`  ${s.path} -> ${s.status}`);
  }

  const verdict =
    consoleErrors.length === 0 &&
    exceptions.length === 0 &&
    secFindings.length === 0 &&
    authFindings.length === 0 &&
    apiErrors.length === 0
      ? "PASS"
      : secFindings.length || authFindings.length || apiErrors.length
        ? "FAIL"
        : "WARN";
  console.log(`\nVERDICT: ${verdict}`);

  if (JSON_OUT) {
    const fs = await import("node:fs");
    fs.writeFileSync(JSON_OUT, JSON.stringify({ base: BASE, verdict, findings }, null, 2));
    console.log(`Wrote ${JSON_OUT}`);
  }

  process.exit(verdict === "FAIL" ? 1 : 0);
}

main().catch((e) => {
  console.error("AUDIT FAILED:", e.message);
  process.exit(2);
});

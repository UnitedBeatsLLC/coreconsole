// Full route sweep: visit every route in the manifest with telemetry attached,
// then report per-route console errors, uncaught exceptions, and failed requests.
//
// WHY PER-ROUTE ATTRIBUTION: the deliverable asks which route triggered which
// error. Telemetry is scoped by a `current` marker swapped around each navigation,
// so every event is attributed to the route that was live when it arrived.
//
// HYDRATION CHECKS: a 200 response is not a working page. For each route we also
// read rootChildCount / bodyTextLength / skeleton presence, because a blank shell
// with a 200 is the exact failure mode this app has already shown once.

import {
  browserVersion, openInstrumentedPage, closeTab, sleep,
} from './cdp.mjs';
import { readFile, writeFile } from 'node:fs/promises';

const BASE = process.argv[2] || 'https://excellegacyrealtygroup.site';
const MANIFEST = process.argv[3] || 'route-manifest.json';
const OUT = process.argv[4] || 'sweep-report.json';
const SETTLE_MS = Number(process.argv[5] || 4000);

/**
 * Everything we want to know about whether a route actually rendered.
 *
 * NOTE ON THE ROOT SELECTOR: an earlier version used `#__next, #root, main, body > div`
 * and reported `rootChildCount: 0` on every healthy route -- because `body > div`
 * matched an anonymous empty wrapper, not the app shell. That would have been a
 * fleet of false "blank shell" defects. The shell here is `div.flex.h-screen`, and
 * the framework is Next 15 App Router (evidenced by `next-route-announcer` and
 * `script#_R_`), NOT the Pages Router -- so a `#__NEXT_DATA__` check is wrong too.
 *
 * We now measure the app shell by heuristics that cannot be fooled by an empty
 * wrapper: total text length, link/button/nav counts. Those are the real proof of
 * a rendered page.
 */
const PROBE = `(() => {
  // Prefer a structural app-shell match; fall back to the largest div.
  const shell = document.querySelector(
    'div.flex.h-screen, #__next, #root, main, body > div[class]'
  ) || [...document.body.querySelectorAll(':scope > div')]
    .sort((a, b) => b.childElementCount - a.childElementCount)[0];

  const skeletons = document.querySelectorAll(
    '[class*="skeleton" i], [class*="loading" i], [class*="spinner" i], [aria-busy="true"]'
  ).length;
  const imgs = [...document.images];
  const brokenImgs = imgs.filter(i => i.complete && i.naturalWidth === 0)
    .map(i => i.currentSrc || i.src).slice(0, 10);
  const overflowX = document.documentElement.scrollWidth > window.innerWidth + 2;

  const linkCount = document.querySelectorAll('a[href]').length;
  const btnCount = document.querySelectorAll('button').length;
  const navCount = document.querySelectorAll('nav, aside, [role="navigation"]').length;
  const bodyTextLength = (document.body?.innerText || '').length;

  return {
    title: document.title,
    // Kept for continuity with earlier runs, but see note above: alone this is NOT
    // proof of a blank shell. Use the 'rendered' field instead.
    // (No backticks here: this comment lives inside a template literal.)
    rootChildCount: shell ? shell.childElementCount : -1,
    rootTag: shell ? shell.tagName.toLowerCase() + (shell.className ? '.' + String(shell.className).split(' ')[0] : '') : null,
    bodyTextLength,
    // The authoritative "did this page actually render" signal.
    rendered: bodyTextLength > 200 && (linkCount + btnCount) > 3,
    // Next.js App Router markers -- correct framework detection.
    isNext: !!document.querySelector('next-route-announcer, script[id^="_R_"]') || !!window.next?.version,
    skeletons,
    imgCount: imgs.length,
    brokenImgs,
    overflowX,
    interactive: {
      buttons: btnCount,
      inputs: document.querySelectorAll('input, select, textarea').length,
      links: linkCount,
      tabs: document.querySelectorAll('[role="tab"]').length,
      navRegions: navCount,
    },
    forms: [...document.querySelectorAll('form')].map(f => ({
      action: f.getAttribute('action') || '(none)',
      method: (f.getAttribute('method') || 'GET').toUpperCase(),
    })),
  };
})()`;

/** Flatten CDP RemoteObject arguments into readable text. */
const argText = (args) => (args || [])
  .map((a) => a.value ?? a.description ?? a.unserializableValue ?? '')
  .join(' ');

/**
 * Bucket raw CDP events into the report's failure categories.
 * Reads `e.method` and `e.params` -- see the note in cdp.mjs about why those must
 * not be merged into one flat record.
 */
function bucket(events, route) {
  const out = {
    route,
    consoleErrors: [],
    consoleWarnings: [],
    uncaught: [],
    logEntries: [],
    networkFailures: [],
    httpErrors: [],
  };

  for (const e of events) {
    const p = e.params || {};

    switch (e.method) {
      case 'Runtime.consoleAPICalled': {
        // params.type is the console level: log|debug|info|error|warning|assert.
        const text = argText(p.args);
        const level = p.type || 'log';
        if (level === 'error' || level === 'assert') out.consoleErrors.push(text);
        else if (level === 'warning' || level === 'warn') out.consoleWarnings.push(text);
        else out.logEntries.push({ level, text: text.slice(0, 300) });
        break;
      }

      case 'Runtime.exceptionThrown': {
        const d = p.exceptionDetails || {};
        out.uncaught.push({
          text: (d.exception?.description || d.text || '').slice(0, 600),
          url: d.url,
          line: d.lineNumber,
        });
        break;
      }

      case 'Log.entryAdded': {
        const le = p.entry || {};
        if (le.level === 'error') {
          out.logEntries.push({
            level: 'browser-error',
            text: (le.text || '').slice(0, 400),
            source: le.source,
            url: le.url,
          });
        }
        break;
      }

      case 'Network.loadingFailed': {
        out.networkFailures.push({
          // loadingFailed carries requestId, not url; call sites can join it
          // against requestWillBeSent when a full URL is needed.
          url: p.url || p.requestId,
          reason: p.errorText,
          type_: p.type,
          blocked: p.blockedReason,
          cors: p.corsErrorStatus,
        });
        break;
      }

      case 'Network.responseReceived': {
        const r = p.response || {};
        if (r.status >= 400) {
          out.httpErrors.push({
            url: r.url,
            status: r.status,
            statusText: r.statusText,
            mime: r.mimeType,
            fromDiskCache: r.fromDiskCache,
            fromServiceWorker: r.fromServiceWorker,
          });
        }
        break;
      }

      default:
        break;
    }
  }
  return out;
}

async function main() {
  const ver = await browserVersion();
  console.log('browser:', ver.Browser);
  const routes = JSON.parse(await readFile(MANIFEST, 'utf8'));
  console.log(`sweeping ${routes.length} routes on ${BASE} (settle ${SETTLE_MS}ms)\n`);

  const { page, target } = await openInstrumentedPage(BASE, 3000);
  const results = [];
  const routeMarks = [];

  // Attribute every event to whatever route was active when it arrived.
  let current = '(startup)';
  page.onEvent((rec) => routeMarks.push({ route: current, ts: rec.ts, rec }));

  for (const route of routes) {
    current = route;
    const before = routeMarks.length;
    const url = route.startsWith('http') ? route : BASE + route;
    process.stdout.write(`>> ${route} ... `);

    try {
      await page.goto(url, SETTLE_MS);
    } catch (e) {
      console.log('NAV-FAIL', String(e).slice(0, 60));
    }

    // Scroll to trigger lazy-loaded sections, per the directive.
    await page.evaluate('window.scrollTo(0, document.body.scrollHeight); true');
    await sleep(700);
    await page.evaluate('window.scrollTo(0, 0); true');
    await sleep(400);

    const probe = await page.evaluate(PROBE);
    const slice = routeMarks.slice(before).map((m) => m.rec);
    const b = bucket(slice, route);
    results.push({ route, probe: probe.value, ...b });

    const problems =
      b.consoleErrors.length + b.uncaught.length
      + b.networkFailures.length + b.httpErrors.length;
    // Use `rendered`, not rootChildCount -- see the PROBE note.
    const blank = probe.value && probe.value.rendered === false;
    console.log(
      `ok  text=${probe.value?.bodyTextLength ?? '?'} `
      + `links=${probe.value?.interactive?.links ?? '?'} `
      + `btns=${probe.value?.interactive?.buttons ?? '?'} `
      + `problems=${problems}${blank ? '  ** NOT RENDERED **' : ''}`,
    );
  }

  const summary = {
    base: BASE,
    startedAt: new Date().toISOString(),
    browser: ver.Browser,
    routeCount: routes.length,
    totals: {
      consoleErrors: results.reduce((n, r) => n + r.consoleErrors.length, 0),
      uncaught: results.reduce((n, r) => n + r.uncaught.length, 0),
      networkFailures: results.reduce((n, r) => n + r.networkFailures.length, 0),
      httpErrors: results.reduce((n, r) => n + r.httpErrors.length, 0),
    },
    results,
  };
  await writeFile(OUT, JSON.stringify(summary, null, 2));

  console.log('\n=== TOTALS ===');
  console.log(JSON.stringify(summary.totals, null, 2));
  console.log('\n=== ROUTES WITH PROBLEMS ===');
  for (const r of results) {
    const n = r.consoleErrors.length + r.uncaught.length
      + r.networkFailures.length + r.httpErrors.length;
    const blank = r.probe && r.probe.rendered === false;
    if (n || blank) {
      console.log(`\n--- ${r.route} (${n} problems${blank ? ', NOT RENDERED' : ''}) ---`);
      for (const x of r.consoleErrors) console.log('  console.error:', x.slice(0, 200));
      for (const x of r.uncaught) console.log('  uncaught:', (x.text || '').slice(0, 250));
      for (const x of r.networkFailures) {
        console.log('  netfail:', String(x.url).slice(0, 90), '|', x.reason, x.cors ? '| CORS' : '');
      }
      for (const x of r.httpErrors) console.log('  http:', x.status, String(x.url).slice(0, 100));
    }
  }
  console.log('\nwrote', OUT);

  await closeTab(target.id);
  await sleep(200);
  process.exit(0);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });

// Route discovery: enumerate every navigable surface of a live app by walking the
// DOM (anchors, nav items, buttons that soft-navigate) rather than guessing URLs.
//
// WHY DOM WALKING: the audit directive is explicit that a rendered link is not proof
// a route works -- but the reverse is also true: a route the code supports may have
// no visible link (deep-linked detail views, tab query params, admin-only panels).
// So we take the union of DOM-discovered links AND any route manifest the app
// exposes, then deduplicate.

import { browserVersion, listTargets, openInstrumentedPage, sleep } from './cdp.mjs';

const BASE = process.argv[2] || 'https://excellegacyrealtygroup.site';
const OUT = process.argv[3] || 'routes.json';

const DISCOVER = `(() => {
  const out = { links: [], buttons: [], navText: [], meta: {} };

  // Every same-origin anchor, normalised and stripped of hash/scroll noise.
  for (const a of document.querySelectorAll('a[href]')) {
    try {
      const u = new URL(a.getAttribute('href'), location.href);
      if (u.origin !== location.origin) continue;
      u.hash = '';
      out.links.push({
        href: u.pathname + u.search,
        text: (a.innerText || a.getAttribute('aria-label') || '').trim().slice(0, 80),
      });
    } catch {}
  }

  // Buttons and role=tab elements often drive soft navigation or sub-tab swaps.
  for (const b of document.querySelectorAll('button, [role="tab"], [role="menuitem"]')) {
    const t = (b.innerText || b.getAttribute('aria-label') || '').trim();
    if (t && t.length < 60) out.buttons.push(t);
  }

  // Structural signals: what framework, what title, what auth state.
  out.meta = {
    title: document.title,
    // next/data presence or a __NEXT_DATA__ marker distinguishes SSR from CSR shell.
    isNext: !!document.querySelector('script#__NEXT_DATA__') || !!window.__NEXT_DATA__,
    // A root node with no children is the classic failed-hydration / blank-shell bug.
    rootChildCount: (document.querySelector('#__next, #root, main, body > div') || { childElementCount: -1 }).childElementCount,
    bodyTextLength: (document.body?.innerText || '').length,
    hasLoginForm: !!document.querySelector('input[type="password"]'),
    viewport: { w: innerWidth, h: innerHeight },
  };

  // Sidebar / nav regions, captured verbatim so we can map them against the
  // competitor IA inventories later.
  for (const nav of document.querySelectorAll('nav, aside, [role="navigation"]')) {
    out.navText.push((nav.innerText || '').trim().slice(0, 2000));
  }

  return out;
})()`;

async function main() {
  const ver = await browserVersion();
  console.log('browser:', ver.Browser);

  const targets = await listTargets();
  const sameOrigin = targets.filter(
    (t) => t.type === 'page' && t.url.startsWith(BASE),
  );
  console.log(`existing tabs on ${BASE}: ${sameOrigin.length}`);

  const { page, target } = await openInstrumentedPage(BASE, 4500);
  console.log('opened audit tab:', target.id);

  const discovered = await page.evaluate(DISCOVER);
  const links = [...new Set((discovered.value?.links || []).map((l) => l.href))]
    .filter((h) => h.startsWith('/'))
    .sort();

  const result = {
    base: BASE,
    discoveredAt: new Date().toISOString(),
    meta: discovered.value?.meta || {},
    navText: discovered.value?.navText || [],
    buttons: [...new Set(discovered.value?.buttons || [])].sort(),
    links,
    sameOriginTabs: sameOrigin.map((t) => ({ id: t.id, url: t.url, title: t.title })),
  };

  const { writeFile } = await import('node:fs/promises');
  await writeFile(OUT, JSON.stringify(result, null, 2));

  console.log('\n=== META ===');
  console.log(JSON.stringify(result.meta, null, 2));
  console.log(`\n=== LINKS (${links.length}) ===`);
  for (const l of links) console.log('  ', l);
  console.log(`\n=== BUTTONS/TABS (${result.buttons.length}) ===`);
  for (const b of result.buttons) console.log('  ', b);
  if (result.navText.length) {
    console.log('\n=== NAV TEXT ===');
    for (const n of result.navText) console.log('---\n' + n);
  }
  console.log('\nwrote', OUT);

  // Close only the tab WE opened. User tabs are never touched.
  const { closeTab } = await import('./cdp.mjs');
  await closeTab(target.id);
  await sleep(200);
  process.exit(0);
}

main().catch((e) => { console.error('FATAL', e); process.exit(1); });

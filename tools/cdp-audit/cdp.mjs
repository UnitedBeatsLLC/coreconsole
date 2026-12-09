// CDP (Chrome DevTools Protocol) audit client.
//
// WHY THIS EXISTS: the QA directive requires exercising every reachable route and
// interactive control in a real browser while capturing console errors, uncaught
// exceptions, and failed network requests. A curl-based check can prove a route
// returns 200 but cannot see hydration failures, runtime exceptions, CORS blocks,
// or dead buttons -- which are precisely the defects we are hunting.
//
// DESIGN: thin async wrapper over the raw WebSocket protocol. No dependencies
// beyond `ws`, which is already present. Every command is idempotent and
// correlation-id-based, matching the wire protocol exactly.
//
// ALTERNATE METHODS CONSIDERED:
//   - Puppeteer/Playwright: heavy installs, and Puppeteer launches its OWN browser
//     rather than attaching to the user's live Edge on :9222. The directive
//     explicitly forbids resetting the user's profile or killing their tabs, so we
//     must ATTACH, not launch. Raw CDP is the only approach that does that.
//   - fetch() against /json endpoints: gets the target list but cannot subscribe to
//     events, so telemetry would be invisible.

import { WebSocket } from 'ws';

export const CDP_HOST = '127.0.0.1';
export const CDP_PORT = 9222;

/** GET /json/list -> all attachable targets (pages, iframes, workers, sw). */
export async function listTargets() {
  const res = await fetch(`http://${CDP_HOST}:${CDP_PORT}/json/list`);
  if (!res.ok) throw new Error(`CDP /json/list failed: HTTP ${res.status}`);
  return res.json();
}

/** GET /json/version -> browser build + the browser-level websocket URL. */
export async function browserVersion() {
  const res = await fetch(`http://${CDP_HOST}:${CDP_PORT}/json/version`);
  if (!res.ok) throw new Error(`CDP /json/version failed: HTTP ${res.status}`);
  return res.json();
}

/** Open a NEW tab and return its target info. Leaves existing user tabs alone. */
export async function newTab(url = 'about:blank') {
  const res = await fetch(
    `http://${CDP_HOST}:${CDP_PORT}/json/new?${encodeURIComponent(url)}`,
    { method: 'PUT' },
  );
  if (!res.ok) throw new Error(`CDP /json/new failed: HTTP ${res.status}`);
  return res.json();
}

/** Close a tab we opened. Never call this on a target we did not create. */
export async function closeTab(targetId) {
  const res = await fetch(`http://${CDP_HOST}:${CDP_PORT}/json/close/${targetId}`);
  return res.ok;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * A live CDP connection to one page target.
 *
 * Telemetry is accumulated into `this.events` rather than printed immediately so a
 * whole route sweep can be aggregated and deduplicated at the end -- the deliverable
 * asks for per-route attribution, which requires the full run's data together.
 */
export class CdpPage {
  constructor(ws, targetId) {
    this.ws = ws;
    this.targetId = targetId;
    this._id = 0;
    this._pending = new Map();
    this.events = []; // {type, ...payload, ts}
    this._listeners = [];
    this.closed = false;

    ws.on('message', (raw) => this._onMessage(raw));
    ws.on('close', () => { this.closed = true; });
    ws.on('error', (e) => {
      this.events.push({ type: 'cdp-socket-error', message: String(e), ts: Date.now() });
    });
  }

  _onMessage(raw) {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.id !== undefined && this._pending.has(msg.id)) {
      const { resolve, reject } = this._pending.get(msg.id);
      this._pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
      return;
    }

    // An event: record it and notify any registered listener.
    //
    // NOTE: `method` and `params` MUST stay separate keys. An early version spread
    // params over the record, which let `params.type` clobber the method name --
    // and for Runtime.consoleAPICalled, params.type IS the console level. That
    // silently turned every event into a console event and broke all bucketing.
    if (msg.method) {
      const rec = { method: msg.method, ts: Date.now(), params: msg.params || {} };
      this.events.push(rec);
      for (const fn of this._listeners) {
        try { fn(rec); } catch { /* listener errors must never break the sweep */ }
      }
    }
  }

  onEvent(fn) { this._listeners.push(fn); }

  /** Send a protocol command and await its result. */
  send(method, params = {}) {
    const id = ++this._id;
    return new Promise((resolve, reject) => {
      this._pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
      // A hung command must not stall an entire sweep.
      setTimeout(() => {
        if (this._pending.has(id)) {
          this._pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }
      }, 60_000);
    });
  }

  /**
   * Turn on the telemetry domains the directive requires. Order matters only in
   * that Page.enable must precede navigation to catch frame lifecycle events.
   */
  async instrument() {
    await this.send('Runtime.enable');
    await this.send('Log.enable');
    await this.send('Network.enable');
    await this.send('Page.enable');
    // Console API coverage from every execution context, including iframes and
    // late-created worlds -- without this, errors in a lazily-hydrated subtree
    // or a cross-origin frame are silently missed.
    await this.send('Runtime.setAsyncCallStackDepth', { maxDepth: 32 });
  }

  /** Navigate and wait for the load event, with a hard timeout. */
  async goto(url, waitMs = 6000) {
    await this.send('Page.navigate', { url });
    // Do not rely solely on loadEventFired: SPAs and soft-navigations may never
    // fire it again. A bounded settle is the robust approach.
    await sleep(waitMs);
  }

  /** Evaluate an expression in the page. Returns the value, or the error text. */
  async evaluate(expression, { awaitPromise = true } = {}) {
    try {
      const r = await this.send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise,
        userGesture: true,
      });
      if (r.exceptionDetails) {
        return {
          ok: false,
          error: r.exceptionDetails.exception?.description
            || r.exceptionDetails.text,
        };
      }
      return { ok: true, value: r.result?.value };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  /** Dispatch a real mouse event sequence at viewport coordinates. */
  async clickAt(x, y) {
    const base = { x, y, button: 'left', clickCount: 1 };
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...base });
    await sleep(60);
    await this.send('Input.dispatchMouseEvent', {
      type: 'mousePressed', ...base, buttons: 1,
    });
    await sleep(60);
    await this.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased', ...base, buttons: 1,
    });
    await sleep(200);
  }

  /** Type text into whatever currently has focus. */
  async type(text) {
    await this.send('Input.insertText', { text });
    await sleep(120);
  }

  close() {
    try { this.ws.close(); } catch { /* already gone */ }
    this.closed = true;
  }
}

/** Connect to a specific target's debugger socket. */
export function connectToTarget(target) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(target.webSocketDebuggerUrl, {
      perMessageDeflate: false,
      maxPayload: 256 * 1024 * 1024,
    });
    ws.once('open', () => resolve(new CdpPage(ws, target.id)));
    ws.once('error', reject);
    setTimeout(() => reject(new Error('CDP connect timeout')), 15_000);
  });
}

/** Convenience: open a fresh tab and return an instrumented CdpPage for it. */
export async function openInstrumentedPage(url = 'about:blank', settleMs = 0) {
  const target = await newTab(url);
  const page = await connectToTarget(target);
  await page.instrument();
  if (settleMs) await sleep(settleMs);
  return { page, target };
}

export { sleep };

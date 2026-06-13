/**
 * Real-browser profile of the Feature Vectors page against the mock backend.
 *
 * Measures, per data shape:
 *  - network duration (fetch start → headers) and body-read+JSON.parse duration
 *  - data-ready → table painted (React render + layout + paint)
 *  - main-thread long tasks in that window (= blocking time)
 *  - DOM node counts
 *  - mode-switch (latest → range) click → painted
 *  - per-keystroke blocking while typing in the scenario filter
 *
 * Prereqs:
 *   node scripts/perf/mock-api.mjs                      (port 8099)
 *   VITE_API_BASE_URL=http://localhost:8099 npm run build
 *   npx vite preview --port 4173
 * Run:
 *   node scripts/perf/measure-vectors.mjs [--throttle 4] [--out results.json]
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';

const APP = 'http://localhost:4173';
const MOCK = 'http://localhost:8099';
// Override with CHROME_PATH=/path/to/chrome on non-Windows / non-default installs.
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const argv = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : dflt;
};
const THROTTLE = Number(flag('throttle', '1'));
const OUT = flag('out', '');

const ALL_SCENARIOS = [
  { name: 'latest50-dims64', dims: 64, rangeRows: 1000 },
  { name: 'latest50-dims256', dims: 256, rangeRows: 1000 },
  { name: 'latest50-dims1024', dims: 1024, rangeRows: 1000 },
  // 50-row range shape: measures mode-switch + typing without a 10-minute hang
  { name: 'range50-dims256', dims: 256, rangeRows: 50, useRange: true },
  { name: 'range1000-dims256', dims: 256, rangeRows: 1000, useRange: true },
];
const only = flag('only', '');
const SCENARIOS = only ? ALL_SCENARIOS.filter((s) => s.name === only) : ALL_SCENARIOS;

async function setMock(cfg) {
  await fetch(`${MOCK}/__config`, { method: 'POST', body: JSON.stringify(cfg) });
}

/** Injected before any app code: fetch timing, long tasks, table-paint marks. */
const instrument = () => {
  window.__m = {
    fetches: [],
    longtasks: [],
    events: [],
    paintMarks: [], // one entry per no-rows → rows transition (frame after rows appear)
    tablePaintedAt: 0,
    rowsSeen: 0,
  };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries())
      window.__m.longtasks.push({ start: e.startTime, dur: e.duration });
  }).observe({ type: 'longtask', buffered: true });
  // INP-style per-interaction latency (input delay + handlers + next paint)
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        window.__m.events.push({ name: e.name, start: e.startTime, dur: e.duration });
    }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  } catch {
    /* event timing unsupported */
  }

  const origFetch = window.fetch;
  window.fetch = async (...args) => {
    const url = String(args[0] instanceof Request ? args[0].url : args[0]);
    const rec = { url, start: performance.now(), headersAt: 0, jsonAt: 0 };
    window.__m.fetches.push(rec);
    const res = await origFetch(...args);
    rec.headersAt = performance.now();
    const origJson = res.json.bind(res);
    res.json = async () => {
      const v = await origJson();
      rec.jsonAt = performance.now();
      return v;
    };
    return res;
  };

  // mark the first frame after each empty→populated tbody transition, so
  // skeleton → data swaps (initial load, mode switch) each get their own mark
  let hadRows = false;
  let pending = false;
  const mo = new MutationObserver(() => {
    const rows = document.querySelectorAll('tbody tr').length;
    if (rows > 0 && !hadRows && !pending) {
      pending = true;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const t = performance.now();
          window.__m.paintMarks.push(t);
          if (!window.__m.tablePaintedAt) {
            window.__m.tablePaintedAt = t;
            window.__m.rowsSeen = document.querySelectorAll('tbody tr').length;
          }
          hadRows = true;
          pending = false;
        }),
      );
    } else if (rows === 0) {
      hadRows = false;
    }
  });
  // runs before <html> exists — observe the document node itself
  mo.observe(document, { childList: true, subtree: true });
};

const seedSession = (expiresAt) => {
  localStorage.setItem(
    'windguard-session',
    JSON.stringify({
      state: {
        session: {
          token: 'mock.' + 'x'.repeat(280),
          username: 'perf_operator',
          email: 'perf@example.com',
          role: 'admin',
          expiresAt,
        },
      },
      version: 0,
    }),
  );
};

async function measureScenario(browser, sc) {
  await setMock({ dims: sc.dims, rangeRows: sc.rangeRows });
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  await page.evaluateOnNewDocument(instrument);

  // seed auth before the app boots (login UX is measured separately)
  await page.goto(`${APP}/login`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(seedSession, new Date(Date.now() + 3_600_000).toISOString());

  const navStart = Date.now();
  await page.goto(`${APP}/vectors`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__m && window.__m.tablePaintedAt > 0, {
    timeout: 120_000,
  });
  const wallToPainted = Date.now() - navStart;

  const base = await page.evaluate(() => {
    const m = window.__m;
    const f = m.fetches.find((x) => x.url.includes('/api/features'));
    const block = m.longtasks.filter((t) => t.start >= (f ? f.jsonAt : 0));
    return {
      fetch: f ? { net: f.headersAt - f.start, body: f.jsonAt - f.headersAt } : null,
      dataToPainted: f ? m.tablePaintedAt - f.jsonAt : null,
      longtaskTotal: block.reduce((a, t) => a + t.dur, 0),
      longtaskMax: block.reduce((a, t) => Math.max(a, t.dur), 0),
      rows: document.querySelectorAll('tbody tr').length,
      domNodes: document.querySelectorAll('*').length,
      tableNodes: document.querySelectorAll('table *').length,
    };
  });

  let rangeSwitch = null;
  let typing = null;
  if (sc.useRange) {
    // click "Time range"; the skeleton (rows→0) then data (rows→N) yields a
    // second paint mark — measure click → that mark
    const marksBefore = await page.evaluate(() => window.__m.paintMarks.length);
    await page.evaluate(() => {
      window.__m.clickAt = performance.now();
      const btn = [...document.querySelectorAll('.segmented__option')].find(
        (b) => b.textContent.trim() === 'Time range',
      );
      btn.click();
    });
    await page.waitForFunction(
      (n) => window.__m.paintMarks.length > n,
      { timeout: 300_000 },
      marksBefore,
    );
    rangeSwitch = await page.evaluate(() => {
      const m = window.__m;
      const f = m.fetches.filter((x) => x.url.includes('/api/features?')).at(-1);
      return {
        clickToPainted: m.paintMarks.at(-1) - m.clickAt,
        fetch: f ? { net: f.headersAt - f.start, body: f.jsonAt - f.headersAt } : null,
        dataToPainted: f && f.jsonAt ? m.paintMarks.at(-1) - f.jsonAt : null,
        rows: document.querySelectorAll('tbody tr').length,
        domNodes: document.querySelectorAll('*').length,
      };
    });

    // typing latency in the scenario filter (keystrokes re-render the page tree)
    await page.evaluate(() => {
      window.__m.longtasks.length = 0;
      window.__m.events.length = 0;
      window.__m.typeStart = performance.now();
    });
    await page.click('#scenario-filter');
    await page.keyboard.type('normal', { delay: 60 });
    await new Promise((r) => setTimeout(r, 600));
    typing = await page.evaluate(() => {
      const m = window.__m;
      const tasks = m.longtasks.filter((t) => t.start >= m.typeStart);
      const inputs = m.events.filter((e) => e.start >= m.typeStart);
      return {
        keystrokes: 6,
        blockTotal: tasks.reduce((a, t) => a + t.dur, 0),
        blockMax: tasks.reduce((a, t) => Math.max(a, t.dur), 0),
        taskCount: tasks.length,
        slowInteractions: inputs.length,
        worstInteraction: inputs.reduce((a, e) => Math.max(a, e.dur), 0),
      };
    });
  }

  await page.close();
  return { scenario: sc.name, throttle: THROTTLE, wallToPainted, ...base, rangeSwitch, typing };
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  protocolTimeout: 600_000,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--window-size=1600,1000'],
});

const results = [];
for (const sc of SCENARIOS) {
  const r = await measureScenario(browser, sc);
  results.push(r);
  console.log(JSON.stringify(r));
}
await browser.close();
if (OUT) fs.writeFileSync(OUT, JSON.stringify(results, null, 2));

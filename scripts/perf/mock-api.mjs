/**
 * Stand-in for the Spring backend so frontend rendering cost can be profiled
 * with controlled, realistic data shapes (the live DB's vector dimension and
 * row volume aren't reproducible on demand). Implements the same contract as
 * docs/backend-analysis.md for every endpoint the UI calls.
 *
 * Dataset shape is adjustable at runtime:
 *   POST /__config {"dims": 256, "rangeRows": 1000, "results": 500, "logs": 40}
 *
 * Run:  node scripts/perf/mock-api.mjs   (port 8099)
 * Then build/serve the app with VITE_API_BASE_URL=http://localhost:8099
 */
import http from 'node:http';

const PORT = 8099;

const cfg = {
  dims: 256, // features per vector (FFT window width)
  rangeRows: 1000, // rows for GET /api/features?start&end
  results: 500, // rows for anomaly results range
  logs: 40, // anomaly log rows
};

/** Deterministic PRNG so before/after runs see identical payload bytes. */
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeVectors(rows, dims) {
  const rnd = mulberry32(42);
  const t0 = Date.UTC(2026, 5, 1);
  const out = new Array(rows);
  for (let r = 0; r < rows; r++) {
    const features = new Array(dims);
    for (let i = 0; i < dims; i++) {
      features[i] = rnd() < 0.05 ? rnd() * 80 : rnd() * 0.6;
    }
    out[r] = {
      time: new Date(t0 + r * 600_000).toISOString(),
      scenarioLabel: r % 3 === 0 ? 'normal' : 'idle',
      features,
    };
  }
  return out;
}

function makeResults(rows) {
  const rnd = mulberry32(7);
  const t0 = Date.UTC(2026, 5, 1);
  return Array.from({ length: rows }, (_, r) => {
    const threshold = 3;
    const err = rnd() < 0.08 ? threshold * (1 + rnd() * 2.5) : rnd() * threshold * 0.8;
    return {
      time: new Date(t0 + r * 600_000).toISOString(),
      reconstructionError: err,
      threshold,
      anomaly: err > threshold,
      modelVersion: 'lstm-ae-1.4.0',
    };
  });
}

function makeLogs(rows) {
  const rnd = mulberry32(11);
  const t0 = Date.UTC(2026, 5, 1);
  return Array.from({ length: rows }, (_, r) => {
    const threshold = 3;
    const ratio = 1 + rnd() * 2.2;
    return {
      logId: r + 1,
      time: new Date(t0 + r * 3_600_000).toISOString(),
      reconstructionError: threshold * ratio,
      threshold,
      severity: ratio >= 2 ? 'HIGH' : ratio >= 1.5 ? 'MEDIUM' : 'LOW',
      createdAt: new Date(t0 + r * 3_600_000 + 1000).toISOString(),
    };
  });
}

const SENSORS = [
  ['ACCELEROMETER', 'bearing_acc_x', 'main bearing', 'x', 25600, 'BEARING', 10, 64],
  ['ACCELEROMETER', 'bearing_acc_y', 'main bearing', 'y', 25600, 'BEARING', 10, 64],
  ['ACCELEROMETER', 'nacelle_acc_x', 'nacelle', 'x', 12800, 'NACELLE', 10, 32],
  ['ACCELEROMETER', 'tower_acc_x', 'tower top', 'x', 6400, 'TOWER', 10, 32],
  ['TEMPERATURE', 'gearbox_temp', 'gearbox', null, 1, 'SLOW', 600, 4],
  ['ANEMOMETER', 'wind_speed', 'met mast', null, 1, 'SLOW', 600, 4],
].map(
  (
    [
      sensorType,
      channelName,
      location,
      axis,
      samplingFreqHz,
      windowGroup,
      windowSeconds,
      featureCount,
    ],
    i,
  ) => ({
    sensorId: i + 1,
    sensorType,
    channelName,
    location,
    axis,
    samplingFreqHz,
    windowGroup,
    windowSeconds,
    featureCount,
  }),
);

function dashboardSummary() {
  return {
    anomalySummaries: [
      { severity: 'LOW', totalCount: 18, avgScore: 3.9, maxScore: 4.4 },
      { severity: 'MEDIUM', totalCount: 9, avgScore: 5.1, maxScore: 5.9 },
      { severity: 'HIGH', totalCount: 3, avgScore: 7.2, maxScore: 9.8 },
    ],
    modelStats: {
      totalInferences: cfg.results,
      anomalyCount: 30,
      normalCount: cfg.results - 30,
      avgError: 1.8,
      maxError: 9.8,
      anomalyRate: 30 / cfg.results,
    },
  };
}

const json = (res, code, body) => {
  const buf = JSON.stringify(body);
  res.writeHead(code, {
    'Content-Type': code >= 400 ? 'application/problem+json' : 'application/json',
    'Content-Length': Buffer.byteLength(buf),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  });
  res.end(buf);
};

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const path = url.pathname;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
      });
      return res.end();
    }

    if (path === '/__config' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        Object.assign(cfg, JSON.parse(body));
        json(res, 200, cfg);
      });
      return;
    }

    if (path === '/api/auth/login' || path === '/api/auth/register') {
      return json(res, 200, {
        token: 'mock.' + 'x'.repeat(280),
        username: 'perf_operator',
        email: 'perf@example.com',
        role: 'admin',
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
    }
    if (path === '/api/features/latest') {
      const limit = Number(url.searchParams.get('limit') ?? 20);
      return json(res, 200, makeVectors(Math.min(limit, 1000), cfg.dims));
    }
    if (path === '/api/features') return json(res, 200, makeVectors(cfg.rangeRows, cfg.dims));
    if (path === '/api/dashboard/summary') return json(res, 200, dashboardSummary());
    if (path === '/api/anomalies/results/latest' || path === '/api/anomalies/results')
      return json(res, 200, makeResults(cfg.results));
    if (/^\/api\/anomalies\/logs\/\d+$/.test(path)) return json(res, 200, makeLogs(1)[0]);
    if (path === '/api/anomalies/logs') return json(res, 200, makeLogs(cfg.logs));
    if (path === '/api/sensors') return json(res, 200, SENSORS);
    if (path === '/api/users') return json(res, 200, []);
    if (path === '/actuator/health') return json(res, 200, { status: 'UP' });

    return json(res, 404, { status: 404, title: 'Not Found', detail: `No mock for ${path}` });
  })
  .listen(PORT, () => console.log(`mock api on http://localhost:${PORT}`));

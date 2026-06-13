/**
 * Micro-benchmark for the Feature Vectors data path *before* React:
 *   raw JSON.parse → zod boundary validation → formatMeasure per cell.
 *
 * The backend contract bounds nothing but `latest` (max 1000 rows); the
 * `features` array is an unbounded double[] (FFT windows), so we measure a
 * grid of realistic shapes instead of guessing one.
 *
 * Run: node scripts/perf/parse-bench.mjs
 */
import { z } from 'zod';

const featureVectorSchema = z.object({
  time: z.string(),
  scenarioLabel: z.string().nullish(),
  features: z.array(z.number()).nullish(),
});
const listSchema = z.array(featureVectorSchema);

// same logic as src/shared/lib/format.ts
function formatMeasure(value) {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 100_000) return value.toExponential(2);
  if (abs >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (abs >= 10) return value.toFixed(2);
  if (abs === 0) return '0';
  if (abs < 0.01) return value.toExponential(2);
  return value.toFixed(3);
}

function makePayload(rows, dims) {
  const out = [];
  const t0 = Date.UTC(2026, 5, 1);
  for (let r = 0; r < rows; r++) {
    const features = new Array(dims);
    for (let i = 0; i < dims; i++) {
      // realistic FFT-magnitude spread: many small values, few spikes
      features[i] = Math.random() < 0.05 ? Math.random() * 80 : Math.random() * 0.6;
    }
    out.push({
      time: new Date(t0 + r * 600_000).toISOString(),
      scenarioLabel: r % 3 === 0 ? 'normal' : 'idle',
      features,
    });
  }
  return JSON.stringify(out);
}

function bench(label, fn, runs = 5) {
  fn(); // warmup
  let best = Infinity;
  for (let i = 0; i < runs; i++) {
    const a = performance.now();
    fn();
    best = Math.min(best, performance.now() - a);
  }
  return best;
}

const SHAPES = [
  [50, 64],
  [50, 256],
  [50, 1024],
  [50, 2048],
  [1000, 256],
  [1000, 1024],
  [5000, 256],
];

console.log('rows ; dims ; payloadMB ; JSON.parse ms ; zod.parse ms ; formatMeasure×cells ms');
for (const [rows, dims] of SHAPES) {
  const raw = makePayload(rows, dims);
  const mb = (raw.length / 1024 / 1024).toFixed(1);
  const parsed = JSON.parse(raw);
  const tJson = bench('json', () => JSON.parse(raw));
  const tZod = bench('zod', () => listSchema.parse(parsed));
  const tFmt = bench('fmt', () => {
    let acc = 0;
    for (const v of parsed) for (const f of v.features) acc += formatMeasure(f).length;
    return acc;
  });
  console.log(
    `${rows} ; ${dims} ; ${mb} ; ${tJson.toFixed(1)} ; ${tZod.toFixed(1)} ; ${tFmt.toFixed(1)}`,
  );
}

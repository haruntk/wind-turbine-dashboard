/**
 * Reconstruction errors span from ~1e-2 to ~1e5 in real data, so numeric
 * formatting adapts to magnitude instead of using a fixed precision.
 */
export function formatMeasure(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 100_000) return value.toExponential(2);
  if (abs >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (abs >= 10) return value.toFixed(2);
  if (abs === 0) return '0';
  if (abs < 0.01) return value.toExponential(2);
  return value.toFixed(3);
}

export function formatPercent(rate: number): string {
  if (!Number.isFinite(rate)) return '—';
  return `${(rate * 100).toFixed(rate > 0 && rate < 0.001 ? 2 : 1)}%`;
}

/** error / threshold — "how far past the line", the headline anomaly number. */
export function ratioOf(error: number, threshold: number): number | null {
  if (threshold <= 0 || !Number.isFinite(error / threshold)) return null;
  return error / threshold;
}

export function formatRatio(error: number, threshold: number): string {
  const ratio = ratioOf(error, threshold);
  if (ratio === null) return '—';
  if (ratio >= 1000) return `${ratio.toExponential(1)}×`;
  return `${ratio.toFixed(2)}×`;
}

export function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

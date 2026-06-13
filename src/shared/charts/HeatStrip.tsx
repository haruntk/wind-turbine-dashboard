import { useEffect, useRef, useState } from 'react';
import { formatMeasure } from '@/shared/lib/format';

interface HeatStripProps {
  values: number[];
  height?: number;
  ariaLabel: string;
}

const DPR_CAP = 2;

/**
 * A feature vector rendered as one row of value-mapped cells — the model's
 * "retina" for a single window. Values are min–max normalized per strip.
 *
 * Drawn on a canvas: a vector is one image, not `dims` DOM elements. The SVG
 * predecessor emitted rect+title+text per dimension, which profiling showed
 * costs 6–98 s of main-thread time at realistic FFT widths
 * (docs/performance-audit.md F1). Cell values surface on demand via a
 * pointer-tracked readout instead of eager per-cell <title> nodes.
 */
export function HeatStrip({ values, height = 22, ariaLabel }: HeatStripProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tip, setTip] = useState<{ x: number; text: string } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (!canvas || !ctx || values.length === 0) return;
    return runHeatStrip(canvas, ctx, values);
  }, [values]);

  if (values.length === 0) return <span className="microlabel">empty vector</span>;

  return (
    <span className="heatstrip" style={{ height }}>
      <canvas
        ref={canvasRef}
        className="heatstrip__canvas"
        role="img"
        aria-label={ariaLabel}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width === 0) return;
          const ratio = (e.clientX - rect.left) / rect.width;
          const i = Math.min(values.length - 1, Math.max(0, Math.floor(ratio * values.length)));
          const x = Math.min(rect.width - 36, Math.max(36, e.clientX - rect.left));
          setTip({ x, text: `f[${i}] = ${formatMeasure(values[i] ?? 0)}` });
        }}
        onPointerLeave={() => setTip(null)}
      />
      {tip && (
        <span className="heatstrip__tip" style={{ left: tip.x }} aria-hidden="true">
          {tip.text}
        </span>
      )}
    </span>
  );
}

function runHeatStrip(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  values: number[],
): () => void {
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const n = values.length;

  function draw() {
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const accent = getComputedStyle(canvas).getPropertyValue('--accent').trim() || '#4fd1e0';
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = accent;

    if (n <= w) {
      for (let i = 0; i < n; i++) {
        const t = ((values[i] ?? 0) - min) / span;
        const x0 = Math.round((i * w) / n);
        const x1 = Math.round(((i + 1) * w) / n);
        ctx.globalAlpha = 0.08 + t * 0.92;
        ctx.fillRect(x0, 0, Math.max(1, x1 - x0), h);
      }
    } else {
      // more cells than pixels: keep the per-pixel max so FFT spikes stay visible
      for (let x = 0; x < w; x++) {
        const from = Math.floor((x * n) / w);
        const to = Math.max(from + 1, Math.floor(((x + 1) * n) / w));
        let peak = -Infinity;
        for (let i = from; i < to; i++) if ((values[i] ?? 0) > peak) peak = values[i] ?? 0;
        ctx.globalAlpha = 0.08 + ((peak - min) / span) * 0.92;
        ctx.fillRect(x, 0, 1, h);
      }
    }
    ctx.globalAlpha = 1;
  }

  draw();
  const resizeObserver = new ResizeObserver(draw);
  resizeObserver.observe(canvas);
  const themeObserver = new MutationObserver(draw);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => {
    resizeObserver.disconnect();
    themeObserver.disconnect();
  };
}

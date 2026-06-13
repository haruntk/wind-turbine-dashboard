import { useEffect, useRef, type RefObject } from 'react';

interface WindFieldProps {
  /** 0..1 — drives stream speed and presence. Derived from real window stats. */
  agitation?: number;
  /** Lower particle density for small surfaces. */
  density?: 'low' | 'normal';
}

interface Particle {
  x: number;
  y: number;
  age: number;
  ttl: number;
}

const DPR_CAP = 2;
const MAX_DT = 0.05; // clamp tab-switch jumps

/**
 * Wind streams — a canvas flow field of faint particle trails drifting through
 * the surface. The atmosphere layer of the WindGuard design language: meant to
 * be noticed subconsciously, never read.
 *
 * Performance contract: pauses when off-screen or the tab is hidden, caps
 * devicePixelRatio at 2, renders a single static frame under
 * prefers-reduced-motion, and tears everything down on unmount.
 */
export function WindField({ agitation = 0, density = 'normal' }: WindFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const agitationRef = useRef(agitation);
  agitationRef.current = Math.min(1, Math.max(0, agitation));

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (!canvas || !ctx) return;
    return runWindField(canvas, ctx, agitationRef, density);
  }, [density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
    />
  );
}

function flowAngle(x: number, y: number, t: number): number {
  // Mostly-horizontal flow with layered sinusoidal wobble — reads as air,
  // costs almost nothing, and never visibly repeats.
  return (
    Math.sin(y * 0.008 + t * 0.28 + Math.sin(x * 0.004)) * 0.4 +
    Math.sin((x + y) * 0.0028 - t * 0.16) * 0.22
  );
}

function runWindField(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  agitationRef: RefObject<number>,
  density: 'low' | 'normal',
): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let particles: Particle[] = [];
  let width = 0;
  let height = 0;
  let raf = 0;
  let last = 0;
  let visible = true;
  let stroke = 'rgba(79, 209, 224, 0.22)';

  function readThemeColor() {
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    // --accent is a hex token in both themes; fall back to the dark accent.
    stroke = /^#[0-9a-f]{6}$/i.test(accent) ? `${accent}38` : 'rgba(79, 209, 224, 0.22)';
  }

  function targetCount(): number {
    const per = density === 'low' ? 16_000 : 9_000;
    return Math.max(14, Math.min(110, Math.round((width * height) / per)));
  }

  function spawn(randomAge: boolean): Particle {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      age: randomAge ? Math.random() * 4 : 0,
      ttl: 4 + Math.random() * 6,
    };
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    particles = Array.from({ length: targetCount() }, () => spawn(true));
  }

  function step(now: number) {
    raf = requestAnimationFrame(step);
    const t = now / 1000;
    const dt = Math.min(MAX_DT, last ? t - last : 0.016);
    last = t;

    // fade previous trails
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';

    const speed = 16 + (agitationRef.current ?? 0) * 52;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of particles) {
      const angle = flowAngle(p.x, p.y, t);
      const nx = p.x + Math.cos(angle) * speed * dt;
      const ny = p.y + Math.sin(angle) * speed * dt;
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(nx, ny);
      p.x = nx;
      p.y = ny;
      p.age += dt;
      if (p.x > width + 4 || p.y < -4 || p.y > height + 4 || p.age > p.ttl) {
        Object.assign(p, spawn(false), { x: -2, y: Math.random() * height });
      }
    }
    ctx.stroke();
  }

  function renderStaticFrame() {
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const p of particles) {
      // short pre-traced streaks so the surface still reads as "air"
      let x = p.x;
      let y = p.y;
      ctx.moveTo(x, y);
      for (let i = 0; i < 14; i++) {
        const angle = flowAngle(x, y, 0);
        x += Math.cos(angle) * 2.2;
        y += Math.sin(angle) * 2.2;
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  function start() {
    if (reducedMotion.matches) {
      renderStaticFrame();
      return;
    }
    if (!raf && visible && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(step);
    }
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  readThemeColor();
  resize();
  start();

  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (reducedMotion.matches) renderStaticFrame();
  });
  resizeObserver.observe(canvas);

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) start();
    else stop();
  });
  intersection.observe(canvas);

  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVisibility);

  const onMotionPref = () => {
    stop();
    start();
  };
  reducedMotion.addEventListener('change', onMotionPref);

  const themeObserver = new MutationObserver(() => {
    readThemeColor();
    if (reducedMotion.matches) renderStaticFrame();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  return () => {
    stop();
    resizeObserver.disconnect();
    intersection.disconnect();
    themeObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    reducedMotion.removeEventListener('change', onMotionPref);
  };
}

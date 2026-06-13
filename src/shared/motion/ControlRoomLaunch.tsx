import { useEffect, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { WindField } from '@/shared/charts/WindField';
import { prefersReducedMotion, useLaunch } from '@/shared/ui/launch';
import './launch.css';

/** How long the activation holds before the overlay dissolves forward. */
const HOLD_MS = 1050;

/**
 * "Entering the control center" — the post-authentication transition.
 *
 * Rendered at the app root, above the router, so it spans the navigation from
 * /login to the dashboard: the destination mounts and fetches *underneath* this
 * opaque overlay, which then dissolves forward to reveal an already-warm
 * control center. That is the point — the sequence masks route-chunk and
 * first-query latency instead of adding a loading screen on top of it.
 *
 * Deliberately not the 3D turbine: that scene is a 137 kB lazy chunk scoped to
 * the data screens. Pulling it onto the auth path would worsen the very latency
 * this is meant to hide. The rotor here is light inline SVG, spun by Framer
 * Motion; the wind streams are the same canvas field used on the login page.
 */
export function ControlRoomLaunch() {
  const launching = useLaunch((s) => s.launching);
  const end = useLaunch((s) => s.end);

  return <AnimatePresence>{launching && <LaunchOverlay onDone={end} />}</AnimatePresence>;
}

function LaunchOverlay({ onDone }: { onDone: () => void }) {
  // wind builds as the system comes online (0.3 → ~0.95 over ~0.7 s)
  const [agitation, setAgitation] = useState(0.3);

  useEffect(() => {
    if (prefersReducedMotion()) {
      onDone();
      return;
    }
    const hold = window.setTimeout(onDone, HOLD_MS);

    let raf = 0;
    const t0 = performance.now();
    const ramp = (now: number) => {
      const k = Math.min(1, (now - t0) / 700);
      setAgitation(0.3 + k * 0.65);
      if (k < 1) raf = requestAnimationFrame(ramp);
    };
    raf = requestAnimationFrame(ramp);

    return () => {
      window.clearTimeout(hold);
      cancelAnimationFrame(raf);
    };
  }, [onDone]);

  return (
    <m.div
      className="launch"
      role="status"
      aria-label="Entering the control center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.42, ease: [0.4, 0, 0.2, 1] }}
    >
      <div className="launch__wind" aria-hidden="true">
        <WindField agitation={agitation} />
      </div>

      <m.div
        className="launch__stage"
        initial={{ scale: 0.94, opacity: 0, y: 10 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 1.16, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 240, damping: 30, mass: 0.7 }}
      >
        <LaunchTurbine />
        <div className="launch__label">
          <span className="launch__wordmark">WINDGUARD</span>
          <span className="launch__status">Bringing the control center online</span>
        </div>
        <div className="launch__bar" aria-hidden="true">
          <m.div
            className="launch__bar-fill"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: HOLD_MS / 1000, ease: [0.3, 0, 0.3, 1] }}
          />
        </div>
      </m.div>
    </m.div>
  );
}

/**
 * Tower + nacelle (static) with a separately-spun rotor. The rotor lives in its
 * own square layer so rotation pivots cleanly on its center — robust across
 * browsers, unlike animating an SVG group's transform-origin.
 */
function LaunchTurbine() {
  return (
    <div className="launch__turbine">
      <svg className="launch__tower" viewBox="0 0 200 220" aria-hidden="true">
        <path className="launch__tower-body" d="M96 84 L92 196 L108 196 L104 84 Z" />
        <line className="launch__ground" x1="78" y1="196" x2="122" y2="196" />
        <rect className="launch__nacelle" x="87" y="71" width="26" height="13" rx="4" />
      </svg>

      <m.div
        className="launch__rotor"
        initial={{ rotate: 0 }}
        animate={{ rotate: 900 }}
        transition={{ duration: (HOLD_MS + 420) / 1000, ease: [0.42, 0, 1, 1] }}
      >
        <svg viewBox="0 0 150 150" aria-hidden="true">
          <g className="launch__blades">
            <g transform="translate(75 75)">
              <path d="M-2 0 Q-3.2 -34 -1 -56 Q0 -60 1 -56 Q3.2 -34 2 0 Z" />
              <path
                d="M-2 0 Q-3.2 -34 -1 -56 Q0 -60 1 -56 Q3.2 -34 2 0 Z"
                transform="rotate(120)"
              />
              <path
                d="M-2 0 Q-3.2 -34 -1 -56 Q0 -60 1 -56 Q3.2 -34 2 0 Z"
                transform="rotate(240)"
              />
            </g>
          </g>
          <circle className="launch__hub" cx="75" cy="75" r="6" />
          <circle className="launch__hub-core" cx="75" cy="75" r="2.4" />
        </svg>
      </m.div>
    </div>
  );
}

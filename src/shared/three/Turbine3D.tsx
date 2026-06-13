import { useEffect, useRef, useState } from 'react';
import { TurbineMark } from '@/shared/ui/TurbineMark';
import type { ProjectedZone, TurbineHealth, TurbineScene, ZoneAnchor } from './turbineScene';
import './turbine3d.css';

export type { TurbineHealth } from './turbineScene';

export interface ZoneMarker extends ZoneAnchor {
  count: number;
}

interface Turbine3DProps {
  health: TurbineHealth;
  /** Sensor window-group markers (Digital Twin only). */
  zones?: ZoneMarker[];
  selectedZone?: string | null;
  onZoneClick?: (id: string) => void;
  interactive?: boolean;
  caption?: string;
}

const HEALTH_DESCRIPTION: Record<TurbineHealth, string> = {
  nominal: 'machine state nominal, rotor turning steadily',
  elevated: 'elevated severity, rotor derated',
  critical: 'critical severity, rotor near standstill',
  idle: 'no inferences in window, machine idle',
  unknown: 'machine state unknown',
};

/**
 * Lazy mount for the Three.js turbine. The `three` chunk (~170 kB gzip) is
 * imported only once the container scrolls within 200px of the viewport; the
 * loop pauses off-screen and when the tab is hidden.
 */
export function Turbine3D({
  health,
  zones,
  selectedZone,
  onZoneClick,
  interactive = true,
  caption,
}: Turbine3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<TurbineScene | null>(null);
  const markerRefs = useRef(new Map<string, HTMLButtonElement>());
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let cancelled = false;
    let started = false;

    const onProject = (projected: ProjectedZone[]) => {
      for (const zone of projected) {
        const el = markerRefs.current.get(zone.id);
        if (!el) continue;
        el.style.left = `${zone.x}px`;
        el.style.top = `${zone.y}px`;
        el.classList.toggle('zone-marker--hidden', !zone.visible);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        const visible = entry?.isIntersecting ?? false;
        if (visible && !started) {
          started = true;
          void import('./turbineScene')
            .then(({ TurbineScene }) => {
              if (cancelled) return;
              sceneRef.current = new TurbineScene({
                canvas,
                container,
                interactive,
                zones,
                onZoneProject: zones?.length ? onProject : undefined,
              });
              setReady(true);
              sceneRef.current.start();
            })
            .catch(() => setFailed(true));
        } else if (sceneRef.current) {
          if (visible) sceneRef.current.start();
          else sceneRef.current.stop();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(container);

    const onVisibility = () => {
      if (!sceneRef.current) return;
      if (document.hidden) sceneRef.current.stop();
      else sceneRef.current.start();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
    // zones identity is stable per page; scene rebuild on zone change is not needed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  useEffect(() => {
    sceneRef.current?.setHealth(health);
  }, [health, ready]);

  return (
    <div ref={containerRef} className="turbine3d">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Digital twin: ${HEALTH_DESCRIPTION[health]}`}
      />
      {!ready && (
        <div className="turbine3d__placeholder" aria-hidden="true">
          {failed ? (
            <span className="microlabel">3D model unavailable</span>
          ) : (
            <>
              <TurbineMark size={36} />
              <span className="microlabel">loading model</span>
            </>
          )}
        </div>
      )}
      {ready &&
        zones?.map((zone) => (
          <button
            key={zone.id}
            type="button"
            ref={(el) => {
              if (el) markerRefs.current.set(zone.id, el);
              else markerRefs.current.delete(zone.id);
            }}
            className="zone-marker"
            aria-pressed={selectedZone === zone.id}
            onClick={() => onZoneClick?.(zone.id)}
            aria-label={`${zone.label}: ${zone.count} channel${zone.count === 1 ? '' : 's'}`}
          >
            {zone.label} · {zone.count}
          </button>
        ))}
      {caption && <span className="turbine3d__caption">{caption}</span>}
    </div>
  );
}

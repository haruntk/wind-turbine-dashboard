import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useIsFetching } from '@tanstack/react-query';
import {
  Activity,
  Gauge,
  Grid3X3,
  LogOut,
  Moon,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Sun,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { hasRole, isExpired, useSession } from '@/shared/auth/session';
import { API_BASE_URL, ENV_LABEL, IS_PRODUCTION_PROFILE } from '@/shared/config';
import { formatCountdown } from '@/shared/lib/time';
import { PageEnter } from '@/shared/motion/Motion';
import { Button } from '@/shared/ui/Button';
import { TurbineMark } from '@/shared/ui/TurbineMark';
import { useUiPrefs } from '@/shared/ui/prefs';
import { RangeControl } from './RangeControl';
import './shell.css';

export function AppShell() {
  const session = useSession((s) => s.session);
  const collapsed = useUiPrefs((s) => s.railCollapsed);
  const toggleRail = useUiPrefs((s) => s.toggleRail);
  const isFetching = useIsFetching() > 0;
  const location = useLocation();

  return (
    <div className="shell">
      <aside className={`rail ${collapsed ? 'rail--collapsed' : ''}`}>
        <div className="rail__brand">
          <TurbineMark />
          {!collapsed && <span className="rail__brand-name">WINDGUARD</span>}
        </div>
        <nav className="rail__nav" aria-label="Primary">
          <NavLink className="rail__link" to="/" end>
            <Gauge size={17} aria-hidden="true" />
            <span>Overview</span>
          </NavLink>
          <NavLink className="rail__link" to="/anomalies">
            <TriangleAlert size={17} aria-hidden="true" />
            <span>Anomalies</span>
          </NavLink>
          {hasRole(session, 'operator') && (
            <>
              {!collapsed && <div className="rail__section microlabel">Model</div>}
              <NavLink className="rail__link" to="/inferences">
                <Activity size={17} aria-hidden="true" />
                <span>Inferences</span>
              </NavLink>
              <NavLink className="rail__link" to="/vectors">
                <Grid3X3 size={17} aria-hidden="true" />
                <span>Feature vectors</span>
              </NavLink>
            </>
          )}
          {!collapsed && <div className="rail__section microlabel">Asset</div>}
          <NavLink className="rail__link" to="/twin">
            <Orbit size={17} aria-hidden="true" />
            <span>Digital Twin</span>
          </NavLink>
          <NavLink className="rail__link" to="/sensors">
            <Radar size={17} aria-hidden="true" />
            <span>Sensors</span>
          </NavLink>
          {hasRole(session, 'admin') && (
            <NavLink className="rail__link" to="/admin/users">
              <Users size={17} aria-hidden="true" />
              <span>Access</span>
            </NavLink>
          )}
        </nav>
        <div className="rail__footer">
          {!collapsed && (
            <span className="microlabel" style={{ padding: '0 4px' }}>
              WindGuard · wind asset intelligence
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleRail}
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          >
            {collapsed ? (
              <PanelLeftOpen size={15} aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose size={15} aria-hidden="true" /> Collapse
              </>
            )}
          </Button>
        </div>
      </aside>

      <header className="topbar">
        <div className="topbar__group">
          <RangeControl />
        </div>
        <div className="topbar__group">
          {!IS_PRODUCTION_PROFILE && (
            <span
              className="sev sev--MEDIUM"
              title={`Non-production profile — API: ${API_BASE_URL}`}
            >
              {ENV_LABEL.toUpperCase()}
            </span>
          )}
          <span
            className={`refetch-dot ${isFetching ? 'refetch-dot--active' : ''}`}
            title={isFetching ? 'Refreshing data…' : 'Data idle'}
            role="status"
            aria-label={isFetching ? 'Refreshing data' : 'Data up to date'}
          />
          <SessionChip />
          <ThemeToggle />
        </div>
      </header>

      {/* data-scroll-root: the app's scroll region — virtualized tables anchor to it */}
      <main className="main" data-scroll-root>
        <PageEnter id={location.pathname}>
          <Outlet />
        </PageEnter>
      </main>
    </div>
  );
}

const WARN_BEFORE_MS = 5 * 60_000;

/**
 * The JWT lives 60 minutes and the API offers no refresh endpoint, so the
 * console counts the session down honestly and routes to re-login on expiry.
 */
function SessionChip() {
  const session = useSession((s) => s.session);
  const signOut = useSession((s) => s.signOut);
  const navigate = useNavigate();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (session && isExpired(session)) {
      signOut();
      void navigate(`/login?from=${encodeURIComponent(window.location.pathname)}`);
    }
  }, [session, now, signOut, navigate]);

  if (!session) return null;
  const remaining = Date.parse(session.expiresAt) - now;
  const warning = remaining < WARN_BEFORE_MS;

  return (
    <span
      className={`session-chip ${warning ? 'session-chip--warning' : ''}`}
      aria-live={warning ? 'polite' : 'off'}
      title={`Signed in as ${session.username} (${session.role}). Session expires in ${formatCountdown(remaining)}.`}
    >
      {session.username} · {session.role}
      {warning && ` · ${formatCountdown(remaining)}`}
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={() => {
          signOut();
          void navigate('/login');
        }}
        aria-label="Sign out"
        style={{ padding: 2 }}
      >
        <LogOut size={12} aria-hidden="true" />
      </button>
    </span>
  );
}

function ThemeToggle() {
  const theme = useUiPrefs((s) => s.theme);
  const setTheme = useUiPrefs((s) => s.setTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} theme`}
    >
      {theme === 'dark' ? (
        <Sun size={15} aria-hidden="true" />
      ) : (
        <Moon size={15} aria-hidden="true" />
      )}
    </Button>
  );
}

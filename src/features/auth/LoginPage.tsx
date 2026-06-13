import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { WindField } from '@/shared/charts/WindField';
import { API_BASE_URL, ENV_LABEL, IS_PRODUCTION_PROFILE } from '@/shared/config';
import { Rise } from '@/shared/motion/Motion';
import windfarmDusk from '@/assets/windfarm-dusk.webp';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';
import { TurbineMark } from '@/shared/ui/TurbineMark';
import { prefersReducedMotion, useLaunch } from '@/shared/ui/launch';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { login, loginFormSchema } from './api';
import { useAuthForm } from './useAuthForm';
import './auth.css';

export function LoginPage() {
  useDocumentTitle('Sign in');
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { fieldErrors, formError, submitting, submit } = useAuthForm(loginFormSchema, login);
  const startLaunch = useLaunch((s) => s.start);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await submit({ email, password });
    if (ok) {
      const from = new URLSearchParams(location.search).get('from');
      const dest = from && from.startsWith('/') ? from : '/';
      // Trigger the activation overlay, then navigate: the dashboard mounts and
      // fetches under the overlay, which dissolves to reveal a warm control
      // center (skipped entirely when the user asked for reduced motion).
      if (!prefersReducedMotion()) startLaunch();
      navigate(dest, { replace: true });
    }
  }

  return (
    <main className="auth-page">
      {/* Wind farm at dusk — Unsplash (Karsten Würth), Unsplash License */}
      <img className="auth-page__photo" src={windfarmDusk} alt="" decoding="async" />
      <div className="auth-page__veil" aria-hidden="true" />
      <div style={{ position: 'absolute', inset: 0 }} aria-hidden="true">
        <WindField agitation={0.15} />
      </div>
      <Rise className="auth-card">
        <div className="auth-brand">
          <TurbineMark size={34} />
          <div>
            <div className="auth-brand__name">WINDGUARD</div>
            <div className="auth-brand__sub">Turbine condition monitor</div>
          </div>
        </div>

        {!IS_PRODUCTION_PROFILE && (
          <p className="banner" title={API_BASE_URL}>
            Profile: <strong className="mono">{ENV_LABEL}</strong> ·{' '}
            <span className="mono">{new URL(API_BASE_URL).host}</span>
          </p>
        )}

        <form onSubmit={onSubmit} noValidate>
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            required
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
          />
          {formError && (
            <p className="banner banner--danger" role="alert">
              {formError}
            </p>
          )}
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>

        <p className="auth-switch">
          No account? <Link to="/register">Request access</Link>
        </p>
      </Rise>
    </main>
  );
}

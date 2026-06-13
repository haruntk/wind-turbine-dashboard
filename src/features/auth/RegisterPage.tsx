import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { WindField } from '@/shared/charts/WindField';
import { Rise } from '@/shared/motion/Motion';
import windfarmDusk from '@/assets/windfarm-dusk.webp';
import { Button } from '@/shared/ui/Button';
import { TextField } from '@/shared/ui/TextField';
import { TurbineMark } from '@/shared/ui/TurbineMark';
import { prefersReducedMotion, useLaunch } from '@/shared/ui/launch';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { register, registerFormSchema } from './api';
import { useAuthForm } from './useAuthForm';
import './auth.css';

export function RegisterPage() {
  useDocumentTitle('Request access');
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { fieldErrors, formError, submitting, submit } = useAuthForm(registerFormSchema, register);
  const startLaunch = useLaunch((s) => s.start);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const ok = await submit({ username, email, password });
    if (ok) {
      if (!prefersReducedMotion()) startLaunch();
      navigate('/', { replace: true });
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
            <div className="auth-brand__sub">Request access</div>
          </div>
        </div>

        <p style={{ fontSize: '0.8125rem', color: 'var(--text-dim)' }}>
          New accounts start with read-only (viewer) access. An administrator can raise your role
          afterwards.
        </p>

        <form onSubmit={onSubmit} noValidate>
          <TextField
            label="Username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={fieldErrors.username}
            required
            minLength={3}
            maxLength={50}
          />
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
            autoComplete="new-password"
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
            {submitting ? 'Creating account…' : 'Create account'}
          </Button>
        </form>

        <p className="auth-switch">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </Rise>
    </main>
  );
}

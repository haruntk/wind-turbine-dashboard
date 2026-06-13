import { type ReactNode } from 'react';
import { CloudOff, Inbox, ShieldAlert, TriangleAlert } from 'lucide-react';
import { ApiError, NetworkError } from '@/shared/api/problem';
import { Button } from '@/shared/ui/Button';

export function Skeleton({ height, width }: { height: number; width?: string }) {
  return <div className="skeleton" style={{ height, width: width ?? '100%' }} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 4, height = 36 }: { rows?: number; height?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }} aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={height} />
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  hint?: string;
  action?: ReactNode;
}

export function EmptyState({ title, hint, action }: EmptyStateProps) {
  return (
    <div className="state" role="status">
      <Inbox size={28} strokeWidth={1.5} className="state__icon" aria-hidden="true" />
      <p className="state__title">{title}</p>
      {hint && <p className="state__hint">{hint}</p>}
      {action}
    </div>
  );
}

interface ErrorStateProps {
  error: unknown;
  onRetry?: () => void;
}

export function ErrorState({ error, onRetry }: ErrorStateProps) {
  let icon = <TriangleAlert size={28} strokeWidth={1.5} aria-hidden="true" />;
  let title = 'Something went wrong';
  let hint = 'An unexpected error occurred while loading this data.';

  if (error instanceof NetworkError) {
    icon = <CloudOff size={28} strokeWidth={1.5} aria-hidden="true" />;
    title = 'API unreachable';
    hint = error.message;
  } else if (error instanceof ApiError) {
    if (error.maybeForbidden) {
      icon = <ShieldAlert size={28} strokeWidth={1.5} aria-hidden="true" />;
      title = 'Not available for your role';
      hint =
        'The API rejected this request. Your account role may not have access to this data set.';
    } else {
      title = error.title;
      hint = error.detail;
    }
  }

  return (
    <div className="state" role="alert">
      <span className="state__icon">{icon}</span>
      <p className="state__title">{title}</p>
      <p className="state__hint">{hint}</p>
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

import { Link, useParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { RatioGauge } from '@/shared/charts/RatioGauge';
import { ThresholdChart } from '@/shared/charts/ThresholdChart';
import { hasRole, useSession } from '@/shared/auth/session';
import { formatMeasure, formatRatio } from '@/shared/lib/format';
import { formatInstant, formatRelative } from '@/shared/lib/time';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { Panel } from '@/shared/ui/Panel';
import { SeverityBadge } from '@/shared/ui/SeverityBadge';
import { Stat } from '@/shared/ui/Stat';
import { EmptyState, ErrorState, Skeleton } from '@/shared/ui/states';
import { useAnomalyLog, useEventContext } from './queries';

export function AnomalyDetailPage() {
  const { id } = useParams();
  const logId = Number(id);
  useDocumentTitle(`Event #${id ?? ''}`);
  const session = useSession((s) => s.session);
  const operator = hasRole(session, 'operator');

  const log = useAnomalyLog(logId);
  const context = useEventContext(log.data?.time, operator);

  if (!Number.isInteger(logId) || logId < 1) {
    return (
      <div className="page">
        <ErrorState error={new Error('Invalid event id.')} />
      </div>
    );
  }

  return (
    <div className="page">
      <div>
        <Link
          to="/anomalies"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8125rem' }}
        >
          <ArrowLeft size={14} aria-hidden="true" /> Event log
        </Link>
      </div>

      {log.isPending ? (
        <Skeleton height={180} />
      ) : log.isError ? (
        <ErrorState error={log.error} onRetry={() => void log.refetch()} />
      ) : (
        <>
          <div className="page__toolbar">
            <div>
              <h1
                className="page__title"
                style={{ display: 'flex', alignItems: 'center', gap: 12 }}
              >
                Event <span className="mono">#{log.data.logId}</span>
                <SeverityBadge severity={log.data.severity} />
              </h1>
              <p className="page__subtitle">
                {formatInstant(log.data.time)} · {formatRelative(log.data.time)} · logged{' '}
                {formatRelative(log.data.createdAt)}
              </p>
            </div>
          </div>

          <div className="grid grid--split">
            <Panel title="Threshold breach" code="01">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                <RatioGauge error={log.data.reconstructionError} threshold={log.data.threshold} />
                <div className="detail-grid">
                  <Stat
                    label="Reconstruction error"
                    value={formatMeasure(log.data.reconstructionError)}
                  />
                  <Stat label="Model threshold" value={formatMeasure(log.data.threshold)} />
                  <Stat
                    label="Breach ratio"
                    value={formatRatio(log.data.reconstructionError, log.data.threshold)}
                    tone={log.data.severity === 'HIGH' ? 'high' : 'default'}
                  />
                </div>
              </div>
            </Panel>

            <Panel title="Classification" code="02">
              <dl style={{ margin: 0, display: 'grid', gap: 12, fontSize: '0.8125rem' }}>
                <div>
                  <dt className="microlabel">Severity rule</dt>
                  <dd className="mono" style={{ margin: '4px 0 0', color: 'var(--text-dim)' }}>
                    ratio &lt; 1.5× → LOW · 1.5–2.0× → MEDIUM · ≥ 2.0× → HIGH
                  </dd>
                </div>
                <div>
                  <dt className="microlabel">Event time (UTC)</dt>
                  <dd className="mono" style={{ margin: '4px 0 0' }}>
                    {formatInstant(log.data.time)}
                  </dd>
                </div>
                <div>
                  <dt className="microlabel">Recorded at</dt>
                  <dd className="mono" style={{ margin: '4px 0 0' }}>
                    {formatInstant(log.data.createdAt)}
                  </dd>
                </div>
              </dl>
            </Panel>
          </div>

          <Panel title="Inference context · ±6 h around the event" code="03">
            {!operator ? (
              <EmptyState
                title="Operator access required"
                hint="Raw inference traces are available to operator and admin roles."
              />
            ) : context.isPending ? (
              <Skeleton height={240} />
            ) : context.isError ? (
              <ErrorState error={context.error} onRetry={() => void context.refetch()} />
            ) : context.data.length === 0 ? (
              <EmptyState
                title="No surrounding inferences"
                hint="No other model results were stored within six hours of this event."
              />
            ) : (
              <ThresholdChart
                points={context.data.map((r) => ({
                  time: r.time,
                  error: r.reconstructionError,
                  threshold: r.threshold,
                  anomaly: r.anomaly,
                }))}
                height={240}
                ariaLabel="Reconstruction error around the event time"
              />
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

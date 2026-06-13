import { type ReactNode } from 'react';

interface PanelProps {
  title?: string;
  /** Operational module index ("01", "02"…) — instrument labeling, see design doc. */
  code?: string;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}

export function Panel({ title, code, actions, children, flush, className }: PanelProps) {
  return (
    <section className={`panel ${className ?? ''}`}>
      {(title || actions) && (
        <header className="panel__header">
          {title && (
            <h2 className="microlabel">
              {code && (
                <span className="panel__code mono" aria-hidden="true">
                  {code}
                </span>
              )}
              {title}
            </h2>
          )}
          {actions}
        </header>
      )}
      <div className={`panel__body ${flush ? 'panel__body--flush' : ''}`}>{children}</div>
    </section>
  );
}

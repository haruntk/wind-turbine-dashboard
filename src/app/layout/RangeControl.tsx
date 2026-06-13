import { useState } from 'react';
import { CalendarRange } from 'lucide-react';
import { RETENTION_DAYS } from '@/shared/config';
import { RANGE_PRESETS, type RangePresetId } from '@/shared/lib/time';
import { Button } from '@/shared/ui/Button';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { useUiPrefs } from '@/shared/ui/prefs';

/**
 * The global steering wheel: one time window drives every query on screen.
 * Presets are rolling windows; the custom picker is clamped to the backend's
 * 90-day retention.
 */
export function RangeControl() {
  const range = useUiPrefs((s) => s.range);
  const setRange = useUiPrefs((s) => s.setRange);
  const [customOpen, setCustomOpen] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState<string | null>(null);

  function applyCustom(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const startMs = Date.parse(start);
    const endMs = Date.parse(end);
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      setError('Pick both dates.');
      return;
    }
    if (startMs >= endMs) {
      setError('Start must be before end.');
      return;
    }
    if (Date.now() - startMs > RETENTION_DAYS * 86_400_000) {
      setError(`Data older than ${RETENTION_DAYS} days is dropped by retention.`);
      return;
    }
    setRange({
      kind: 'custom',
      startIso: new Date(startMs).toISOString(),
      endIso: new Date(endMs).toISOString(),
    });
    setCustomOpen(false);
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
      <span className="microlabel" style={{ whiteSpace: 'nowrap' }}>
        Window
      </span>
      <SegmentedControl<RangePresetId>
        options={RANGE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
        value={range.kind === 'preset' ? range.preset : null}
        onChange={(preset) => {
          setRange({ kind: 'preset', preset });
          setCustomOpen(false);
        }}
        ariaLabel="Time window"
      />
      <Button
        size="sm"
        variant={range.kind === 'custom' ? 'primary' : 'ghost'}
        onClick={() => setCustomOpen((open) => !open)}
        aria-expanded={customOpen}
        aria-label="Custom time range"
      >
        <CalendarRange size={14} aria-hidden="true" />
      </Button>

      {customOpen && (
        <form
          onSubmit={applyCustom}
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            left: 0,
            zIndex: 20,
            background: 'var(--bg-raised)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-pop)',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            minWidth: 260,
          }}
        >
          <div className="field">
            <label className="field__label" htmlFor="range-start">
              Start (local time)
            </label>
            <input
              id="range-start"
              className="field__input"
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="range-end">
              End (local time)
            </label>
            <input
              id="range-end"
              className="field__input"
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              required
            />
          </div>
          {error && (
            <p className="field__error" role="alert">
              {error}
            </p>
          )}
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <Button size="sm" variant="ghost" onClick={() => setCustomOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit">
              Apply
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

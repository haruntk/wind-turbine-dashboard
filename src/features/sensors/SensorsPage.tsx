import { useMemo, useState } from 'react';
import { type Sensor } from '@/shared/api/schemas';
import { formatMeasure } from '@/shared/lib/format';
import { useDocumentTitle } from '@/shared/lib/useDocumentTitle';
import { Panel } from '@/shared/ui/Panel';
import { EmptyState, ErrorState, Skeleton, SkeletonRows } from '@/shared/ui/states';
import { useSensors } from './queries';
import { TurbineSchematic } from './TurbineSchematic';

export function SensorsPage() {
  useDocumentTitle('Sensor anatomy');
  const sensors = useSensors();
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of sensors.data ?? []) map[s.windowGroup] = (map[s.windowGroup] ?? 0) + 1;
    return map;
  }, [sensors.data]);

  const rows = useMemo(() => {
    const all = sensors.data ?? [];
    return selectedGroup ? all.filter((s) => s.windowGroup === selectedGroup) : all;
  }, [sensors.data, selectedGroup]);

  return (
    <div className="page">
      <div>
        <h1 className="page__title">Sensor anatomy</h1>
        <p className="page__subtitle">
          The instrumented channels feeding the FFT feature pipeline, by turbine location.
        </p>
      </div>

      <div className="grid grid--overview">
        <Panel title="Placement" code="01">
          {sensors.isPending ? (
            <Skeleton height={220} />
          ) : (
            <>
              <TurbineSchematic
                counts={counts}
                selected={selectedGroup}
                onSelect={setSelectedGroup}
              />
              <p
                className="page__subtitle"
                style={{ textAlign: 'center', marginTop: 8 }}
                aria-live="polite"
              >
                {selectedGroup
                  ? `Filtering channels in window group ${selectedGroup}.`
                  : 'Select a zone to filter its channels.'}
              </p>
            </>
          )}
        </Panel>

        <Panel
          title={`Channels${selectedGroup ? ` · ${selectedGroup}` : ''}${rows.length ? ` · ${rows.length}` : ''}`}
          code="02"
          flush
        >
          {sensors.isPending ? (
            <div style={{ padding: 16 }}>
              <SkeletonRows rows={5} />
            </div>
          ) : sensors.isError ? (
            <ErrorState error={sensors.error} onRetry={() => void sensors.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              title={selectedGroup ? `No channels in ${selectedGroup}` : 'No sensors provisioned'}
              hint={
                selectedGroup
                  ? 'This window group has no channels in the catalog.'
                  : 'The sensor catalog is empty — channels appear here once the pipeline provisions them in the backend.'
              }
            />
          ) : (
            <SensorTable rows={rows} />
          )}
        </Panel>
      </div>
    </div>
  );
}

function SensorTable({ rows }: { rows: Sensor[] }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Channel</th>
            <th scope="col">Type</th>
            <th scope="col">Location</th>
            <th scope="col">Axis</th>
            <th scope="col" className="num">
              Sampling
            </th>
            <th scope="col" className="num">
              Window
            </th>
            <th scope="col" className="num">
              Features
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.sensorId}>
              <td className="mono">{s.channelName}</td>
              <td>{s.sensorType}</td>
              <td>{s.location ?? '—'}</td>
              <td className="mono">{s.axis ?? '—'}</td>
              <td className="mono num">{formatMeasure(s.samplingFreqHz)} Hz</td>
              <td className="mono num">{formatMeasure(s.windowSeconds)} s</td>
              <td className="mono num">{s.featureCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

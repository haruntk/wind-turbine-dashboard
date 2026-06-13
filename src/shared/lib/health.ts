import { type ModelStats } from '@/shared/api/schemas';
import { type TurbineHealth } from '@/shared/three/Turbine3D';

/**
 * Single source of truth mapping window statistics to the machine verdict the
 * twin and hero visualize. Mirrors real turbine practice: any HIGH event is
 * critical, any anomaly derates, a silent pipeline is idle — never fabricated.
 */
export function deriveTurbineHealth(
  stats: ModelStats | undefined,
  highCount: number,
  errored: boolean,
): TurbineHealth {
  if (errored || !stats) return 'unknown';
  if (stats.totalInferences === 0) return 'idle';
  if (highCount > 0) return 'critical';
  if (stats.anomalyCount > 0) return 'elevated';
  return 'nominal';
}

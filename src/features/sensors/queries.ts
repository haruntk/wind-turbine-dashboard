import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { qk } from '@/shared/api/queryKeys';
import { sensorSchema } from '@/shared/api/schemas';

export function useSensors() {
  return useQuery({
    queryKey: qk.sensors.all,
    queryFn: ({ signal }) => api.get('/api/sensors', z.array(sensorSchema), signal),
    // Static channel catalog — changes only on re-provisioning.
    staleTime: 30 * 60_000,
  });
}

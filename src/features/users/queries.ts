import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api/client';
import { qk } from '@/shared/api/queryKeys';
import { healthSchema, userSchema } from '@/shared/api/schemas';

export function useUsers() {
  return useQuery({
    queryKey: qk.users.all,
    queryFn: ({ signal }) => api.get('/api/users', z.array(userSchema), signal),
    staleTime: 60_000,
  });
}

export interface UpdateUserPayload {
  username?: string;
  email?: string;
  active?: boolean;
  /** Seeded role ids on the backend: 1=admin, 2=operator, 3=viewer (by seed order). */
  roleId?: number;
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: number; payload: UpdateUserPayload }) =>
      api.put(`/api/users/${userId}`, payload, userSchema),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.users.all }),
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: number) => api.delete(`/api/users/${userId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: qk.users.all }),
  });
}

/** Public liveness probe — shown as a service status strip for admins. */
export function useApiHealth() {
  return useQuery({
    queryKey: qk.health,
    queryFn: ({ signal }) => api.get('/actuator/health', healthSchema, signal),
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  });
}

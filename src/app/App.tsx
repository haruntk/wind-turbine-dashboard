import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router/dom';
import { ApiError } from '@/shared/api/problem';
import { MotionProvider } from '@/shared/motion/Motion';
import { ControlRoomLaunch } from '@/shared/motion/ControlRoomLaunch';
import { router } from './router';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Never burn retries on 4xx — those are contract errors, not transience.
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status < 500) return false;
        return failureCount < 2;
      },
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      refetchOnWindowFocus: true,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionProvider>
        <RouterProvider router={router} />
        {/* Spans the /login → dashboard navigation, masking its latency. */}
        <ControlRoomLaunch />
      </MotionProvider>
    </QueryClientProvider>
  );
}

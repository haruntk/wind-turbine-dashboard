import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { type TimeRange } from '@/shared/lib/time';

type Theme = 'dark' | 'light';

interface UiState {
  theme: Theme;
  range: TimeRange;
  railCollapsed: boolean;
  setTheme: (theme: Theme) => void;
  setRange: (range: TimeRange) => void;
  toggleRail: () => void;
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export const useUiPrefs = create<UiState>()(
  persist(
    (set) => ({
      theme: systemTheme(),
      range: { kind: 'preset', preset: '24h' },
      railCollapsed: false,
      setTheme: (theme) => {
        document.documentElement.dataset.theme = theme;
        set({ theme });
      },
      setRange: (range) => set({ range }),
      toggleRail: () => set((s) => ({ railCollapsed: !s.railCollapsed })),
    }),
    {
      // Key is read by the pre-paint script in index.html — keep in sync.
      name: 'windguard-ui',
      onRehydrateStorage: () => (state) => {
        if (state) document.documentElement.dataset.theme = state.theme;
      },
    },
  ),
);

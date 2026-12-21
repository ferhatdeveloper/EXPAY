import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface UiState {
  sidebarOpen: boolean;
  mobileNavOpen: boolean;
  theme: 'light' | 'dark';
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  toggleTheme: () => void;
  setTheme: (t: 'light' | 'dark') => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      sidebarOpen: true,
      mobileNavOpen: false,
      theme: 'light',
      toggleSidebar: () => set({ sidebarOpen: !get().sidebarOpen }),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      toggleTheme: () => set({ theme: get().theme === 'light' ? 'dark' : 'light' }),
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: 'doviz-ui',
      partialize: (state) => ({ sidebarOpen: state.sidebarOpen, theme: state.theme }),
    },
  ),
);
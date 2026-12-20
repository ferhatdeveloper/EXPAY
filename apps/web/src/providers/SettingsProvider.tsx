import { useEffect } from 'react';
import { useSettingsStore } from '@/stores/settings-store';

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const hydrate = useSettingsStore((s) => s.hydrate);
  const theme = useSettingsStore((s) => s.theme);

  // İlk yüklemede ayarları çek
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Tema uygula (light / dark / system)
  useEffect(() => {
    const apply = () => {
      let effective: 'light' | 'dark' = 'light';
      if (theme === 'dark') effective = 'dark';
      else if (theme === 'system')
        effective = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', effective === 'dark');
      try {
        localStorage.setItem('theme', effective);
      } catch {
        /* ignore */
      }
    };
    apply();
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [theme]);

  return <>{children}</>;
}

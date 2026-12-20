import { create } from 'zustand';
import { CurrencyCode } from '@doviz/shared';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface SettingsState {
  baseCurrency: CurrencyCode;
  defaultPairBase: CurrencyCode;
  defaultPairQuote: CurrencyCode;
  locale: 'tr' | 'en' | 'ar' | 'ku' | 'ckb' | 'fa';
  theme: ThemeMode;
  reportCurrency?: CurrencyCode;
  favoritePairs: Array<{ base: CurrencyCode; quote: CurrencyCode }>;
  // TV/Müşteri ekranı için ofis bilgileri
  officeName?: string;
  phone?: string;
  phone2?: string;
  loaded: boolean;
  tenantId: string;

  hydrate: () => Promise<void>;
  update: (
    patch: Partial<Omit<SettingsState, 'hydrate' | 'update' | 'loaded'>>,
  ) => Promise<void>;
}

const DEFAULTS = {
  tenantId: 'default',
  baseCurrency: CurrencyCode.IQD,
  defaultPairBase: 'USD' as CurrencyCode,
  defaultPairQuote: CurrencyCode.IQD,
  locale: 'ar' as const,
  theme: 'light' as ThemeMode,
  favoritePairs: [
    { base: 'USD' as CurrencyCode, quote: CurrencyCode.IQD },
    { base: 'EUR' as CurrencyCode, quote: CurrencyCode.IQD },
    { base: 'GBP' as CurrencyCode, quote: CurrencyCode.IQD },
    { base: 'USD' as CurrencyCode, quote: 'EUR' as CurrencyCode },
  ],
};

const STORAGE_KEY = 'doviz-settings';

function readToken(): string {
  try {
    const auth = localStorage.getItem('doviz-auth');
    if (!auth) return '';
    const parsed = JSON.parse(auth);
    return parsed?.state?.accessToken ?? '';
  } catch {
    return '';
  }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULTS,
  loaded: false,

  async hydrate() {
    try {
      const token = readToken();
      if (!token) {
        set({ loaded: true });
        return;
      }
      // localStorage'da cache varsa önce onu uygula
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          set({ ...DEFAULTS, ...parsed, loaded: true });
        } catch {
          /* ignore parse error */
        }
      }
      // API'den güncel ayarları çek
      try {
        const res = await fetch('/api/settings', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const merged = { ...DEFAULTS, ...data };
          set({ ...merged, loaded: true });
          localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          return;
        }
      } catch {
        /* network error: keep local cache */
      }
      set({ loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  async update(patch) {
    const token = readToken();
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        const merged = { ...data };
        set(merged);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        return;
      }
    } catch {
      /* network error */
    }
    // Offline fallback: lokal state'i güncelle
    const next = { ...get(), ...patch };
    set(patch as Partial<SettingsState>);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...next, hydrate: undefined, update: undefined, loaded: undefined }));
  },
}));

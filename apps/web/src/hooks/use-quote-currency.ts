import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { useSettingsStore } from '@/stores/settings-store';

export type QuoteCurrency = 'IQD' | 'TRY';

export function resolveQuoteCurrency(country?: string | null, baseCurrency?: string | null): QuoteCurrency {
  const nextCountry = String(country || '').toUpperCase();
  const base = String(baseCurrency || '').toUpperCase();
  if (nextCountry === 'TR') return 'TRY';
  if (base === 'TRY' && nextCountry !== 'IQ') return 'TRY';
  return 'IQD';
}

export function useQuoteCurrency(): QuoteCurrency {
  const branchId = useBranchId();
  const baseCurrency = useSettingsStore((s) => s.baseCurrency);
  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () =>
      api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : []) as Array<{ id: string; country?: string }>),
  });
  const country = (branchesQ.data ?? []).find((row) => row.id === branchId)?.country;
  return resolveQuoteCurrency(country, baseCurrency);
}

export function formatQuoteAmount(amount: number, currency: string, localeDigits?: number) {
  const digits = localeDigits ?? (currency === 'TRY' ? 2 : 0);
  return { amount, currency, digits };
}

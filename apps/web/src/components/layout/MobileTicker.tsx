import { useQuery } from '@tanstack/react-query';
import { currentNumberLocale } from '@/lib/format';
import { useSettingsStore } from '@/stores/settings-store';
import {
  buildMarketAssets,
  type PublicRateRow,
} from '@/lib/market-rates';

function formatNum(value: number, dec: number) {
  return value.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

export function MobileTicker() {
  const baseCurrency = useSettingsStore((s) => s.baseCurrency);
  const ratesQ = useQuery({
    queryKey: ['mobile-public-rates', baseCurrency],
    queryFn: async () => {
      const res = await fetch(`/api/public/exchange-rates?rateType=FREE&baseCurrency=${encodeURIComponent(baseCurrency)}`);
      if (!res.ok) throw new Error('rates');
      return (await res.json()) as PublicRateRow[];
    },
    refetchInterval: 8000,
  });

  const assets = buildMarketAssets(ratesQ.data ?? [], {}, {});
  const tickerOrder = ['USD', 'EUR', 'GBP', 'XAU', 'GA', 'SAR', 'AED'];
  const tickerItems = tickerOrder
    .map((code) => assets.find((a) => a.code === code))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));
  if (!tickerItems.length) return null;

  const loopItems = [...tickerItems, ...tickerItems];

  return (
    <div className="mobile-ticker overflow-hidden border-b border-slate-200 bg-slate-50 py-0.5 dark:border-[#1E293B] dark:bg-[#070B14]">
      <div className="mobile-ticker-track items-center gap-2.5 px-2 text-[10px] tabular-nums">
        {loopItems.map((asset, idx) => (
          <span
            key={`${asset.code}-${idx}`}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap"
            aria-hidden={idx >= tickerItems.length ? true : undefined}
          >
            <span className="font-bold text-slate-600 dark:text-slate-300">{asset.code}</span>
            <span className="font-semibold text-slate-900 dark:text-white">{formatNum(asset.sell, asset.dec)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

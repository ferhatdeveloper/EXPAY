import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Volume2, VolumeX, Phone } from 'lucide-react';
import { useSettingsStore } from '@/stores/settings-store';
import { formatFullDate, formatTime } from '@/lib/format';

// Public endpoint shape: GET /api/public/exchange-rates?rateType=FREE
// → [{ currency, buyRate, sellRate, effectiveAt, ... }]

interface Rate {
  currency: string;
  buy: number;
  sell: number;
  effectiveAt?: string | null;
}

// Currency tipine göre ondalık hassasiyet
function decimalsFor(currency: string): number {
  const upper = currency.toUpperCase();
  if (['JPY', 'IRR', 'IDR', 'IQD', 'VND'].includes(upper)) return 0;
  if (['JOD', 'BHD', 'KWD', 'OMR'].includes(upper)) return 3;
  return 4;
}

export function CustomerDisplayPage() {
  const { t, i18n } = useTranslation();
  const settings = useSettingsStore();
  const [rates, setRates] = useState<Rate[]>([]);
  const [now, setNow] = useState(new Date());
  const [soundOn, setSoundOn] = useState(false);

  // Saat güncelle (saniyede bir)
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Kur çek — 5 sn polling
  useEffect(() => {
    const fetchRates = async () => {
      try {
        const res = await fetch(
          `/api/public/exchange-rates?rateType=FREE&baseCurrency=${encodeURIComponent(settings.baseCurrency)}`,
        );
        if (res.ok) {
          const data = await res.json();
          setRates(
            (Array.isArray(data) ? data : [])
              .map((r: any) => ({
                currency: r.currency,
                buy: Number(r.buyRate) || 0,
                sell: Number(r.sellRate) || 0,
                effectiveAt: r.effectiveAt,
              }))
              .filter((r: Rate) => r.buy > 0 && r.sell > 0),
          );
        }
      } catch {
        // sessizce yut
      }
    };
    fetchRates();
    const id = setInterval(fetchRates, 5000);
    return () => clearInterval(id);
  }, [settings.baseCurrency]);

  // Alfabetik sırala
  const sortedRates = useMemo(() => {
    return [...rates].sort((a, b) => String(a.currency).localeCompare(String(b.currency)));
  }, [rates]);

  // Ofis/iletişim bilgileri
  const phoneLeft = settings.phone ?? '0751 445 1913';
  const phoneRight = settings.phone2 ?? '0751 445 1912';
  const officeName = settings.officeName ?? 'EXCHANGE';

  return (
    <div className="flex h-[100dvh] w-full flex-col bg-white text-black">
      {/* ÜST BAR — beyaz, basit, ince gri border */}
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gray-300 bg-white px-3 py-2 sm:h-14 sm:flex-nowrap sm:px-6 sm:py-0">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-lg font-bold tracking-tight text-gray-900 sm:text-2xl">{officeName}</span>
        </div>

        <div className="order-3 w-full text-center text-xs font-semibold tabular-nums text-gray-700 sm:order-none sm:w-auto sm:text-base">
          {formatFullDate(now)}
        </div>

        <div className="flex items-center gap-3">
          <select
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
            className="rounded border border-gray-300 bg-white px-3 py-1 text-sm font-semibold text-gray-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="en">{t('common.en_US')}</option>
            <option value="ku">{t('common.ku_KU')}</option>
            <option value="ckb">{t('common.ckb_CKB')}</option>
            <option value="ar">{t('common.ar_AR')}</option>
            <option value="tr">{t('common.tr_TR')}</option>
            <option value="fa">{t('common.fa_FA')}</option>
          </select>
          <button
            onClick={() => setSoundOn((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded text-gray-600 hover:bg-gray-100"
            aria-label={soundOn ? t('display.soundOn') : t('display.soundOff')}
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* ORTA — DEV SAAT */}
      <div className="shrink-0 px-3 pb-2 pt-3 text-center sm:px-8 sm:pb-3 sm:pt-4">
        <p className="font-black leading-none tracking-tight text-gray-900 tabular-nums text-[clamp(2.75rem,16vw,8rem)]">
          {formatTime(now)}
        </p>
      </div>

      {/* ANA TABLO — hatwan tarzı: ince border, beyaz bg, sade */}
      <div className="flex flex-1 flex-col overflow-hidden border-y border-gray-300">
        {/* Başlık satırı — beyaz bg, kalın alt border */}
        <div className="grid grid-cols-[4.5rem_1fr_1fr] gap-0 border-b-2 border-gray-400 bg-white px-3 py-2 sm:grid-cols-[160px_1fr_1fr] sm:px-6">
          <p className="text-sm font-bold uppercase tracking-wide text-gray-900 sm:text-xl">{t('display.currency')}</p>
          <p className="text-end text-sm font-bold uppercase tracking-wide text-gray-900 sm:text-center sm:text-xl">{t('display.buy')}</p>
          <p className="text-end text-sm font-bold uppercase tracking-wide text-gray-900 sm:text-center sm:text-xl">{t('display.sell')}</p>
        </div>

        {/* Kur satırları — beyaz bg, ince gri alt border */}
        <div className="flex-1 overflow-y-auto bg-white">
          {sortedRates.length === 0 && (
            <div className="px-6 py-12 text-center text-xl text-gray-400">{t('common.loading')}</div>
          )}
          {sortedRates.map((r) => {
            const dec = decimalsFor(r.currency);
            const buyText = r.buy.toLocaleString('en-US', {
              minimumFractionDigits: dec,
              maximumFractionDigits: dec,
            });
            const sellText = r.sell.toLocaleString('en-US', {
              minimumFractionDigits: dec,
              maximumFractionDigits: dec,
            });
            return (
              <div
                key={r.currency}
                className="grid grid-cols-[4.5rem_1fr_1fr] items-center gap-0 border-b border-gray-200 px-3 py-2 hover:bg-gray-50 sm:grid-cols-[160px_1fr_1fr] sm:px-6 sm:py-3"
              >
                <p className="text-base font-extrabold text-gray-900 sm:text-2xl">{r.currency}</p>
                <p className="text-end font-bold tabular-nums text-gray-900 text-[clamp(1.15rem,5.5vw,2.5rem)]">
                  {buyText}
                </p>
                <p className="text-end font-bold tabular-nums text-gray-900 text-[clamp(1.15rem,5.5vw,2.5rem)]">
                  {sellText}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* ALTTAN KAYAN MARQUEE — koyu arka plan, beyaz text */}
      <div className="relative h-10 shrink-0 overflow-hidden bg-gray-900">
        <div className="absolute inset-0 flex items-center">
          <div
            className="whitespace-nowrap text-base font-semibold text-white"
            style={{ animation: 'marquee 40s linear infinite', willChange: 'transform' }}
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="mx-6 inline-flex items-center">
                <Phone className="mr-2 inline h-4 w-4" />
                {phoneLeft} - {phoneRight}
                <span className="mx-3 text-gray-500">|</span>
                {officeName}
              </span>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
}

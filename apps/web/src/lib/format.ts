import { CURRENCY_META, CurrencyCode } from '@doviz/shared';
import { useSettingsStore } from '@/stores/settings-store';
import i18n from '@/lib/i18n';

export type Locale = 'tr' | 'en' | 'ar' | 'ku' | 'ckb' | 'fa';
export type BranchCountry = 'TR' | 'IQ';

export const LOCALE_MAP: Record<Locale, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  ar: 'ar-EG',
  ku: 'ku-TR',
  ckb: 'ckb-IQ',
  fa: 'fa-IR',
};

/**
 * Şubeye göre timezone (R-14). TR -> Europe/Istanbul, IQ -> Asia/Baghdad.
 */
export const TIMEZONE_BY_COUNTRY: Record<BranchCountry, string> = {
  TR: 'Europe/Istanbul',
  IQ: 'Asia/Baghdad',
};

/**
 * Şubeye göre locale (R-14). TR -> tr-TR, IQ -> ar-IQ.
 */
export const LOCALE_BY_COUNTRY: Record<BranchCountry, string> = {
  TR: 'tr-TR',
  IQ: 'ar-IQ',
};

export function currentLocale(explicit?: Locale | string | null): Locale {
  const source = explicit || i18n.resolvedLanguage || i18n.language || 'tr';
  const short = String(source).split('-')[0] as Locale;
  return short in LOCALE_MAP ? short : 'tr';
}

export function currentIntlLocale(explicit?: Locale | string | null): string {
  return LOCALE_MAP[currentLocale(explicit)];
}

function localeSupported(kind: 'date' | 'number', locale: string): boolean {
  try {
    return kind === 'date'
      ? Intl.DateTimeFormat.supportedLocalesOf([locale]).length > 0
      : Intl.NumberFormat.supportedLocalesOf([locale]).length > 0;
  } catch {
    return false;
  }
}

export function currentNumberLocale(explicit?: Locale | string | null): string {
  const locale = currentIntlLocale(explicit);
  if (localeSupported('number', locale)) return locale;
  const lang = currentLocale(explicit);
  if (lang === 'ckb' || lang === 'ku') return 'tr-TR';
  return locale;
}

function calendarList(key: 'months' | 'monthsShort' | 'weekdays' | 'weekdaysShort'): string[] {
  const value = i18n.t(`common.calendar.${key}`, { returnObjects: true });
  return Array.isArray(value) ? (value as string[]) : [];
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function fallbackDate(d: Date, style: 'short' | 'full' | 'weekdayShort' = 'short'): string {
  if (style === 'weekdayShort') {
    return calendarList('weekdaysShort')[d.getDay()] ?? pad(d.getDate());
  }
  if (style === 'full') {
    const weekday = calendarList('weekdays')[d.getDay()] ?? '';
    const month = calendarList('months')[d.getMonth()] ?? String(d.getMonth() + 1);
    const sep = currentLocale() === 'ckb' || currentLocale() === 'ar' || currentLocale() === 'fa' ? '، ' : ', ';
    return `${weekday}${sep}${d.getDate()} ${month} ${d.getFullYear()}`.replace(new RegExp(`^${sep.trim()}\\s*`), '');
  }
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function asDate(value: Date | string | null | undefined): Date | null {
  if (value == null || value === '') return null;
  const d = typeof value === 'string' ? new Date(value) : value;
  if (!(d instanceof Date) || isNaN(d.getTime())) return null;
  return d;
}

export function isPreciousMetalCode(code: string | null | undefined): boolean {
  return code === 'XAU' || code === 'XAG';
}

export function formatCurrency(value: number, currency: CurrencyCode, locale?: Locale | string): string {
  const meta = CURRENCY_META[currency];
  if (!meta) {
    const code = String(currency);
    const digits = isPreciousMetalCode(code) ? 4 : 2;
    const suffix = isPreciousMetalCode(code) ? `${code} g` : code;
    return `${formatFixed(value, digits, locale)} ${suffix}`;
  }
  try {
    return new Intl.NumberFormat(currentNumberLocale(locale), {
      style: 'decimal',
      minimumFractionDigits: meta.decimalDigits,
      maximumFractionDigits: meta.decimalDigits,
    }).format(value) + ` ${meta.symbol}`;
  } catch {
    return `${value.toFixed(meta.decimalDigits)} ${meta.symbol}`;
  }
}

export function formatNumber(value: number, locale?: Locale | string, maxDigits = 8): string {
  try {
    return new Intl.NumberFormat(currentNumberLocale(locale), { maximumFractionDigits: maxDigits }).format(value);
  } catch {
    return value.toString();
  }
}

export function formatFixed(value: number, digits: number, locale?: Locale | string): string {
  try {
    return new Intl.NumberFormat(currentNumberLocale(locale), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return value.toFixed(digits);
  }
}

/** IQD nakit tutarı: tam dinar, binlik ayırıcılı. */
export function formatIqd(value: number, locale?: Locale | string): string {
  return formatFixed(Math.round(value), 0, locale);
}

/** Şube nakit tutarı: IQD tam, TRY iki kuruş. */
export function formatCash(value: number, currency: string, locale?: Locale | string): string {
  const code = String(currency || 'IQD').toUpperCase();
  if (code === 'TRY') return `${formatFixed(value, 2, locale)} TRY`;
  if (code === 'IQD') return `${formatIqd(value, locale)} IQD`;
  return `${formatFixed(value, 2, locale)} ${code}`;
}

/** Kur basamağı: 100 ve üzeri 2, 1–100 arası 4, daha küçük kurlar 6 hane. */
export function rateFractionDigits(value: number): number {
  const abs = Math.abs(value);
  if (abs >= 100) return 2;
  if (abs >= 1) return 4;
  return 6;
}

export function roundRate(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** rateFractionDigits(value);
  return Math.round(value * factor) / factor;
}

export function formatRate(value: number, locale?: Locale | string): string {
  if (!Number.isFinite(value) || value === 0) return formatFixed(0, 2, locale);
  return formatFixed(value, rateFractionDigits(value), locale);
}

/** Tarih/saat input görünümü: boşsa boş, doluysa gerçek tarih. Maske yok. */
export function formatTemporalInput(type: string, raw: string, locale?: Locale | string): string {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  if (type === 'time') {
    const match = /^(\d{2}):(\d{2})/.exec(value);
    return match ? `${match[1]}:${match[2]}` : '';
  }
  if (type === 'datetime-local') {
    const [datePart, timePart] = value.split('T');
    return [formatTemporalInput('date', datePart ?? '', locale), formatTemporalInput('time', timePart ?? '', locale)]
      .filter(Boolean)
      .join(' ');
  }
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(value);
  if (!match) return '';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3] || '1'));
  if (Number.isNaN(date.getTime())) return '';
  if (type === 'month') {
    try {
      return new Intl.DateTimeFormat(currentIntlLocale(locale), { month: '2-digit', year: 'numeric' }).format(date);
    } catch {
      return `${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
    }
  }
  return formatDate(date, locale);
}

export function formatDate(value: Date | string | null | undefined, locale?: Locale | string): string {
  const d = asDate(value);
  if (!d) return '-';
  const intlLocale = currentIntlLocale(locale);
  if (!localeSupported('date', intlLocale)) return fallbackDate(d, 'short');
  try {
    return new Intl.DateTimeFormat(intlLocale, { dateStyle: 'short' }).format(d);
  } catch {
    return fallbackDate(d, 'short');
  }
}

export function formatDateTime(value: Date | string | null | undefined, locale?: Locale | string): string {
  const d = asDate(value);
  if (!d) return '-';
  const intlLocale = currentIntlLocale(locale);
  if (!localeSupported('date', intlLocale)) {
    return `${fallbackDate(d, 'short')} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  try {
    return new Intl.DateTimeFormat(intlLocale, { dateStyle: 'short', timeStyle: 'short' }).format(d);
  } catch {
    return `${fallbackDate(d, 'short')} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

export function formatFullDate(value: Date | string | null | undefined, locale?: Locale | string): string {
  const d = asDate(value);
  if (!d) return '-';
  const intlLocale = currentIntlLocale(locale);
  if (!localeSupported('date', intlLocale)) return fallbackDate(d, 'full');
  try {
    return new Intl.DateTimeFormat(intlLocale, { dateStyle: 'full' }).format(d);
  } catch {
    return fallbackDate(d, 'full');
  }
}

export function formatWeekdayShort(value: Date | string | null | undefined, locale?: Locale | string): string {
  const d = asDate(value);
  if (!d) return '-';
  const intlLocale = currentIntlLocale(locale);
  if (!localeSupported('date', intlLocale)) return fallbackDate(d, 'weekdayShort');
  try {
    return new Intl.DateTimeFormat(intlLocale, { weekday: 'short' }).format(d);
  } catch {
    return fallbackDate(d, 'weekdayShort');
  }
}

export function formatTime(value: Date | string | null | undefined, locale?: Locale | string): string {
  const d = asDate(value);
  if (!d) return '-';
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatPercent(value: number, locale?: Locale | string): string {
  try {
    return new Intl.NumberFormat(currentNumberLocale(locale), { style: 'percent', minimumFractionDigits: 2 }).format(value / 100);
  } catch {
    return `${value.toFixed(2)}%`;
  }
}

/**
 * R-14: Şube ülkesine göre tarih formatı.
 * TR: dd.MM.yyyy HH:mm
 * IQ: yyyy-MM-dd HH:mm
 */
export function formatDateForBranch(
  value: Date | string,
  country: BranchCountry = 'TR',
): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  const locale = LOCALE_BY_COUNTRY[country];
  const timeZone = TIMEZONE_BY_COUNTRY[country];
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toLocaleString();
  }
}

/**
 * Şubenin timezone adını döner.
 */
export function getTimezoneForCountry(country: BranchCountry | string | undefined | null): string {
  if (country === 'IQ') return TIMEZONE_BY_COUNTRY.IQ;
  return TIMEZONE_BY_COUNTRY.TR;
}

// ============================================================================
// Settings-aware wrappers (settings-store'dan base currency okur)
// ============================================================================

/**
 * Settings'teki baseCurrency'ye göre para formatla. Override verilirse onu kullanır.
 * Hooks dışında (örn utility) çağrılabilir — store'a subscribe olmaz.
 */
export function formatMoney(amount: number, currencyOverride?: CurrencyCode | string) {
  const base = useSettingsStore.getState().baseCurrency;
  const ccy = (currencyOverride ?? base) as CurrencyCode;
  return formatCurrency(amount, ccy);
}

/**
 * Settings locale'ine göre sayı formatla.
 */
export function formatLocalNumber(amount: number) {
  const locale = useSettingsStore.getState().locale;
  return formatNumber(amount, locale);
}

/**
 * Settings'ten baseCurrency okuyan hook.
 */
export function useBaseCurrency() {
  return useSettingsStore((s) => s.baseCurrency);
}

/**
 * Settings'ten default pair (base/quote) okuyan hook.
 */
export function useDefaultPair() {
  return useSettingsStore((s) => ({
    base: s.defaultPairBase,
    quote: s.defaultPairQuote,
  }));
}

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Coins, Globe, Moon, Sun } from 'lucide-react';
import { CurrencyCode, SUPPORTED_LANGUAGES, type Language } from '@doviz/shared';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { useSettingsStore } from '@/stores/settings-store';
import { useUiStore } from '@/stores/ui-store';
import { cn } from '@/lib/cn';

const LANGUAGE_LABELS: Record<Language, string> = {
  tr: 'Türkçe',
  en: 'English',
  ar: 'العربية',
  ku: 'Kurmancî',
  ckb: 'سۆرانی',
  fa: 'فارسی',
};

const CURRENCIES: CurrencyCode[] = [
  CurrencyCode.IQD,
  CurrencyCode.TRY,
  CurrencyCode.USD,
  CurrencyCode.EUR,
  CurrencyCode.GBP,
  CurrencyCode.IRR,
  CurrencyCode.SAR,
  CurrencyCode.AED,
  CurrencyCode.KWD,
  CurrencyCode.CHF,
  CurrencyCode.JPY,
  CurrencyCode.RUB,
  CurrencyCode.CNY,
].filter((code, index, list) => list.indexOf(code) === index);

export function LocaleCurrencyPicker({
  compact = false,
  dense = false,
  className,
}: {
  compact?: boolean;
  dense?: boolean;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const baseCurrency = useSettingsStore((s) => s.baseCurrency);
  const updateSettings = useSettingsStore((s) => s.update);
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const [open, setOpen] = useState(false);
  const locale = (i18n.language || 'tr').split('-')[0] as Language;

  const applyLocale = async (next: Language) => {
    await i18n.changeLanguage(next);
    await updateSettings({ locale: next });
  };

  const applyCurrency = async (next: CurrencyCode) => {
    await updateSettings({ baseCurrency: next });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'inline-flex items-center rounded-lg border font-semibold',
          dense ? 'h-8 gap-1 px-1.5 text-[10px]' : compact ? 'h-8 gap-1.5 px-2 py-1.5 text-[11px]' : 'h-9 gap-1.5 px-2 py-1.5 text-[11px]',
          className ??
            'border-gray-200 bg-white text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
        )}
        aria-label={t('common.localeAndCurrency')}
      >
        {dense ? null : <Globe className="h-3.5 w-3.5" />}
        <span>{locale.toUpperCase()}</span>
        <span className="opacity-40">·</span>
        {dense ? null : <Coins className="h-3.5 w-3.5" />}
        <span>{baseCurrency}</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('common.localeAndCurrency')}
        description={t('common.localeCurrencyDesc')}
        size="md"
        footer={
          <Button type="button" onClick={() => setOpen(false)} className="w-full sm:w-auto">
            {t('common.close')}
          </Button>
        }
      >
        <div className="space-y-5">
          <section className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 dark:text-slate-400">{t('common.theme')}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold',
                  theme === 'light'
                    ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200'
                    : 'border-gray-200 bg-white text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
                )}
              >
                <Sun className="h-4 w-4" />
                {t('common.light')}
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold',
                  theme === 'dark'
                    ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200'
                    : 'border-gray-200 bg-white text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
                )}
              >
                <Moon className="h-4 w-4" />
                {t('common.dark')}
              </button>
            </div>
          </section>

          <section className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 dark:text-slate-400">{t('common.language')}</p>
            <div className="grid grid-cols-2 gap-2">
              {SUPPORTED_LANGUAGES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => void applyLocale(code)}
                  className={cn(
                    'rounded-xl border px-3 py-3 text-sm font-semibold',
                    locale === code
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-200'
                      : 'border-gray-200 bg-white text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
                  )}
                >
                  {LANGUAGE_LABELS[code]}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 dark:text-slate-400">{t('common.defaultCurrency')}</p>
            <div className="grid grid-cols-3 gap-2">
              {CURRENCIES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => void applyCurrency(code)}
                  className={cn(
                    'rounded-xl border px-2 py-2.5 text-sm font-bold',
                    baseCurrency === code
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-200'
                      : 'border-gray-200 bg-white text-gray-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
                  )}
                >
                  {code}
                </button>
              ))}
            </div>
          </section>
        </div>
      </Modal>
    </>
  );
}

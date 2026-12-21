import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/shared/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Save, Coins, ArrowRightLeft, Globe, Palette, Settings as SettingsIcon, Building2, Download, ShieldAlert } from 'lucide-react';
import { isStandaloneDisplay } from '@/lib/pwa';
import { useSettingsStore, type ThemeMode } from '@/stores/settings-store';
import { useUiStore } from '@/stores/ui-store';
import { CurrencyCode, SUPPORTED_LANGUAGES } from '@doviz/shared';
import { toast } from 'sonner';
import { api } from '@/lib/api';

type LocaleCode = (typeof SUPPORTED_LANGUAGES)[number];

const ALL_CURRENCIES: { code: CurrencyCode; labelKey: string; defaultLabel: string; flag: string }[] = [
  { code: CurrencyCode.USD, labelKey: 'settings.currency.USD', defaultLabel: 'ABD Doları', flag: '🇺🇸' },
  { code: CurrencyCode.EUR, labelKey: 'settings.currency.EUR', defaultLabel: 'Euro', flag: '🇪🇺' },
  { code: CurrencyCode.GBP, labelKey: 'settings.currency.GBP', defaultLabel: 'Sterlin', flag: '🇬🇧' },
  { code: CurrencyCode.IQD, labelKey: 'settings.currency.IQD', defaultLabel: 'Irak Dinarı', flag: '🇮🇶' },
  { code: CurrencyCode.TRY, labelKey: 'settings.currency.TRY', defaultLabel: 'Türk Lirası', flag: '🇹🇷' },
  { code: CurrencyCode.IRR, labelKey: 'settings.currency.IRR', defaultLabel: 'İran Riyali', flag: '🇮🇷' },
  { code: CurrencyCode.SAR, labelKey: 'settings.currency.SAR', defaultLabel: 'Suudi Riyali', flag: '🇸🇦' },
  { code: CurrencyCode.AED, labelKey: 'settings.currency.AED', defaultLabel: 'BAE Dirhemi', flag: '🇦🇪' },
  { code: CurrencyCode.KWD, labelKey: 'settings.currency.KWD', defaultLabel: 'Kuveyt Dinarı', flag: '🇰🇼' },
  { code: CurrencyCode.CHF, labelKey: 'settings.currency.CHF', defaultLabel: 'İsviçre Frangı', flag: '🇨🇭' },
  { code: CurrencyCode.JPY, labelKey: 'settings.currency.JPY', defaultLabel: 'Japon Yeni', flag: '🇯🇵' },
  { code: CurrencyCode.RUB, labelKey: 'settings.currency.RUB', defaultLabel: 'Rus Rublesi', flag: '🇷🇺' },
  { code: CurrencyCode.CNY, labelKey: 'settings.currency.CNY', defaultLabel: 'Çin Yuanı', flag: '🇨🇳' },
];

const LANGUAGE_LABELS: Record<LocaleCode, string> = {
  tr: 'Türkçe',
  en: 'English',
  ar: 'العربية',
  ku: 'Kurmancî',
  ckb: 'سۆرانی',
  fa: 'فارسی',
};

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const settings = useSettingsStore();

  const [baseCurrency, setBaseCurrency] = useState<CurrencyCode>(settings.baseCurrency);
  const [pairBase, setPairBase] = useState<CurrencyCode>(settings.defaultPairBase);
  const [pairQuote, setPairQuote] = useState<CurrencyCode>(settings.defaultPairQuote);
  const [locale, setLocale] = useState<LocaleCode>(settings.locale);
  const [theme, setTheme] = useState<ThemeMode>(settings.theme);
  const [officeName, setOfficeName] = useState<string>(settings.officeName ?? '');
  const [phone, setPhone] = useState<string>(settings.phone ?? '');
  const [phone2, setPhone2] = useState<string>(settings.phone2 ?? '');
  const [saving, setSaving] = useState(false);
  const [kycAmount, setKycAmount] = useState('');
  const [kycSaving, setKycSaving] = useState(false);

  // Store güncellenirse (örn başka sekmeden) lokal state'i senkronize et
  useEffect(() => {
    setBaseCurrency(settings.baseCurrency);
  }, [settings.baseCurrency]);
  useEffect(() => {
    setPairBase(settings.defaultPairBase);
  }, [settings.defaultPairBase]);
  useEffect(() => {
    setPairQuote(settings.defaultPairQuote);
  }, [settings.defaultPairQuote]);
  useEffect(() => {
    setLocale(settings.locale);
  }, [settings.locale]);
  useEffect(() => {
    setTheme(settings.theme);
  }, [settings.theme]);
  useEffect(() => {
    setOfficeName(settings.officeName ?? '');
  }, [settings.officeName]);
  useEffect(() => {
    setPhone(settings.phone ?? '');
  }, [settings.phone]);
  useEffect(() => {
    setPhone2(settings.phone2 ?? '');
  }, [settings.phone2]);
  useEffect(() => {
    api
      .get('/compliance/kyc-threshold')
      .then((r) => setKycAmount(String(r.data?.amount ?? '')))
      .catch(() => undefined);
  }, []);

  async function onSave() {
    setSaving(true);
    try {
      await settings.update({
        baseCurrency,
        defaultPairBase: pairBase,
        defaultPairQuote: pairQuote,
        locale,
        theme,
        officeName: officeName || undefined,
        phone: phone || undefined,
        phone2: phone2 || undefined,
      });
      try {
        await i18n.changeLanguage(locale);
      } catch {
        /* ignore */
      }
      if (theme === 'light' || theme === 'dark') useUiStore.getState().setTheme(theme);
      else if (theme === 'system') {
        useUiStore.getState().setTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      }
      toast.success(t('settings.saveSuccess'));
    } catch (e) {
      toast.error(t('settings.saveError'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('settings.title')}
        description={t('settings.description')}
        icon={SettingsIcon}
        actions={
          <Button
            onClick={onSave}
            disabled={saving}
            className="bg-blue-600 text-white shadow-premium hover:bg-blue-700"
          >
            <Save className="mr-2 h-4 w-4" />
            {saving ? t('settings.savingButton') : t('settings.saveButton')}
          </Button>
        }
      />

      {/* Ofis Bilgileri (TV/Müşteri Ekranı) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-blue-600" />
            {t('settings.officeInfo')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-gray-600 dark:text-slate-400">
            {t('settings.officeInfoDesc')}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div>
              <label className="mb-2 block text-xs font-medium text-gray-600 dark:text-slate-400">
                {t('settings.officeName')}
              </label>
              <input
                type="text"
                value={officeName}
                onChange={(e) => setOfficeName(e.target.value)}
                placeholder={t('settings.officeNamePlaceholder')}
                className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-gray-600 dark:text-slate-400">
                {t('settings.phone1')}
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('settings.phone1Placeholder')}
                className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-gray-600 dark:text-slate-400">
                {t('settings.phone2')}
              </label>
              <input
                type="text"
                value={phone2}
                onChange={(e) => setPhone2(e.target.value)}
                placeholder={t('settings.phone2Placeholder')}
                className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Ana Para Birimi */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-blue-600" />
            {t('settings.baseCurrency')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-gray-600 dark:text-slate-400">
            {t('settings.baseCurrencyDesc')}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7">
            {ALL_CURRENCIES.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setBaseCurrency(c.code)}
                className={`flex flex-col items-center gap-0.5 rounded-lg border p-2 text-sm font-medium transition-all ${
                  baseCurrency === c.code
                    ? 'border-blue-600 bg-blue-50 text-blue-700 shadow-premium dark:bg-blue-950/40 dark:text-blue-300'
                    : 'border-gray-200 bg-white hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-800'
                }`}
              >
                <span className="text-lg leading-none">{c.flag}</span>
                <span className="font-bold">{c.code}</span>
                <span className="text-[10px] text-gray-500">{t(c.labelKey, { defaultValue: c.defaultLabel })}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Varsayılan Kur Çifti */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-blue-600" />
            {t('settings.defaultPair')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-gray-600 dark:text-slate-400">
            {t('settings.defaultPairDesc')}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr]">
            <div>
              <label className="mb-2 block text-xs font-medium text-gray-600 dark:text-slate-400">
                {t('settings.baseLabel')}
              </label>
              <select
                value={pairBase}
                onChange={(e) => setPairBase(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800"
              >
                {ALL_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {t(c.labelKey, { defaultValue: c.defaultLabel })}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end justify-center pb-2">
              <ArrowRightLeft className="h-6 w-6 text-gray-400" />
            </div>
            <div>
              <label className="mb-2 block text-xs font-medium text-gray-600 dark:text-slate-400">
                {t('settings.quoteLabel')}
              </label>
              <select
                value={pairQuote}
                onChange={(e) => setPairQuote(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800"
              >
                {ALL_CURRENCIES.filter((c) => c.code !== pairBase).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {t(c.labelKey, { defaultValue: c.defaultLabel })}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-blue-900 dark:text-blue-200">{t('settings.selectedPair')}</p>
                <p className="text-2xl font-bold text-blue-700 dark:text-blue-300">
                  {ALL_CURRENCIES.find((c) => c.code === pairBase)?.flag} {pairBase} /{' '}
                  {ALL_CURRENCIES.find((c) => c.code === pairQuote)?.flag} {pairQuote}
                </p>
              </div>
              <p className="text-xs text-gray-600 dark:text-slate-400">
                {t('settings.selectedPairDesc')}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Locale + Theme */}
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Globe className="h-5 w-5 text-blue-600" />
              {t('common.language')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-2">
              {SUPPORTED_LANGUAGES.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLocale(l)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition-all ${
                    locale === l
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-gray-200 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  {LANGUAGE_LABELS[l]}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-blue-600" />
              {t('common.theme')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-2">
              {[
                { v: 'light', l: t('common.light') },
                { v: 'dark', l: t('common.dark') },
                { v: 'system', l: t('common.system') },
              ].map((tt) => (
                <button
                  key={tt.v}
                  type="button"
                  onClick={() => setTheme(tt.v as ThemeMode)}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition-all ${
                    theme === tt.v
                      ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-gray-200 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  {tt.l}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-blue-600" />
            {t('watchlist.kycThreshold')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-gray-600 dark:text-slate-400">{t('watchlist.kycSettingsDesc')}</p>
          <input
            type="number"
            inputMode="decimal"
            value={kycAmount}
            onChange={(e) => setKycAmount(e.target.value)}
            className="w-full max-w-xs rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800"
          />
          <Button
            type="button"
            disabled={kycSaving}
            onClick={async () => {
              setKycSaving(true);
              try {
                const { data } = await api.post('/compliance/kyc-threshold', { amount: Number(kycAmount) });
                setKycAmount(String(data.amount));
                toast.success(t('watchlist.thresholdSaved'));
              } catch (e) {
                toast.error((e as { response?: { data?: { message?: string } } }).response?.data?.message ?? t('common.error'));
              } finally {
                setKycSaving(false);
              }
            }}
          >
            {t('common.save')}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download className="h-5 w-5 text-blue-600" />
            {t('pwa.settingsTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-gray-600 dark:text-slate-400">{t('pwa.settingsDesc')}</p>
          {isStandaloneDisplay() ? (
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">{t('pwa.installed')}</p>
          ) : (
            <Button
              type="button"
              className="bg-blue-600 text-white hover:bg-blue-700"
              onClick={() => {
                const promptEvent = window.__expayInstall;
                if (!promptEvent) {
                  toast.message(t('pwa.installUnavailable'));
                  return;
                }
                void promptEvent.prompt();
              }}
            >
              <Download className="mr-2 h-4 w-4" />
              {t('pwa.install')}
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

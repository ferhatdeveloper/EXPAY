import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, ChevronDown, ChevronRight } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { cn } from '@/lib/cn';

export type MobileBranchOption = {
  id: string;
  code: string;
  name: string;
  country?: string | null;
};

type PickerVariant = 'compact' | 'header' | 'sidebar';

const COUNTRY_ORDER = ['IQ', 'TR'];

function normalizeCountry(branch: MobileBranchOption): string {
  const raw = String(branch.country || '').trim().toUpperCase();
  if (raw) return raw;
  const code = String(branch.code || '').toUpperCase();
  if (code.startsWith('TR')) return 'TR';
  if (code.startsWith('IQ')) return 'IQ';
  return 'IQ';
}

function countryFlag(code: string): string {
  if (code === 'IQ') return '🇮🇶';
  if (code === 'TR') return '🇹🇷';
  return '🏳️';
}

export function MobileBranchPicker({
  branches,
  activeBranchId,
  onSelect,
  variant = 'compact',
}: {
  branches: MobileBranchOption[];
  activeBranchId?: string;
  onSelect: (id: string) => void;
  variant?: PickerVariant;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pickedCountry, setPickedCountry] = useState<string | null>(null);

  const active = branches.find((b) => b.id === activeBranchId);
  const shortLabel = active?.code || active?.name || t('mobile.selectBranch');
  const fullLabel = active ? `${active.code} · ${active.name}` : t('nav.activeBranch');

  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const branch of branches) {
      const country = normalizeCountry(branch);
      counts.set(country, (counts.get(country) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => {
        const ia = COUNTRY_ORDER.indexOf(a.code);
        const ib = COUNTRY_ORDER.indexOf(b.code);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.code.localeCompare(b.code);
      });
  }, [branches]);

  const countryBranches = useMemo(
    () => (pickedCountry ? branches.filter((b) => normalizeCountry(b) === pickedCountry) : []),
    [branches, pickedCountry],
  );

  const countryName = (code: string) => {
    if (code === 'IQ') return t('dashboard.regionIQ');
    if (code === 'TR') return t('dashboard.regionTR');
    return `${countryFlag(code)} ${code}`;
  };

  const closePicker = () => {
    setOpen(false);
    setPickedCountry(null);
  };

  const openPicker = () => {
    setPickedCountry(null);
    setOpen(true);
  };

  const triggerClass =
    variant === 'header'
      ? 'inline-flex h-10 max-w-[9.5rem] shrink-0 items-center gap-1 rounded-md border border-gray-200 bg-white px-1.5 text-base text-gray-700 hover:bg-gray-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 sm:h-8 sm:max-w-[12rem] sm:px-2 sm:text-xs'
      : variant === 'sidebar'
        ? 'mb-3 inline-flex h-10 w-full items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-sm text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'
        : 'inline-flex h-8 max-w-[5.5rem] shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-1.5 text-[10px] font-semibold leading-none text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#131C2E] dark:text-slate-100 dark:hover:bg-[#1a2740]';

  const triggerLabel = variant === 'sidebar' ? (active ? `${active.code} · ${active.name}` : t('mobile.selectBranch')) : shortLabel;

  return (
    <>
      <button
        type="button"
        onClick={openPicker}
        className={triggerClass}
        aria-label={`${t('nav.activeBranch')}: ${fullLabel}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={fullLabel}
      >
        <span className="min-w-0 truncate">{triggerLabel}</span>
        <ChevronDown className="ms-auto h-3 w-3 shrink-0 opacity-70" aria-hidden />
      </button>

      {typeof document !== 'undefined'
        ? createPortal(
            <Modal
              open={open}
              onClose={closePicker}
              title={pickedCountry ? t('mobile.selectBranch') : t('nav.selectCountry')}
              description={pickedCountry ? countryName(pickedCountry) : t('nav.chooseCountryFirst')}
              size="sm"
            >
              {pickedCountry ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setPickedCountry(null)}
                    className="inline-flex items-center gap-1 rounded-md px-1 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="ltr-flip h-3.5 w-3.5" aria-hidden />
                    {t('nav.backToCountries')}
                  </button>
                  <ul className="space-y-1.5" role="listbox" aria-label={t('nav.activeBranch')}>
                    {countryBranches.map((branch) => {
                      const selected = branch.id === activeBranchId;
                      return (
                        <li key={branch.id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              onSelect(branch.id);
                              closePicker();
                            }}
                            className={cn(
                              'flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-start',
                              selected
                                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950/50 dark:text-blue-100'
                                : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
                            )}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">{branch.code}</span>
                              <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{branch.name}</span>
                            </span>
                            {selected ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                <ul className="space-y-1.5" role="listbox" aria-label={t('nav.selectCountry')}>
                  {countries.map((country) => {
                    const activeCountry = active ? normalizeCountry(active) === country.code : false;
                    return (
                      <li key={country.code}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={activeCountry}
                          onClick={() => setPickedCountry(country.code)}
                          className={cn(
                            'flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-start',
                            activeCountry
                              ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-400 dark:bg-blue-950/50 dark:text-blue-100'
                              : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
                          )}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{countryName(country.code)}</span>
                            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                              {t('nav.branchCount', { count: country.count })}
                            </span>
                          </span>
                          <ChevronRight className="ltr-flip h-4 w-4 shrink-0 opacity-60" aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Modal>,
            document.body,
          )
        : null}
    </>
  );
}

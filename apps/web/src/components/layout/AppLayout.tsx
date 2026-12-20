import { Outlet, NavLink, Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useBranchStore } from '@/stores/branch-store';
import { useBranchId } from '@/hooks/use-branch-id';
import { useUiStore } from '@/stores/ui-store';
import { useSettingsStore } from '@/stores/settings-store';
import { Button } from '@/components/ui/button';
import { Menu, Moon, Sun, LogOut, ChevronRight, ChevronDown, Coins, BookOpen, Tv, ExternalLink, X } from 'lucide-react';
import { SUPPORTED_LANGUAGES, type Language } from '@doviz/shared';

const LANGUAGE_LABELS: Record<Language, string> = {
  tr: 'Türkçe',
  en: 'English',
  ar: 'العربية',
  ku: 'Kurmancî',
  ckb: 'سۆرانی',
  fa: 'فارسی',
};
import {
  BarChart3,
  Wallet,
  DollarSign,
  FileText,
  CreditCard,
  Users,
  Calculator,
  Settings as SettingsIcon,
  Wrench,
  Building2,
  Globe,
  UsersRound,
  Box,
  SendHorizontal,
} from 'lucide-react';

const NAV_GROUPS: Array<{
  key: string;
  icon: React.ComponentType<{ className?: string }>;
  to?: string;
  labelKey?: string;
  items?: Array<{ key: string; to: string; permission?: string; labelKey?: string }>;
}> = [
  { key: 'dashboard', icon: BarChart3, to: '/', labelKey: 'nav.dashboard' },
  {
    key: 'vezne',
    icon: Wallet,
    labelKey: 'nav.vezne',
    items: [
      { key: 'receiptCreate', labelKey: 'vezne.receiptCreate', to: '/vezne/receipts/create', permission: 'vezne.receipt.create' },
      { key: 'receiptList', labelKey: 'vezne.receiptList', to: '/vezne/receipts', permission: 'vezne.list' },
      { key: 'transferCreate', labelKey: 'vezne.transfer', to: '/vezne/transfer', permission: 'vezne.transfer.create' },
      { key: 'monitor', labelKey: 'vezne.monitor', to: '/vezne/monitor', permission: 'vezne.monitor' },
      { key: 'banknoteCount', labelKey: 'vezne.banknoteCount', to: '/vezne/banknote', permission: 'vezne.banknoteCount' },
      { key: 'balanceReport', labelKey: 'vezne.balanceReport', to: '/vezne/balance', permission: 'vezne.balanceReport' },
    ],
  },
  {
    key: 'rate',
    icon: DollarSign,
    labelKey: 'nav.rate',
    items: [
      { key: 'dailyInput', labelKey: 'rate.dailyInput', to: '/rate/daily-input', permission: 'rate.update' },
      { key: 'rawFree', labelKey: 'rate.rawFree', to: '/rate/raw-free', permission: 'rate.rawFree' },
      { key: 'free', labelKey: 'rate.free', to: '/rate/free', permission: 'rate.free' },
      { key: 'old', labelKey: 'rate.old', to: '/rate/old', permission: 'rate.old' },
      { key: 'closing', labelKey: 'rate.closing', to: '/rate/closing', permission: 'rate.closing' },
      { key: 'definition', labelKey: 'rate.definition', to: '/rate/definition', permission: 'rate.definition' },
      { key: 'deviation', labelKey: 'rate.deviation', to: '/rate/deviation', permission: 'rateDeviation.report' },
    ],
  },
  {
    key: 'reports',
    icon: FileText,
    labelKey: 'nav.reports',
    items: [
      { key: 'receiptList', labelKey: 'reports.receiptList', to: '/reports/receipt-list', permission: 'report.receiptList' },
      { key: 'dailyDetail', labelKey: 'reports.dailyDetail', to: '/reports/daily-detail', permission: 'report.dailyDetail' },
      { key: 'profitability', labelKey: 'reports.profitability', to: '/reports/profitability', permission: 'report.profitability' },
      { key: 'commissionIncome', labelKey: 'reports.commissionIncome', to: '/reports/commission-income', permission: 'report.commission' },
      { key: 'personnel', labelKey: 'reports.personnel', to: '/reports/personnel', permission: 'report.personnel' },
      { key: 'cashLedger', labelKey: 'reports.cashLedger', to: '/reports/cash-ledger', permission: 'cash.ledger' },
      { key: 'changes', labelKey: 'reports.changes', to: '/reports/changes', permission: 'change.report' },
    ],
  },
  {
    key: 'cash',
    icon: CreditCard,
    labelKey: 'nav.cash',
    items: [
      { key: 'accounts', labelKey: 'kasa.accounts', to: '/cash/accounts', permission: 'cash.accountNames' },
      { key: 'movements', labelKey: 'kasa.movements', to: '/cash/movements', permission: 'cash.list' },
      { key: 'balances', labelKey: 'kasa.balances', to: '/cash/balances', permission: 'cash.balance' },
    ],
  },
  {
    key: 'customers',
    icon: Users,
    labelKey: 'nav.customers',
    items: [
      { key: 'customersList', labelKey: 'cari.customers', to: '/cari/customers', permission: 'customer.list' },
      { key: 'movements', labelKey: 'cari.movements', to: '/cari/movements', permission: 'customer.list' },
      { key: 'balances', labelKey: 'cari.balances', to: '/cari/balances', permission: 'customer.balance' },
      { key: 'emanet', labelKey: 'cari.emanet', to: '/cari/emanet', permission: 'customer.emanetView' },
    ],
  },
  {
    key: 'accounting',
    icon: Calculator,
    labelKey: 'nav.accounting',
    items: [
      { key: 'accounts', labelKey: 'muhasebe.accounts', to: '/accounting/accounts', permission: 'accounting.account.correct' },
      { key: 'vouchers', labelKey: 'muhasebe.vouchers', to: '/accounting/vouchers', permission: 'accounting.voucher.correct' },
      { key: 'fiscalYears', labelKey: 'muhasebe.fiscalYears', to: '/accounting/fiscal-years', permission: 'accounting.fiscalYear' },
      { key: 'dayEnd', labelKey: 'muhasebe.dayEnd', to: '/accounting/day-end', permission: 'manager.dayEnd' },
    ],
  },
  {
    key: 'queue',
    icon: UsersRound,
    labelKey: 'nav.queue',
    items: [
      { key: 'take', labelKey: 'queue.take', to: '/queue' },
      { key: 'counter', labelKey: 'queue.counter', to: '/counter', permission: 'queue.call' },
      { key: 'display', labelKey: 'queue.display', to: '/display' },
    ],
  },
  {
    key: 'transfer',
    icon: SendHorizontal,
    labelKey: 'nav.transfer',
    items: [
      { key: 'list', labelKey: 'nav.transferList', to: '/transfer' },
      { key: 'new', labelKey: 'nav.transferNew', to: '/transfer/new' },
    ],
  },
  { key: 'technical', icon: Wrench, to: '/teknik', labelKey: 'nav.technical' },
  { key: 'docs', icon: BookOpen, to: '/docs', labelKey: 'nav.docs' },
  { key: 'settings', icon: SettingsIcon, to: '/settings', labelKey: 'nav.settings' },
  {
    key: 'admin',
    icon: SettingsIcon,
    labelKey: 'nav.admin',
    items: [
      { key: 'users', labelKey: 'admin.users', to: '/admin/users', permission: 'admin.users' },
      { key: 'roles', labelKey: 'admin.roles', to: '/admin/roles', permission: 'admin.roles' },
      { key: 'branches', labelKey: 'admin.branches', to: '/admin/branches', permission: 'admin.branches' },
    ],
  },
];

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

export function AppLayout() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const branchIds = useAuthStore((s) => s.user?.branchIds ?? []);
  const activeBranchId = useBranchId();
  const setBranchId = useBranchStore((s) => s.setBranchId);
  const { data: branchOptions = [] } = useQuery({
    queryKey: ['branches-list'],
    queryFn: async () => (await api.get('/branches')).data as Array<{ id: string; code: string; name: string }>,
  });
  const visibleBranches = branchOptions.filter((b) => branchIds.length === 0 || branchIds.includes(b.id));
  const { sidebarOpen, toggleSidebar, theme, toggleTheme } = useUiStore();
  const settingsBase = useSettingsStore((s) => s.baseCurrency);
  const settingsPairBase = useSettingsStore((s) => s.defaultPairBase);
  const settingsPairQuote = useSettingsStore((s) => s.defaultPairQuote);
  const isDesktop = useIsDesktop();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const showLabels = !isDesktop || sidebarOpen;
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(NAV_GROUPS.filter((g) => g.items).map((g) => [g.key, true])),
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('theme');
      if (stored === 'dark' || stored === 'light') {
        document.documentElement.classList.toggle('dark', stored === 'dark');
        if (stored !== theme) {
          (useUiStore as any).setState({ theme: stored });
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (isDesktop) setMobileNavOpen(false);
  }, [isDesktop]);

  useEffect(() => {
    if (isDesktop || !mobileNavOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [isDesktop, mobileNavOpen]);

  // TV popover: dışına tıklayınca kapat + Esc ile tam ekran iframe'den çık
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const container = document.getElementById('tv-button-container');
      const popover = document.getElementById('tv-popover');
      if (
        container &&
        popover &&
        !container.contains(e.target as Node) &&
        !popover.classList.contains('hidden')
      ) {
        popover.classList.add('hidden');
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const f = document.getElementById('tv-fullscreen-iframe');
        f?.remove();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!user) return <Navigate to="/login" replace />;

  const closeMobileNav = () => setMobileNavOpen(false);

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-gray-50 dark:bg-slate-950">
      {!isDesktop && mobileNavOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/45 lg:hidden"
          aria-label={t('common.close')}
          onClick={closeMobileNav}
        />
      ) : null}

      <aside
        className={cn(
          'flex flex-col border-e border-gray-200 bg-white dark:border-slate-800 dark:bg-slate-900',
          'fixed inset-y-0 start-0 z-40 w-[min(20rem,88vw)] transition-transform duration-200',
          'lg:static lg:z-auto lg:translate-x-0',
          isDesktop ? (sidebarOpen ? 'lg:w-64' : 'lg:w-16') : '',
          !isDesktop && !mobileNavOpen && '-translate-x-full rtl:translate-x-full',
          (!isDesktop && mobileNavOpen) || isDesktop ? 'translate-x-0' : '',
        )}
        aria-hidden={!isDesktop && !mobileNavOpen}
      >
        {/* Logo header */}
        <div className="flex h-14 items-center justify-between border-b border-gray-200 px-3 pt-[env(safe-area-inset-top)] dark:border-slate-800">
          {showLabels && (
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-blue-700 text-white shadow-premium">
                <Building2 className="h-5 w-5" />
              </div>
              <span className="truncate text-base font-bold text-gray-900 dark:text-slate-50">{t('common.appName')}</span>
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={isDesktop ? toggleSidebar : closeMobileNav}
            className="ms-auto text-gray-600 hover:bg-gray-100"
            aria-label={isDesktop ? (sidebarOpen ? t('common.close') : t('common.open')) : t('common.close')}
          >
            {isDesktop ? <Menu className="h-5 w-5" /> : <X className="h-5 w-5" />}
          </Button>
        </div>

        {/* Nav */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-2">
          {NAV_GROUPS.map((group) => {
            const Icon = group.icon;
            if (group.to) {
              return (
                <NavLink
                  key={group.key}
                  to={group.to}
                  end
                  onClick={closeMobileNav}
                  className={({ isActive }) =>
                    cn(
                      'group flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors lg:min-h-0 lg:py-2',
                      isActive
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'text-gray-700 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-slate-800',
                    )
                  }
                >
                  <Icon className="h-5 w-5 flex-shrink-0" />
                  {showLabels && <span>{t(group.labelKey ?? `nav.${group.key}`)}</span>}
                </NavLink>
              );
            }
            const items = (group.items ?? []).filter(
              (i) => user.roleCode === 'ADMIN' || !i.permission || user.permissions.includes(i.permission),
            );
            if (items.length === 0) return null;
            const isOpen = openGroups[group.key];
            return (
              <div key={group.key}>
                <button
                  type="button"
                  onClick={() => setOpenGroups((s) => ({ ...s, [group.key]: !s[group.key] }))}
                  className={cn(
                    'group flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors lg:min-h-0 lg:py-2',
                    'text-gray-700 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-slate-800',
                  )}
                >
                  <Icon className="h-5 w-5 flex-shrink-0" />
                  {showLabels && (
                    <>
                      <span className="flex-1 text-start">{t(group.labelKey ?? `nav.${group.key}`, { defaultValue: group.key })}</span>
                      {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="ltr-flip h-4 w-4" />}
                    </>
                  )}
                </button>
                {showLabels && isOpen && (
                  <div className="ms-4 mt-0.5 space-y-0.5 border-s border-gray-200 ps-2 dark:border-slate-800">
                    {items.map((it) => (
                      <NavLink
                        key={it.key}
                        to={it.to}
                        onClick={closeMobileNav}
                        className={({ isActive }) =>
                          cn(
                            'flex min-h-10 items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors lg:min-h-0 lg:py-1.5',
                            isActive
                              ? 'bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                              : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
                          )
                        }
                      >
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
                        <span className="min-w-0">{t(it.labelKey ?? `${group.key}.${it.key}`, { defaultValue: it.key })}</span>
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Footer: user */}
        {showLabels && (
          <div className="border-t border-gray-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-xs font-bold text-white">
                {user.username.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-gray-900 dark:text-slate-100">{user.username}</p>
                <p className="truncate text-[10px] text-gray-500 dark:text-slate-400">{user.roleCode}</p>
              </div>
            </div>
          </div>
        )}
      </aside>

      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top header bar — EXPAY Exchange tarzı: breadcrumb + saat + kullanıcı */}
        <header className="flex min-h-14 items-center justify-between gap-2 border-b border-gray-200 bg-white px-2 pt-[env(safe-area-inset-top)] dark:border-slate-800 dark:bg-slate-900 sm:px-4">
          <div className="flex min-w-0 items-center gap-1 text-sm text-gray-600 dark:text-slate-400">
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 shrink-0 text-gray-700 lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label={t('common.open')}
              aria-expanded={mobileNavOpen}
            >
              <Menu className="h-5 w-5" />
            </Button>
            <Building2 className="hidden h-4 w-4 text-gray-400 sm:block" />
            <span className="hidden truncate font-medium text-gray-900 dark:text-slate-100 sm:inline">{t('common.appName')}</span>
            <ChevronRight className="ltr-flip hidden h-4 w-4 text-gray-400 sm:block" />
            <span className="truncate">{t('nav.dashboard')}</span>
          </div>
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
            <NavLink
              to="/docs"
              className="hidden h-8 w-8 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400 sm:flex"
              title={t('nav.docs')}
              aria-label={t('nav.docs')}
            >
              <BookOpen className="h-4 w-4" />
            </NavLink>

            {/* TV Ekranı (Customer Display) — popover ile 3 seçenek */}
            <div className="relative" id="tv-button-container">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('tv-popover');
                  if (el) el.classList.toggle('hidden');
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-gray-600 transition-colors hover:bg-gray-100 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-400 sm:h-8 sm:w-8"
                title={t('nav.tvScreen', { defaultValue: 'TV Ekranı' })}
                aria-label={t('nav.tvScreen', { defaultValue: 'TV Ekranı' })}
              >
                <Tv className="h-4 w-4" />
              </button>
              <div
                id="tv-popover"
                className="absolute end-0 top-11 z-50 hidden w-[min(18rem,calc(100vw-1rem))] rounded-xl border border-gray-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="border-b border-gray-200 p-3 dark:border-slate-800">
                  <p className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-slate-50">
                    <Tv className="h-4 w-4 text-blue-600" />
                    {t('nav.tvScreen', { defaultValue: 'TV Ekranı' })}
                  </p>
                  <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                    {t('nav.tvScreenDesc', { defaultValue: 'Müşteri bekleme ekranı / kurlar' })}
                  </p>
                </div>
                <div className="space-y-1 p-2">
                  <a
                    href="/display"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2">
                      <Tv className="h-4 w-4 text-gray-400" />
                      <span>{t('nav.openInNewTab', { defaultValue: 'Yeni Sekmede Aç' })}</span>
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-gray-400" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('tv-popover');
                      el?.classList.add('hidden');
                      const f = document.createElement('iframe');
                      f.src = '/display';
                      f.style.cssText =
                        'position:fixed;inset:0;width:100vw;height:100vh;border:0;z-index:9999;background:#000';
                      f.allowFullscreen = true;
                      f.id = 'tv-fullscreen-iframe';
                      document.body.appendChild(f);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2">
                      <Tv className="h-4 w-4 text-gray-400" />
                      <span>{t('nav.fullscreenTv', { defaultValue: 'Tam Ekran (TV Modu)' })}</span>
                    </span>
                    <span className="text-[10px] font-mono text-gray-400">F11 / Esc</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('tv-popover');
                      el?.classList.add('hidden');
                      navigator.clipboard?.writeText(window.location.origin + '/display');
                      const toastEl = document.createElement('div');
                      toastEl.textContent = t('nav.tvUrlCopied', { defaultValue: '✓ TV URL kopyalandı' });
                      toastEl.className =
                        'fixed bottom-4 end-4 z-[10000] rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-lg';
                      document.body.appendChild(toastEl);
                      setTimeout(() => toastEl.remove(), 2000);
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2">
                      <ExternalLink className="h-4 w-4 text-gray-400" />
                      <span>{t('nav.copyUrl', { defaultValue: 'URL Kopyala' })}</span>
                    </span>
                    <span className="text-[10px] text-gray-400">/display</span>
                  </button>
                </div>
                <div className="rounded-b-xl border-t border-gray-200 bg-gray-50 px-3 py-2 text-[10px] text-gray-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  {t('nav.tvNoAuth', { defaultValue: "Auth gerekmez — TV'den doğrudan açılabilir" })}
                </div>
              </div>
            </div>
            <NavLink
              to="/settings"
              className="hidden items-center gap-1.5 rounded-lg bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/60 md:flex"
              title={t('settings.title')}
            >
              <Coins className="h-3.5 w-3.5" />
              {settingsBase} · {settingsPairBase}/{settingsPairQuote}
            </NavLink>
            <div className="hidden items-center gap-2 rounded-lg bg-gray-50 px-3 py-1.5 text-xs text-gray-600 dark:bg-slate-800 dark:text-slate-400 lg:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {t('common.online')}
            </div>
            {visibleBranches.length > 0 ? (
              <select
                className="h-10 max-w-[9.5rem] rounded-md border border-gray-200 bg-white px-1.5 text-base text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:h-8 sm:max-w-[12rem] sm:px-2 sm:text-xs"
                value={activeBranchId ?? ''}
                onChange={(e) => setBranchId(e.target.value)}
                aria-label={t('nav.activeBranch')}
              >
                {visibleBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            ) : null}
            <select
              className="h-10 max-w-[6.75rem] rounded-md border border-gray-200 bg-white px-1.5 text-base text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:h-8 sm:max-w-none sm:px-2 sm:text-xs"
              value={i18n.language.split('-')[0]}
              onChange={(e) => i18n.changeLanguage(e.target.value)}
              aria-label={t('common.language')}
            >
              {SUPPORTED_LANGUAGES.map((l: Language) => (
                <option key={l} value={l}>
                  {LANGUAGE_LABELS[l]}
                </option>
              ))}
            </select>
            <Button variant="ghost" size="icon" onClick={toggleTheme} className="h-10 w-10 text-gray-600 dark:text-slate-400 sm:h-10 sm:w-10">
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={logout} className="h-10 w-10 text-gray-600 dark:text-slate-400">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </header>
        <div className="app-content flex-1 overflow-auto overscroll-contain bg-gray-50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:bg-slate-950 sm:p-4 lg:p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

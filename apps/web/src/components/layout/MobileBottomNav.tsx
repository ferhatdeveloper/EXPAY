import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FileBarChart, LayoutDashboard, LogIn, Menu, Receipt, TrendingUp } from 'lucide-react';
import { useAuthStore } from '@/stores/auth-store';
import { useUiStore } from '@/stores/ui-store';
import { canSeeNavItem } from '@/components/layout/nav-config';

const ITEMS: Array<{
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  permission?: string;
  match: (path: string) => boolean;
}> = [
  { to: '/', labelKey: 'mobile.navSummary', icon: LayoutDashboard, match: (p) => p === '/' },
  { to: '/markets', labelKey: 'mobile.navMarkets', icon: TrendingUp, match: (p) => p.startsWith('/markets') },
  {
    to: '/vezne/receipts/create',
    labelKey: 'mobile.navVezne',
    icon: Receipt,
    permission: 'vezne.receipt.create',
    match: (p) => p.startsWith('/vezne') && !p.startsWith('/vezne/gold'),
  },
  {
    to: '/reports/receipt-list',
    labelKey: 'mobile.shortcutReports',
    icon: FileBarChart,
    permission: 'report.receiptList',
    match: (p) => p.startsWith('/reports'),
  },
];

export function MobileBottomNav() {
  const { t } = useTranslation();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const items = user
    ? ITEMS.filter((item) => canSeeNavItem(user, item.permission))
    : [
        { to: '/markets', labelKey: 'mobile.navMarkets', icon: TrendingUp, match: (p: string) => p.startsWith('/markets') },
        { to: '/login', labelKey: 'common.login', icon: LogIn, match: (p: string) => p.startsWith('/login') },
      ];

  return (
    <nav className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 pt-0.5 pb-[max(0.2rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-[#1E293B] dark:bg-[#0B1120]/95">
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.match(location.pathname);
        return (
          <NavLink
            key={item.to}
            to={item.to}
            className={`flex min-h-9 min-w-[3.2rem] flex-col items-center justify-center gap-0 rounded-lg px-1.5 py-0.5 ${
              active ? 'text-amber-600 dark:text-[#F5B041]' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Icon className="h-4 w-4" strokeWidth={active ? 2.2 : 1.75} />
            <span className="text-[10px] font-semibold leading-tight">{t(item.labelKey)}</span>
          </NavLink>
        );
      })}
      {user ? (
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex min-h-9 min-w-[3.2rem] flex-col items-center justify-center gap-0 rounded-lg px-1.5 py-0.5 text-slate-500 dark:text-slate-400"
        >
          <Menu className="h-4 w-4" strokeWidth={1.75} />
          <span className="text-[10px] font-semibold leading-tight">{t('mobile.navMenu')}</span>
        </button>
      ) : null}
    </nav>
  );
}

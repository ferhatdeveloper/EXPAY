import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardList, Coins, FileBarChart, FilePlus2, Package, Scale, Wrench } from 'lucide-react';

const ITEMS = [
  { to: '/vezne/gold', key: 'gold.jumpCounter', title: 'gold.openCounterPage', icon: Coins },
  { to: '/vezne/gold-stock', key: 'gold.jumpStock', title: 'gold.openStockPage', icon: Package },
  { to: '/vezne/gold-purchase', key: 'gold.jumpPurchase', title: 'gold.openPurchaseInvoice', icon: FilePlus2 },
  { to: '/vezne/gold-debts', key: 'gold.jumpCari', title: 'gold.openCariBalances', icon: Scale },
  { to: '/vezne/gold-workshop', key: 'gold.jumpWorkshop', title: 'gold.openWorkshop', icon: Wrench },
  { to: '/vezne/gold-count', key: 'gold.jumpCount', title: 'gold.openCount', icon: ClipboardList },
  { to: '/vezne/gold-reports', key: 'gold.jumpReports', title: 'gold.openReports', icon: FileBarChart },
] as const;

export function GoldJewelerNav({ current }: { current: string }) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t('gold.jewelerNav')}
      className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
    >
      {ITEMS.filter((item) => item.to !== current).map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            title={t(item.title)}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-amber-950/40 sm:min-w-[6.5rem] sm:px-3 sm:text-sm"
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{t(item.key)}</span>
          </Link>
        );
      })}
    </nav>
  );
}

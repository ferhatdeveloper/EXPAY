import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { FilePlus2, Scale } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { GoldJewelerNav } from '@/components/shared/GoldJewelerNav';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { useQuoteCurrency } from '@/hooks/use-quote-currency';
import { formatCash } from '@/lib/format';

type BalRow = {
  customerId: string;
  fullName: string;
  partyType?: string;
  balances: Array<{ currencyCode: string; balance: number }>;
};

type InvoiceRow = {
  id: string;
  invoiceNo: string;
  currencyCode: string;
  unpaidAmount: number | string;
  customerId?: string;
  customer?: { id?: string; fullName?: string | null } | null;
};

export function GoldDebtsPage() {
  const { t } = useTranslation();
  const branchId = useBranchId() ?? '';
  const quoteCurrency = useQuoteCurrency();
  const [search, setSearch] = useState('');

  const balancesQ = useQuery({
    queryKey: ['customer-balances', branchId],
    enabled: Boolean(branchId),
    queryFn: () =>
      api.get('/customers/balances/all', { params: { branchId } }).then((r) => (Array.isArray(r.data) ? r.data : []) as BalRow[]),
  });

  const invoicesQ = useQuery({
    queryKey: ['gold-purchases', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/gold-counter/purchases', { params: { branchId } }).then((r) => r.data as InvoiceRow[]),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr');
    return (balancesQ.data ?? [])
      .filter((row) => (row.partyType || 'CUSTOMER') === 'WHOLESALER')
      .filter((row) => !q || row.fullName.toLocaleLowerCase('tr').includes(q))
      .map((row) => {
        const iqd = row.balances.find((b) => b.currencyCode === 'IQD')?.balance ?? 0;
        const tryBal = row.balances.find((b) => b.currencyCode === 'TRY')?.balance ?? 0;
        const invoices = (invoicesQ.data ?? []).filter(
          (inv) => (inv.customer?.id || inv.customerId) === row.customerId && Number(inv.unpaidAmount) > 0,
        );
        return { ...row, iqd, tryBal, invoices };
      });
  }, [balancesQ.data, invoicesQ.data, search]);

  return (
    <PageShell>
      <PageHeader icon={Scale} title={t('gold.debtsTitle')} description={t('gold.debtsSubtitle')} />
      <GoldJewelerNav current="/vezne/gold-debts" />
      <nav
        aria-label={t('gold.debtsNav')}
        className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:gap-2"
      >
        <Link
          to="/vezne/gold-purchase"
          title={t('gold.openPurchaseInvoice')}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-amber-950/40 sm:min-w-[7.5rem] sm:px-3 sm:text-sm"
        >
          <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('gold.jumpPurchase')}</span>
        </Link>
        <Link
          to="/cari/balances"
          title={t('gold.openCariBalances')}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-slate-800 hover:bg-amber-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-amber-950/40 sm:min-w-[7.5rem] sm:px-3 sm:text-sm"
        >
          <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{t('gold.jumpCari')}</span>
        </Link>
      </nav>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('gold.wholesalerSearch')}
      />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{t('gold.debtsList')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {rows.length === 0 ? (
            <p className="text-sm text-gray-500">{t('gold.noWholesalerDebt')}</p>
          ) : (
            rows.map((row) => (
              <div key={row.customerId} className="space-y-2 rounded-xl border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{row.fullName}</p>
                  <p className="text-xs text-gray-500">{t('cari.partyWholesaler')}</p>
                </div>
                <p className="font-mono text-sm">
                  {formatCash(row.iqd, 'IQD')} · {formatCash(row.tryBal, 'TRY')}
                </p>
                <p className="text-xs text-amber-800 dark:text-amber-200">
                  {t('gold.quoteOutstanding', { currency: quoteCurrency })}:{' '}
                  {formatCash(quoteCurrency === 'TRY' ? row.tryBal : row.iqd, quoteCurrency)}
                </p>
                {row.invoices.length === 0 ? (
                  <p className="text-xs text-gray-500">{t('gold.noOpenInvoice')}</p>
                ) : (
                  <ul className="space-y-1 text-sm">
                    {row.invoices.map((inv) => (
                      <li key={inv.id} className="flex justify-between gap-2">
                        <span className="font-mono">{inv.invoiceNo}</span>
                        <span>
                          {t('gold.unpaidAmount')}: {formatCash(Number(inv.unpaidAmount), inv.currencyCode)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}

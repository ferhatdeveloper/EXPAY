import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  FileText,
  Plus,
  Search,
  Filter,
  Eye,
  Edit,
  CheckCircle2,
  Clock,
  Calendar,
  Building2,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  CircleDollarSign,
  TrendingDown,
  Receipt,
} from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { DataTable, Column } from '@/components/shared/data-table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/stat-card';
import { PageShell } from '@/components/ui/page-shell';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';
import { formatCurrency, currentNumberLocale, formatDate } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useBranchId } from '@/hooks/use-branch-id';

interface Line {
  accountCode: string;
  currencyCode: string;
  debit: number;
  credit: number;
  description?: string;
}
interface FormVals {
  description: string;
  date: string;
  voucherType: 'NORMAL' | 'OPENING' | 'CLOSING';
  lines: Line[];
}

interface Voucher {
  id: string;
  voucherNo: string;
  voucherType: string;
  voucherDate: string;
  description: string;
  totalDebit: string;
  totalCredit: string;
  postedAt: string | null;
  branchId?: string;
  branch?: { code: string; name: string };
  lines: Array<{
    id: string;
    account: { code: string; name: string };
    currencyCode: string;
    debit: string;
    credit: string;
  }>;
}

const TYPE_META: Record<string, { labelKey: string; tone: string; bg: string }> = {
  NORMAL: { labelKey: 'status.normal', tone: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-100 dark:bg-blue-900/40' },
  OPENING: { labelKey: 'muhasebe.voucherOpening', tone: 'text-green-700 dark:text-green-300', bg: 'bg-green-100 dark:bg-green-900/40' },
  CLOSING: { labelKey: 'muhasebe.voucherClosing', tone: 'text-purple-700 dark:text-purple-300', bg: 'bg-purple-100 dark:bg-purple-900/40' },
};

export function VouchersPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const { register, handleSubmit, control, reset } = useForm<FormVals>({
    defaultValues: {
      description: '',
      date: new Date().toISOString().slice(0, 10),
      voucherType: 'NORMAL',
      lines: [
        { accountCode: '', currencyCode: 'IQD', debit: 0, credit: 0 },
        { accountCode: '', currencyCode: 'IQD', debit: 0, credit: 0 },
      ],
    },
  });
  const { fields, remove: removeLine, append } = useFieldArray({
    control,
    name: 'lines',
  });

  const { data: items = [] } = useQuery({
    queryKey: ['vouchers', branchId],
    queryFn: () =>
      api.get('/accounting/vouchers', { params: { branchId } }).then((r) => r.data),
  });

  const create = useMutation({
    mutationFn: (data: unknown) => api.post('/accounting/vouchers', data).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('muhasebe.voucherCreated'));
      queryClient.invalidateQueries({ queryKey: ['vouchers', branchId] });
      setShowForm(false);
      reset();
    },
  });

  const filtered = useMemo(() => {
    const list = items as Voucher[];
    return list.filter((v) => {
      if (typeFilter !== 'ALL' && v.voucherType !== typeFilter) return false;
      if (statusFilter === 'POSTED' && !v.postedAt) return false;
      if (statusFilter === 'DRAFT' && v.postedAt) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!v.voucherNo.toLowerCase().includes(q) && !v.description.toLowerCase().includes(q))
          return false;
      }
      return true;
    });
  }, [items, typeFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const list = items as Voucher[];
    const now = new Date();
    const month = now.getMonth();
    const year = now.getFullYear();
    const total = list.length;
    const thisMonth = list.filter((v) => {
      const d = new Date(v.voucherDate);
      return d.getMonth() === month && d.getFullYear() === year;
    }).length;
    const totalDebit = list.reduce((acc, v) => acc + Number(v.totalDebit ?? 0), 0);
    const totalCredit = list.reduce((acc, v) => acc + Number(v.totalCredit ?? 0), 0);
    return { total, thisMonth, totalDebit, totalCredit };
  }, [items]);

  const columns: Column<Voucher>[] = [
    {
      key: 'no',
      header: t('vezne.receiptNo'),
      render: (v) => (
        <span className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400">
          {v.voucherNo}
        </span>
      ),
    },
    {
      key: 'date',
      header: t('common.date'),
      render: (v) => (
        <span className="font-mono text-xs text-gray-600 dark:text-slate-400">
          {formatDate(v.voucherDate)}
        </span>
      ),
    },
    {
      key: 'type',
      header: t('common.typeLabel'),
      render: (v) => {
        const meta = TYPE_META[v.voucherType];
        return (
          <span
            className={cn(
              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
              meta?.bg,
              meta?.tone,
            )}
          >
            {meta?.labelKey ? t(meta.labelKey) : v.voucherType}
          </span>
        );
      },
    },
    {
      key: 'branch',
      header: t('common.branch'),
      render: (v) =>
        v.branch ? (
          <span className="font-mono text-xs text-gray-700 dark:text-slate-300">{v.branch.code}</span>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        ),
    },
    {
      key: 'desc',
      header: t('common.description'),
      render: (v) => (
        <span className="line-clamp-1 text-sm text-gray-700 dark:text-slate-300">{v.description}</span>
      ),
    },
    {
      key: 'debit',
      header: t('muhasebe.totalDebit'),
      className: 'text-right',
      render: (v) => (
        <span className="font-mono text-sm font-medium text-red-600 dark:text-red-400">
          {formatCurrency(Number(v.totalDebit), CurrencyCode.IQD, 'tr')}
        </span>
      ),
    },
    {
      key: 'credit',
      header: t('muhasebe.totalCredit'),
      className: 'text-right',
      render: (v) => (
        <span className="font-mono text-sm font-medium text-green-600 dark:text-green-400">
          {formatCurrency(Number(v.totalCredit), CurrencyCode.IQD, 'tr')}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (v) =>
        v.postedAt ? (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs dark:bg-green-900/40 dark:text-green-300">
            <CheckCircle2 className="w-3 h-3" />
            {t('muhasebe.postedLabel')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-700 rounded text-xs dark:bg-orange-900/40 dark:text-orange-300">
            <Clock className="w-3 h-3" />
            {t('muhasebe.waitingStatus')}
          </span>
        ),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: () => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200">
            <Eye className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200">
            <Edit className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <PageShell>
      <PageHeader
        icon={FileText}
        title={t('muhasebe.vouchers')}
        description={t('muhasebe.vouchersSubtitle')}
        actions={
          <Button
            onClick={() => setShowForm((v) => !v)}
            className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="mr-2 h-4 w-4" />
            {showForm ? t('common.cancel') : t('vezne.newReceipt')}
          </Button>
        }
      />

      {/* STAT CARDS */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <StatCard title={t('muhasebe.totalVouchers')} value={stats.total.toLocaleString(currentNumberLocale())} icon={<Receipt className="h-5 w-5" />} tone="blue" />
        <StatCard title={t('common.thisMonth')} value={stats.thisMonth.toLocaleString(currentNumberLocale())} icon={<Calendar className="h-5 w-5" />} tone="purple" sublabel={t('muhasebe.monthly')} />
        <StatCard title={t('muhasebe.totalDebit')} value={formatCurrency(stats.totalDebit, CurrencyCode.IQD)} icon={<ArrowUpRight className="h-5 w-5" />} tone="red" />
        <StatCard title={t('muhasebe.totalCredit')} value={formatCurrency(stats.totalCredit, CurrencyCode.IQD)} icon={<ArrowDownRight className="h-5 w-5" />} tone="green" />
      </div>

      {/* FİLTRE BAR + LİSTE */}
      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <FileText className="h-4 w-4 text-blue-600" />
              {t('vezne.receiptList')}
              <Badge variant="outline" className="ml-2 font-mono">
                {filtered.length}
              </Badge>
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <Input
                  placeholder={t('muhasebe.voucherSearch')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 w-56 pl-7 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                />
              </div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-9 px-3 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="ALL">{t('muhasebe.allTypes')}</option>
                <option value="NORMAL">{t('status.normal')}</option>
                <option value="OPENING">{t('muhasebe.voucherOpening')}</option>
                <option value="CLOSING">{t('muhasebe.voucherClosing')}</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 px-3 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="ALL">{t('admin.allStatuses')}</option>
                <option value="POSTED">{t('muhasebe.postedLabel')}</option>
                <option value="DRAFT">{t('muhasebe.waitingStatus')}</option>
              </select>
            </div>
          </div>
        </CardHeader>
        {showForm && (
          <CardContent className="p-4 border-b border-gray-200 dark:border-slate-800 bg-gray-50 dark:bg-slate-900/40">
            <form
              onSubmit={handleSubmit((data) =>
                create.mutate({
                  ...data,
                  branchId,
                  date: new Date(data.date),
                }),
              )}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.date')}</Label>
                  <Input
                    type="date"
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                    {...register('date', { required: true })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.typeLabel')}</Label>
                  <select
                    {...register('voucherType')}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                  >
                    <option value="NORMAL">{t('status.normal')}</option>
                    <option value="OPENING">{t('muhasebe.voucherOpening')}</option>
                    <option value="CLOSING">{t('muhasebe.voucherClosing')}</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.description')}</Label>
                  <Input
                    placeholder={t('muhasebe.voucherDescPlaceholder')}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                    {...register('description', { required: true })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('muhasebe.voucherLines')}</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      append({
                        accountCode: '',
                        currencyCode: 'IQD',
                        debit: 0,
                        credit: 0,
                      })
                    }
                    className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                  >
                    <Plus className="mr-1 h-3 w-3" /> {t('muhasebe.addLine')}
                  </Button>
                </div>
                {fields.map((f, i) => (
                  <div
                    key={f.id}
                    className="grid grid-cols-12 gap-2 rounded-lg border border-gray-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-950"
                  >
                    <Input
                      className="col-span-3 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700"
                      placeholder={t('common.accountCode')}
                      {...register(`lines.${i}.accountCode`, {
                        required: true,
                      })}
                    />
                    <Input
                      className="col-span-2 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700"
                      placeholder={t('muhasebe.fx')}
                      {...register(`lines.${i}.currencyCode`)}
                    />
                    <Input
                      className="col-span-2 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700"
                      type="number"
                      step="any"
                      placeholder={t('common.debit')}
                      {...register(`lines.${i}.debit`, {
                        valueAsNumber: true,
                      })}
                    />
                    <Input
                      className="col-span-2 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700"
                      type="number"
                      step="any"
                      placeholder={t('common.credit')}
                      {...register(`lines.${i}.credit`, {
                        valueAsNumber: true,
                      })}
                    />
                    <Input
                      className="col-span-2 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700"
                      placeholder={t('common.description')}
                      {...register(`lines.${i}.description`)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="col-span-1 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                      onClick={() => removeLine(i)}
                    >
                      {t('common.delete')}
                    </Button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                  className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                >
                  {t('common.cancel')}
                </Button>
                <Button type="submit" disabled={create.isPending} className="bg-blue-600 text-white hover:bg-blue-700 transition-colors">
                  <Plus className="mr-2 h-4 w-4" /> {t('vezne.receiptCreate')}
                </Button>
              </div>
            </form>
          </CardContent>
        )}
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <EmptyState
              title={t('muhasebe.voucherNotFound')}
              description={t('muhasebe.voucherNotFoundDesc')}
              icon={Filter}
            />
          ) : (
            <DataTable columns={columns} data={filtered} rowKey={(v) => v.id} />
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}

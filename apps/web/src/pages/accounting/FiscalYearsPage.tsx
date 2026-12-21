import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  CalendarDays,
  Plus,
  Search,
  CheckCircle2,
  XCircle,
  Calendar,
  FileText,
  Edit,
  Lock,
  Power,
  Building2,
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
import { api } from '@/lib/api';
import { currentNumberLocale, formatDate } from '@/lib/format';

interface FiscalYear {
  id: string;
  year: number;
  startDate: string;
  endDate: string;
  active: boolean;
  closed?: boolean;
  openingVoucherId?: string | null;
  closingVoucherId?: string | null;
  branch?: { code: string; name: string };
}

type FYStatus = 'ACTIVE' | 'OPEN' | 'CLOSED';

function getStatus(fy: FiscalYear): FYStatus {
  if (fy.active) return 'ACTIVE';
  if (fy.closed) return 'CLOSED';
  return 'OPEN';
}

const STATUS_META: Record<FYStatus, { labelKey: string; tone: string; bg: string }> = {
  ACTIVE: {
    labelKey: 'common.active',
    tone: 'text-green-700 dark:text-green-300',
    bg: 'bg-green-100 dark:bg-green-900/40',
  },
  OPEN: {
    labelKey: 'status.open',
    tone: 'text-blue-700 dark:text-blue-300',
    bg: 'bg-blue-100 dark:bg-blue-900/40',
  },
  CLOSED: {
    labelKey: 'muhasebe.closedYear',
    tone: 'text-gray-700 dark:text-slate-300',
    bg: 'bg-gray-100 dark:bg-slate-800',
  },
};

export function FiscalYearsPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');

  const { register, handleSubmit, reset } = useForm<{
    year: number;
    startDate: string;
    endDate: string;
  }>({
    defaultValues: {
      year: new Date().getFullYear() + 1,
      startDate: '',
      endDate: '',
    },
  });

  const { data: items = [] } = useQuery({
    queryKey: ['fiscal-years'],
    queryFn: () => api.get('/accounting/fiscal-years').then((r) => r.data),
  });

  const create = useMutation({
    mutationFn: (data: unknown) => api.post('/accounting/fiscal-years', data).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('muhasebe.fiscalCreated'));
      queryClient.invalidateQueries({ queryKey: ['fiscal-years'] });
      setShowForm(false);
      reset();
    },
  });

  const filtered = useMemo(() => {
    const list = items as FiscalYear[];
    return list.filter((f) => {
      if (search) {
        return String(f.year).includes(search);
      }
      return true;
    });
  }, [items, search]);

  const stats = useMemo(() => {
    const list = items as FiscalYear[];
    return {
      active: list.filter((f) => f.active).length,
      total: list.length,
      open: list.filter((f) => !f.active && !f.closed).length,
      closed: list.filter((f) => f.closed).length,
    };
  }, [items]);

  const columns: Column<FiscalYear>[] = [
    {
      key: 'year',
      header: t('muhasebe.year'),
      render: (f) => (
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 text-xs font-bold text-white">
            {String(f.year).slice(-2)}
          </div>
          <span className="font-mono text-sm font-bold text-gray-900 dark:text-slate-50">
            {f.year}
          </span>
        </div>
      ),
    },
    {
      key: 'start',
      header: t('common.from'),
      render: (f) => (
        <span className="font-mono text-xs text-gray-700 dark:text-slate-300">
          {formatDate(f.startDate)}
        </span>
      ),
    },
    {
      key: 'end',
      header: t('common.to'),
      render: (f) => (
        <span className="font-mono text-xs text-gray-700 dark:text-slate-300">
          {formatDate(f.endDate)}
        </span>
      ),
    },
    {
      key: 'opening',
      header: t('muhasebe.openingVoucher'),
      render: (f) =>
        f.openingVoucherId ? (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs dark:bg-green-900/40 dark:text-green-300">
            <CheckCircle2 className="w-3 h-3" />
            {t('common.exists')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs dark:bg-slate-800 dark:text-slate-400">
            <XCircle className="w-3 h-3" />
            {t('common.missing')}
          </span>
        ),
    },
    {
      key: 'closing',
      header: t('muhasebe.closingVoucher'),
      render: (f) =>
        f.closingVoucherId ? (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs dark:bg-purple-900/40 dark:text-purple-300">
            <CheckCircle2 className="w-3 h-3" />
            {t('common.exists')}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs dark:bg-slate-800 dark:text-slate-400">
            <XCircle className="w-3 h-3" />
            {t('common.missing')}
          </span>
        ),
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (f) => {
        const s = getStatus(f);
        const meta = STATUS_META[s];
        return (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
              meta.bg,
              meta.tone,
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {t(meta.labelKey)}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (f) => (
        <div className="flex items-center justify-end gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200">
            <Edit className="h-4 w-4" />
          </Button>
          {f.active ? (
            <Button variant="outline" size="icon" className="h-8 w-8 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 text-orange-600">
              <Lock className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="outline" size="icon" className="h-8 w-8 bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 text-green-600">
              <Power className="h-4 w-4" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <PageShell>
      <PageHeader
        icon={CalendarDays}
        title={t('muhasebe.fiscalYear')}
        description={t('muhasebe.fiscalSubtitle')}
        actions={
          <Button
            onClick={() => setShowForm((v) => !v)}
            className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="mr-2 h-4 w-4" />
            {showForm ? t('common.cancel') : t('muhasebe.newYear')}
          </Button>
        }
      />

      {/* STAT CARDS */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        <StatCard title={t('common.active')} value={stats.active.toString()} icon={<Calendar className="h-5 w-5" />} tone="green" />
        <StatCard title={t('common.total')} value={stats.total.toLocaleString(currentNumberLocale())} icon={<CalendarDays className="h-5 w-5" />} tone="blue" />
        <StatCard title={t('status.open')} value={stats.open.toString()} icon={<FileText className="h-5 w-5" />} tone="orange" />
        <StatCard title={t('muhasebe.closedYear')} value={stats.closed.toString()} icon={<Lock className="h-5 w-5" />} tone="gray" />
      </div>

      <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
        <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <CalendarDays className="h-4 w-4 text-blue-600" />
              {t('muhasebe.fiscalList')}
              <Badge variant="outline" className="ml-2 font-mono">
                {filtered.length}
              </Badge>
            </CardTitle>
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <Input
                placeholder={t('muhasebe.yearSearch')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-48 pl-7 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              />
            </div>
          </div>
        </CardHeader>
        {showForm && (
          <CardContent className="p-4 border-b border-gray-200 dark:border-slate-800 bg-gray-50 dark:bg-slate-900/40">
            <form
              onSubmit={handleSubmit((data) => create.mutate(data))}
              className="grid grid-cols-1 gap-3 md:grid-cols-3"
            >
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('muhasebe.year')}</Label>
                <Input
                  type="number"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                  {...register('year', { required: true, valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.from')}</Label>
                <Input
                  type="date"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                  {...register('startDate', { required: true })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.to')}</Label>
                <Input
                  type="date"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-gray-50 dark:bg-slate-800 dark:border-slate-700"
                  {...register('endDate', { required: true })}
                />
              </div>
              <div className="md:col-span-3 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                  className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200"
                >
                  {t('common.cancel')}
                </Button>
                <Button type="submit" disabled={create.isPending} className="bg-blue-600 text-white hover:bg-blue-700 transition-colors">
                  <Plus className="mr-2 h-4 w-4" /> {t('muhasebe.createYear')}
                </Button>
              </div>
            </form>
          </CardContent>
        )}
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <EmptyState
              title={t('muhasebe.fiscalNotFound')}
              description={t('muhasebe.fiscalNotFoundDesc')}
              icon={CalendarDays}
            />
          ) : (
            <DataTable columns={columns} data={filtered} rowKey={(f) => f.id} />
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}

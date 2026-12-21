import { useMemo, useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import {
  Users,
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  UserCheck,
  UserX,
  UserPlus,
  Phone,
  Mail,
  Building2,
  FileText,
  Download,
  Printer,
  FileSpreadsheet,
  X,
  Search,
  CheckCircle,
  AlertTriangle,
  FileDown,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { PageHeader } from '@/components/shared/PageHeader';
import { IdCameraScanner } from '@/components/shared/IdCameraScanner';
import { PageShell } from '@/components/ui/page-shell';
import { StatCard } from '@/components/ui/stat-card';
import { EmptyState } from '@/components/ui/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import {  formatCurrency, formatDate, currentNumberLocale  } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { exportToCSV, exportToExcel, printHtml } from '@/components/shared/exporters';
import { useBranchId } from '@/hooks/use-branch-id';

interface Customer {
  id: string;
  code: string;
  fullName: string;
  phone: string | null;
  email?: string | null;
  active: boolean;
  branchId?: string;
  branch?: { code: string; name: string };
  createdAt?: string;
  iqdBalance?: number;
  tryBalance?: number;
  usdBalance?: number;
  country?: string;
  idType?: string;
  idNumber?: string;
  partyType?: string;
}

interface Branch {
  id: string;
  code: string;
  name: string;
}

interface CustomerForm {
  code: string;
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  country?: string;
  idType?: string;
  idNumber?: string;
  partyType?: string;
}

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#ec4899', '#f97316'];

const COUNTRY_OPTIONS = [
  { value: 'IQ', labelKey: 'cari.countryIQ' },
  { value: 'TR', labelKey: 'cari.countryTR' },
  { value: 'KW', labelKey: 'cari.countryKW' },
  { value: 'SA', labelKey: 'cari.countrySA' },
  { value: 'AE', labelKey: 'cari.countryAE' },
  { value: 'JO', labelKey: 'cari.countryJO' },
  { value: 'LB', labelKey: 'cari.countryLB' },
  { value: 'SY', labelKey: 'cari.countrySY' },
  { value: 'OTHER', labelKey: 'cari.countryOther' },
];

const ID_TYPE_OPTIONS = [
  { value: '', labelKey: null },
  { value: 'ID_CARD', labelKey: 'vezne.idTypeIdCard' },
  { value: 'PASSPORT', labelKey: 'vezne.idTypePassport' },
  { value: 'DRIVER_LICENSE', labelKey: 'vezne.idTypeDriverLicense' },
  { value: 'OTHER', labelKey: 'vezne.idTypeOther' },
];

export function CustomersPage() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();
  const queryClient = useQueryClient();

  // ----- State -----
  const [filterBranch, setFilterBranch] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterParty, setFilterParty] = useState<string>('all');

  // Modal state'leri
  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [deleteModal, setDeleteModal] = useState<Customer | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [statementModal, setStatementModal] = useState<Customer | null>(null);

  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () =>
      api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Branch[]),
  });

  const customersQ = useQuery({
    queryKey: ['customers', branchId],
    queryFn: () =>
      api
        .get('/customers', { params: { branchId } })
        .then((r) => (Array.isArray(r.data) ? r.data : []) as Customer[]),
    enabled: !!branchId,
  });

  const { register, handleSubmit, reset, setValue } = useForm<CustomerForm>({
    defaultValues: { code: '', fullName: '', phone: '', email: '', address: '' },
  });

  // Form açıldığında edit moduna göre alanları doldur
  useEffect(() => {
    if (formMode === 'edit' && editingCustomer) {
      setValue('code', editingCustomer.code ?? '');
      setValue('fullName', editingCustomer.fullName ?? '');
      setValue('phone', editingCustomer.phone ?? '');
      setValue('email', editingCustomer.email ?? '');
      setValue('address', (editingCustomer as any).address ?? '');
      setValue('country', editingCustomer.country ?? 'IQ');
      setValue('idType', editingCustomer.idType ?? '');
      setValue('idNumber', editingCustomer.idNumber ?? '');
      setValue('partyType', editingCustomer.partyType ?? 'CUSTOMER');
    } else if (formMode === 'create') {
      reset({ code: '', fullName: '', phone: '', email: '', address: '', partyType: 'CUSTOMER' });
    }
  }, [formMode, editingCustomer, setValue, reset]);

  // ----- Mutations -----
  const create = useMutation({
    mutationFn: (data: CustomerForm) =>
      api.post('/customers', { ...data, branchId }).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('cari.customerCreated'));
      queryClient.invalidateQueries({ queryKey: ['customers', branchId] });
      setFormMode('closed');
      reset({ code: '', fullName: '', phone: '', email: '', address: '' });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('cari.operationFailed')),
  });

  const update = useMutation({
    mutationFn: ({ id, data, reason }: { id: string; data: Partial<CustomerForm>; reason: string }) =>
      api
        .patch(`/customers/${id}`, data, { headers: { 'x-audit-reason': reason } })
        .then((r) => r.data),
    onSuccess: () => {
      toast.success(t('cari.customerUpdated'));
      queryClient.invalidateQueries({ queryKey: ['customers', branchId] });
      setFormMode('closed');
      setEditingCustomer(null);
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('cari.updateFailed')),
  });

  const remove = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api
        .delete(`/customers/${id}`, {
          data: { auditReason: reason },
          headers: { 'x-audit-reason': reason },
        })
        .then((r) => r.data),
    onSuccess: () => {
      toast.success(t('cari.customerDeleted'));
      queryClient.invalidateQueries({ queryKey: ['customers', branchId] });
      setDeleteModal(null);
      setDeleteReason('');
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('cari.deleteFailed')),
  });

  const customers = customersQ.data ?? [];
  const branches = branchesQ.data ?? [];

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      if (filterBranch !== 'all' && c.branchId !== filterBranch) return false;
      if (filterStatus === 'active' && !c.active) return false;
      if (filterStatus === 'passive' && c.active) return false;
      if (filterParty !== 'all' && (c.partyType || 'CUSTOMER') !== filterParty) return false;
      if (search) {
        const s = search.toLowerCase();
        if (
          !c.fullName?.toLowerCase().includes(s) &&
          !c.code?.toLowerCase().includes(s) &&
          !(c.phone ?? '').toLowerCase().includes(s)
        )
          return false;
      }
      return true;
    });
  }, [customers, filterBranch, filterStatus, filterParty, search]);

  const stats = useMemo(() => {
    const total = customers.length;
    const active = customers.filter((c) => c.active).length;
    const passive = total - active;
    const now = new Date();
    const thisMonth = customers.filter((c) => {
      if (!c.createdAt) return false;
      const d = new Date(c.createdAt);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    }).length;
    return { total, active, passive, thisMonth };
  }, [customers]);

  const pieData = useMemo(() => {
    const map = new Map<string, number>();
    customers.forEach((c) => {
      const key = c.branch?.name ?? t('vezne.assigned');
      map.set(key, (map.get(key) ?? 0) + 1);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [customers, t]);

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setFormMode('edit');
  };

  const openCreate = () => {
    setEditingCustomer(null);
    setFormMode('create');
  };

  const closeForm = () => {
    setFormMode('closed');
    setEditingCustomer(null);
    reset({ code: '', fullName: '', phone: '', email: '', address: '' });
  };

  return (
    <PageShell>
      <PageHeader
        title={t('cari.customers')}
        description={t('cari.customersDesc')}
        icon={Users}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => customersQ.refetch()}
              disabled={customersQ.isFetching}
              className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${customersQ.isFetching ? 'animate-spin' : ''}`} />
              {t('common.refresh')}
            </Button>
            <Button
              onClick={openCreate}
              size="sm"
              className="bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              <Plus className="mr-2 h-4 w-4" />
              {t('cari.addCustomer')}
            </Button>
          </div>
        }
      />

      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        <StatCard title={t('common.totalCustomers')} value={stats.total.toString()} icon={<Users className="h-5 w-5" />} tone="blue" />
        <StatCard title={t('common.active')} value={stats.active.toString()} icon={<UserCheck className="h-5 w-5" />} tone="green" />
        <StatCard title={t('common.inactive')} value={stats.passive.toString()} icon={<UserX className="h-5 w-5" />} tone="gray" />
        <StatCard title={t('cari.newThisMonth')} value={stats.thisMonth.toString()} icon={<UserPlus className="h-5 w-5" />} tone="purple" />
      </div>

      {/* Filter Bar + Table Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.branch')}</Label>
                  <select
                    value={filterBranch}
                    onChange={(e) => setFilterBranch(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  >
                    <option value="all">{t('common.allBranches')}</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} - {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.status')}</Label>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  >
                    <option value="all">{t('common.all')}</option>
                    <option value="active">{t('common.active')}</option>
                    <option value="passive">{t('common.inactive')}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.partyType')}</Label>
                  <select
                    value={filterParty}
                    onChange={(e) => setFilterParty(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                  >
                    <option value="all">{t('common.all')}</option>
                    <option value="CUSTOMER">{t('cari.partyCustomer')}</option>
                    <option value="WHOLESALER">{t('cari.partyWholesaler')}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.searchLabel')}</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                    <Input
                      placeholder={t('cari.searchCodeNamePhone')}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-9 px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Data Table */}
          <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
            <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
              <CardTitle className="flex items-center justify-between text-base text-gray-900 dark:text-slate-50">
                <span className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  {t('cari.customerList')}
                </span>
                <Badge variant="outline" className="font-mono">
                  {filtered.length} / {customers.length}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {customersQ.isLoading ? (
                <div className="p-8 text-center text-sm text-gray-500">{t('common.loading')}</div>
              ) : filtered.length === 0 ? (
                <EmptyState title={t('vezne.noCustomerFound')} description={t('cari.noCustomerDesc')} icon={Users} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200 dark:bg-slate-900/40 dark:border-slate-800">
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.code')}</th>
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.customer')}</th>
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('cari.partyType')}</th>
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.phone')}</th>
                        <th className="px-4 py-3 text-left text-xs text-gray-600 dark:text-slate-400">{t('common.country')}</th>
                        <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('cari.iqdBalance')}</th>
                        <th className="px-4 py-3 text-center text-xs text-gray-600 dark:text-slate-400">{t('common.status')}</th>
                        <th className="px-4 py-3 text-right text-xs text-gray-600 dark:text-slate-400">{t('common.action')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((c) => (
                        <tr
                          key={c.id}
                          className="border-b border-gray-100 dark:border-slate-800 hover:bg-gray-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3 font-mono text-sm font-medium text-gray-900 dark:text-slate-50">
                            {c.code}
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-sm font-medium text-gray-900 dark:text-slate-50">{c.fullName}</div>
                            {c.idType && c.idNumber && (
                              <div className="text-[10px] font-mono text-gray-500 dark:text-slate-400">
                                {c.idType}: {c.idNumber}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-700 dark:text-slate-300">
                            {c.partyType === 'WHOLESALER' ? t('cari.partyWholesaler') : t('cari.partyCustomer')}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1 text-xs text-gray-700 dark:text-slate-300">
                              <Phone className="h-3 w-3" />
                              {c.phone ?? '-'}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-700 dark:text-slate-300">
                            {c.country ?? '-'}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono text-sm font-semibold ${
                              (c.iqdBalance ?? 0) >= 0
                                ? 'text-green-600 dark:text-green-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {formatCurrency(c.iqdBalance ?? c.tryBalance ?? 0, CurrencyCode.IQD)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {c.active ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded text-xs dark:bg-green-900/40 dark:text-green-300">
                                <CheckCircle2 className="w-3 h-3" />
                                {t('common.active')}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs dark:bg-slate-800 dark:text-slate-400">
                                <XCircle className="w-3 h-3" />
                                {t('common.inactive')}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setStatementModal(c)}
                                title={t('cari.createStatement')}
                                className="bg-blue-50 text-blue-700 hover:bg-blue-100 border-blue-200 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200 dark:hover:bg-blue-900/50"
                              >
                                <FileText className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openEdit(c)}
                                title={t('common.edit')}
                                className="bg-gray-100 text-gray-700 hover:bg-gray-200 border-gray-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setDeleteModal(c);
                                  setDeleteReason('');
                                }}
                                disabled={remove.isPending}
                                title={t('common.delete')}
                                className="bg-red-50 text-red-600 hover:bg-red-100 border-red-200 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-900/50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Pie Chart — Şube Segment Dağılımı */}
        <Card className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-lg shadow-sm">
          <CardHeader className="p-4 border-b border-gray-200 dark:border-slate-800">
            <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
              <Building2 className="h-5 w-5 text-blue-600" />
              {t('cari.customerSegment')}
            </CardTitle>
            <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">{t('cari.byBranchDistribution')}</p>
          </CardHeader>
          <CardContent className="p-4">
            <div className="h-72">
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={3}>
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--popover))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 8,
                      }}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState title={t('common.noData')} description={t('cari.chartEmptyDesc')} />
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ============ MODAL: Yeni / Düzenle Müşteri ============ */}
      {formMode !== 'closed' && (
        <ModalShell onClose={closeForm}>
          <form
            onSubmit={handleSubmit((data) => {
              if (formMode === 'edit' && editingCustomer) {
                const reason = window.prompt(
                  t('cari.editReasonPrompt', { name: editingCustomer.fullName }),
                );
                if (!reason || reason.trim().length < 3) {
                  toast.error(t('cari.reasonMinChars'));
                  return;
                }
                update.mutate({ id: editingCustomer.id, data, reason: reason.trim() });
              } else {
                create.mutate(data);
              }
            })}
            className="grid grid-cols-1 gap-3 md:grid-cols-2"
          >
            <div className="md:col-span-2 flex items-center gap-2 border-b border-gray-200 dark:border-slate-800 pb-3 mb-1">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/40">
                {formMode === 'edit' ? <Pencil className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              </div>
              <div>
                <h2 className="text-base font-semibold text-gray-900 dark:text-slate-50">
                  {formMode === 'edit' ? t('cari.editCustomer') : t('cari.addCustomer')}
                </h2>
                {formMode === 'edit' && editingCustomer && (
                  <p className="text-xs text-gray-500 dark:text-slate-400">{editingCustomer.code} · {editingCustomer.fullName}</p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.customerCode')} *</Label>
              <Input
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                placeholder={t('cari.codePlaceholder')}
                disabled={formMode === 'edit'}
                {...register('code', { required: true })}
              />
              {formMode === 'edit' && (
                <p className="text-[10px] text-gray-400">{t('cari.codeImmutable')}</p>
              )}
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.customerFullName')} *</Label>
              <Input
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                placeholder={t('cari.fullNamePlaceholder')}
                {...register('fullName', { required: true })}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.phone')}</Label>
              <Input
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                placeholder="+964 ..."
                {...register('phone')}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.email')}</Label>
              <Input
                type="email"
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                placeholder={t('cari.emailPlaceholder')}
                {...register('email')}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.partyType')}</Label>
              <select
                {...register('partyType')}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                <option value="CUSTOMER">{t('cari.partyCustomer')}</option>
                <option value="WHOLESALER">{t('cari.partyWholesaler')}</option>
              </select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.country')}</Label>
              <select
                {...register('country')}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                {COUNTRY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {t(o.labelKey)}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <IdCameraScanner
                onResult={(result) => {
                  if (result.idType) setValue('idType', result.idType);
                  if (result.idNumber) setValue('idNumber', result.idNumber);
                  if (result.fullName) setValue('fullName', result.fullName);
                  if (result.phone) setValue('phone', result.phone);
                }}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('vezne.idType')}</Label>
              <select
                {...register('idType')}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
              >
                {ID_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.labelKey ? t(o.labelKey) : '—'}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 md:col-span-2">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.idNumber')}</Label>
              <Input
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900 font-mono"
                placeholder="A12345678"
                {...register('idNumber')}
              />
            </div>

            <div className="space-y-1 md:col-span-2">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.address')}</Label>
              <Input
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all hover:bg-white dark:bg-slate-800 dark:border-slate-700 dark:hover:bg-slate-900"
                placeholder={t('common.address')}
                {...register('address')}
              />
            </div>

            <div className="md:col-span-2 flex gap-2 pt-2 border-t border-gray-200 dark:border-slate-800 mt-1">
              <Button type="button" variant="outline" className="flex-1" onClick={closeForm}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={create.isPending || update.isPending}
                className="flex-1 bg-blue-600 text-white hover:bg-blue-700"
              >
                {create.isPending || update.isPending
                  ? t('common.saving')
                  : formMode === 'edit'
                    ? t('common.update')
                    : t('common.save')}
              </Button>
            </div>
          </form>
        </ModalShell>
      )}

      {/* ============ MODAL: Silme Onayı ============ */}
      {deleteModal && (
        <ModalShell onClose={() => setDeleteModal(null)} width="max-w-md">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/40">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h2 className="text-base font-semibold text-gray-900 dark:text-slate-50">{t('cari.deleteCustomer')}</h2>
                <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
                  <strong>{deleteModal.fullName}</strong> {t('cari.deleteConfirm', { code: deleteModal.code })}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-gray-600 dark:text-slate-400">{t('cari.deleteReason')} *</Label>
              <Input
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder={t('cari.deleteReasonPlaceholder')}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
              <p className="text-[10px] text-gray-400">
                {t('cari.deleteReasonAudit')}
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setDeleteModal(null);
                  setDeleteReason('');
                }}
              >
                {t('common.no_cancel')}
              </Button>
              <Button
                className="flex-1 bg-red-600 text-white hover:bg-red-700"
                disabled={remove.isPending || deleteReason.trim().length < 3}
                onClick={() => remove.mutate({ id: deleteModal.id, reason: deleteReason.trim() })}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                {remove.isPending ? t('common.deleting') : t('common.delete')}
              </Button>
            </div>
          </div>
        </ModalShell>
      )}

      {/* ============ MODAL: Ekstre Oluşturma ============ */}
      {statementModal && (
        <StatementModal
          customer={statementModal}
          onClose={() => setStatementModal(null)}
        />
      )}
    </PageShell>
  );
}

// ============ ModalShell — Yeniden kullanılabilir modal wrapper ============
function ModalShell({
  children,
  onClose,
  width = 'max-w-2xl',
}: {
  children: React.ReactNode;
  onClose: () => void;
  width?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm animate-in fade-in sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${width} max-h-[92dvh] overflow-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl dark:bg-slate-900 sm:rounded-xl sm:pb-0`}>
        <div className="flex items-center justify-between border-b border-gray-200 p-4 dark:border-slate-800">
          <div className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

// ============ StatementModal — Müşteri Ekstresi ============
function StatementModal({ customer, onClose }: { customer: Customer; onClose: () => void }) {
  const { t } = useTranslation();
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(monthAgo);
  const [endDate, setEndDate] = useState(today);
  const [currency, setCurrency] = useState<string>('ALL');

  const { data: movements = [], isLoading } = useQuery({
    queryKey: ['statement', customer.id, startDate, endDate, currency],
    queryFn: () =>
      api
        .get('/customers/movements/list', {
          params: {
            branchId: customer.branchId,
            customerId: customer.id,
            startDate: startDate ? new Date(startDate).toISOString() : undefined,
            endDate: endDate ? new Date(`${endDate}T23:59:59`).toISOString() : undefined,
          },
        })
        .then((r) => (Array.isArray(r.data) ? r.data : []) as any[]),
  });

  const filteredMovements = useMemo(() => {
    if (currency === 'ALL') return movements;
    return movements.filter((m) => m.currencyCode === currency);
  }, [movements, currency]);

  const summary = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;
    const byCurrency: Record<string, { debit: number; credit: number; net: number }> = {};
    filteredMovements.forEach((m) => {
      const amt = Number(m.amount) || 0;
      const cc = m.currencyCode || 'IQD';
      if (!byCurrency[cc]) byCurrency[cc] = { debit: 0, credit: 0, net: 0 };
      if (m.direction === 'DEBIT') {
        totalDebit += amt;
        byCurrency[cc].debit += amt;
      } else {
        totalCredit += amt;
        byCurrency[cc].credit += amt;
      }
      byCurrency[cc].net = byCurrency[cc].credit - byCurrency[cc].debit;
    });
    return { totalDebit, totalCredit, net: totalCredit - totalDebit, count: filteredMovements.length, byCurrency };
  }, [filteredMovements]);

  const currencyOptions = useMemo(() => {
    const set = new Set<string>(movements.map((m: any) => m.currencyCode).filter(Boolean));
    return ['ALL', ...Array.from(set).sort()];
  }, [movements]);

  const handlePrint = () => {
    const rows = filteredMovements
      .map(
        (m: any) =>
          `<tr>
            <td>${formatDate(m.movementDate)}</td>
            <td>${m.direction === 'DEBIT' ? t('common.debit') : t('common.credit')}</td>
            <td>${m.currencyCode}</td>
            <td style="text-align:right;">${Number(m.amount).toFixed(2)}</td>
            <td>${m.description ?? '-'}</td>
          </tr>`,
      )
      .join('');
    const summaryRows = Object.entries(summary.byCurrency)
      .map(
        ([cc, v]) =>
          `<tr>
            <td><strong>${cc}</strong></td>
            <td style="text-align:right;">${v.debit.toFixed(2)}</td>
            <td style="text-align:right;">${v.credit.toFixed(2)}</td>
            <td style="text-align:right;color:${v.net >= 0 ? 'green' : 'red'};"><strong>${v.net.toFixed(2)}</strong></td>
          </tr>`,
      )
      .join('');
    const html = `
      <h2>${t('cari.customerStatement')}</h2>
      <p><strong>${customer.fullName}</strong> (${customer.code}) — ${customer.phone ?? '-'}</p>
      <p>${t('cari.statementDateRange', { start: startDate, end: endDate, count: filteredMovements.length })}</p>
      <h3>${t('cari.statementSummary')}</h3>
      <table border="1" cellpadding="6" cellspacing="0">
        <thead><tr><th>${t('cari.currencyAbbr')}</th><th>${t('common.debit')}</th><th>${t('common.credit')}</th><th>${t('common.net')}</th></tr></thead>
        <tbody>${summaryRows || `<tr><td colspan="4" style="text-align:center;">${t('common.noData')}</td></tr>`}</tbody>
      </table>
      <h3>${t('cari.statementMovements')}</h3>
      <table border="1" cellpadding="6" cellspacing="0">
        <thead><tr><th>${t('common.date')}</th><th>${t('common.type')}</th><th>${t('cari.currencyAbbr')}</th><th>${t('common.amount')}</th><th>${t('common.description')}</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="5" style="text-align:center;">${t('common.noRecords')}</td></tr>`}</tbody>
      </table>
    `;
    printHtml(t('cari.statementPrintTitle', { code: customer.code }), html);
  };

  const handleExportCSV = () => {
    exportToCSV(`${t('cari.statementFilePrefix')}-${customer.code}-${startDate}_${endDate}` as any, filteredMovements as any);
  };

  const handleExportExcel = () => {
    exportToExcel(`${t('cari.statementFilePrefix')}-${customer.code}-${startDate}_${endDate}` as any, filteredMovements as any, [
      { key: 'movementDate', header: t('common.date') },
      { key: 'direction', header: t('common.type') },
      { key: 'currencyCode', header: t('common.currency') },
      { key: 'amount', header: t('common.amount') },
      { key: 'description', header: t('common.description') },
    ] as any);
  };

  return (
    <ModalShell onClose={onClose} width="max-w-4xl">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-gray-200 pb-3 dark:border-slate-800">
          <div className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/40">
            <FileText className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-base font-semibold text-gray-900 dark:text-slate-50">{t('cari.customerStatement')}</h2>
            <p className="text-xs text-gray-500 dark:text-slate-400">
              <strong>{customer.fullName}</strong> ({customer.code}) · {customer.phone ?? '-'}
            </p>
          </div>
        </div>

        {/* Filtreler */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
          <div className="space-y-1">
            <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.from')}</Label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="bg-white dark:bg-slate-900"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.to')}</Label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="bg-white dark:bg-slate-900"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-gray-600 dark:text-slate-400">{t('common.currency')}</Label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-slate-900 dark:border-slate-700"
            >
              {currencyOptions.map((c) => (
                <option key={c} value={c}>
                  {c === 'ALL' ? t('common.all') : c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStartDate(monthAgo);
                setEndDate(today);
                setCurrency('ALL');
              }}
              className="flex-1"
            >
              {t('teknik.reset')}
            </Button>
          </div>
        </div>

        {/* Özet Kartları */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-lg border border-gray-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-[10px] uppercase tracking-wider text-gray-500 dark:text-slate-400">{t('kasa.movement')}</p>
            <p className="mt-1 text-xl font-bold text-gray-900 dark:text-slate-50">{summary.count}</p>
          </div>
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-900/40 dark:bg-red-950/30">
            <p className="text-[10px] uppercase tracking-wider text-red-600 dark:text-red-300">{t('cari.totalDebit')}</p>
            <p className="mt-1 text-xl font-bold text-red-700 dark:text-red-300">
              {summary.totalDebit.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="rounded-lg border border-green-200 bg-green-50 p-3 dark:border-green-900/40 dark:bg-green-950/30">
            <p className="text-[10px] uppercase tracking-wider text-green-600 dark:text-green-300">{t('cari.totalCredit')}</p>
            <p className="mt-1 text-xl font-bold text-green-700 dark:text-green-300">
              {summary.totalCredit.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })}
            </p>
          </div>
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 dark:border-blue-900/40 dark:bg-blue-950/30">
            <p className="text-[10px] uppercase tracking-wider text-blue-600 dark:text-blue-300">{t('cari.netFiltered')}</p>
            <p className={`mt-1 text-xl font-bold ${summary.net >= 0 ? 'text-green-700' : 'text-red-700'}`}>
              {summary.net.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })}
            </p>
          </div>
        </div>

        {/* Para birimi bazlı özet */}
        {Object.keys(summary.byCurrency).length > 1 && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-slate-800 dark:bg-slate-800/30">
            <p className="mb-2 text-xs font-semibold text-gray-700 dark:text-slate-300">{t('cari.netByCurrency')}</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(summary.byCurrency).map(([cc, v]) => (
                <span
                  key={cc}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-mono font-semibold ${
                    v.net >= 0
                      ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
                      : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                  }`}
                >
                  {cc}: {v.net.toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Hareket Tablosu */}
        <div className="max-h-72 overflow-auto rounded-lg border border-gray-200 dark:border-slate-800">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-gray-500">{t('common.loading')}</div>
          ) : filteredMovements.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-400">{t('cari.noMovementsInRange')}</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-gray-100 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left text-xs text-gray-600 dark:text-slate-300">{t('common.date')}</th>
                  <th className="px-3 py-2 text-left text-xs text-gray-600 dark:text-slate-300">{t('common.type')}</th>
                  <th className="px-3 py-2 text-left text-xs text-gray-600 dark:text-slate-300">{t('cari.currencyAbbr')}</th>
                  <th className="px-3 py-2 text-right text-xs text-gray-600 dark:text-slate-300">{t('common.amount')}</th>
                  <th className="px-3 py-2 text-left text-xs text-gray-600 dark:text-slate-300">{t('common.description')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.map((m: any) => (
                  <tr key={m.id} className="border-t border-gray-100 dark:border-slate-800">
                    <td className="px-3 py-2 text-gray-700 dark:text-slate-300">{formatDate(m.movementDate)}</td>
                    <td className="px-3 py-2">
                      {m.direction === 'DEBIT' ? (
                        <span className="text-xs font-semibold text-red-600">{t('common.debit')}</span>
                      ) : (
                        <span className="text-xs font-semibold text-green-600">{t('common.credit')}</span>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{m.currencyCode}</td>
                    <td
                      className={`px-3 py-2 text-right font-mono font-semibold ${
                        m.direction === 'DEBIT' ? 'text-red-600' : 'text-green-600'
                      }`}
                    >
                      {Number(m.amount).toLocaleString(currentNumberLocale(), { maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600 dark:text-slate-400">{m.description ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Export Butonları */}
        <div className="flex flex-wrap gap-2 border-t border-gray-200 pt-3 dark:border-slate-800">
          <Button variant="outline" size="sm" onClick={handleExportCSV} disabled={!filteredMovements.length}>
            <FileDown className="mr-2 h-4 w-4" />
            CSV
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={!filteredMovements.length}>
            <FileSpreadsheet className="mr-2 h-4 w-4" />
            Excel
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint} disabled={!filteredMovements.length}>
            <Printer className="mr-2 h-4 w-4" />
            {t('cari.printPdf')}
          </Button>
          <div className="flex-1" />
          <Button variant="outline" size="sm" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button
            size="sm"
            className="bg-blue-600 text-white hover:bg-blue-700"
            onClick={() => {
              if (!filteredMovements.length) {
                toast.error(t('cari.nothingToDownload'));
                return;
              }
              handleExportExcel();
              toast.success(t('cari.statementDownloaded', { count: filteredMovements.length }));
            }}
            disabled={!filteredMovements.length}
          >
            <Download className="mr-2 h-4 w-4" />
            {t('cari.quickExcelDownload')}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}

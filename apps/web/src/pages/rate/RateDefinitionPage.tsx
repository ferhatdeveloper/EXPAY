import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  Settings,
  Globe,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  Edit,
  Plus,
  Trash2,
  Power,
  AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StatCard } from '@/components/ui/stat-card';
import { Modal } from '@/components/ui/modal';
import { api } from '@/lib/api';
import { CURRENCY_META, CurrencyCode } from '@doviz/shared';

interface CurrencyRow {
  code: string;
  name: string;
  symbol: string;
  decimalDigits: number;
  buySpread: string;
  sellSpread: string;
  active: boolean;
}

interface FormVals {
  code: string;
  name: string;
  symbol: string;
  decimalDigits: number;
  buySpread: string;
  sellSpread: string;
  active: boolean;
}

const EMPTY_FORM: FormVals = {
  code: '',
  name: '',
  symbol: '',
  decimalDigits: 4,
  buySpread: '0.5',
  sellSpread: '0.5',
  active: true,
};

export function RateDefinitionPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<CurrencyRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [softDeleting, setSoftDeleting] = useState<CurrencyRow | null>(null);
  const [hardDeleting, setHardDeleting] = useState<CurrencyRow | null>(null);
  const [reason, setReason] = useState('');
  const [showInactive, setShowInactive] = useState(true);

  const { data: items = [] } = useQuery({
    queryKey: ['currencies'],
    queryFn: () => api.get('/currencies').then((r) => r.data as CurrencyRow[]),
  });

  const visible = useMemo(
    () => (showInactive ? items : items.filter((c) => c.active)),
    [items, showInactive],
  );

  const createMutation = useMutation({
    mutationFn: (data: FormVals) => api.post('/currencies', data).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['currencies'] });
      toast.success(t('rate.currencyAdded'));
      setCreating(false);
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('rate.addFailed')),
  });

  const updateMutation = useMutation({
    mutationFn: ({ code, data }: { code: string; data: Partial<FormVals> }) =>
      api.patch(`/currencies/${code}`, data).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['currencies'] });
      toast.success(t('common.updated'));
      setEditing(null);
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('rate.updateFailed')),
  });

  const softDeleteMutation = useMutation({
    mutationFn: ({ code, reason }: { code: string; reason: string }) =>
      api
        .delete(`/currencies/${code}`, {
          data: { auditReason: reason },
          headers: { 'x-audit-reason': reason },
        })
        .then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['currencies'] });
      toast.success(t('rate.deactivated'));
      setSoftDeleting(null);
      setReason('');
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('rate.deactivateFailed')),
  });

  const reactivateMutation = useMutation({
    mutationFn: (code: string) =>
      api.post(`/currencies/${code}/reactivate`).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['currencies'] });
      toast.success(t('rate.reactivated'));
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('rate.activateFailed')),
  });

  const hardDeleteMutation = useMutation({
    mutationFn: ({ code, reason }: { code: string; reason: string }) =>
      api
        .delete(`/currencies/${code}/hard`, {
          data: { auditReason: reason },
          headers: { 'x-audit-reason': reason },
        })
        .then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['currencies'] });
      toast.success(t('rate.hardDeleted'));
      setHardDeleting(null);
      setReason('');
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e?.response?.data?.message ?? t('rate.deleteFailed')),
  });

  const stats = useMemo(() => {
    const total = items.length;
    const active = items.filter((c) => c.active).length;
    const avgBuy = total > 0 ? items.reduce((acc, c) => acc + Number(c.buySpread), 0) / total : 0;
    const avgSell = total > 0 ? items.reduce((acc, c) => acc + Number(c.sellSpread), 0) / total : 0;
    return { total, active, avgBuy, avgSell };
  }, [items]);

  return (
    <div className="-mx-3 -my-3 min-h-[calc(100dvh-3.5rem)] bg-gray-50 dark:bg-slate-950 sm:-mx-4 sm:-my-4 lg:-mx-6 lg:-my-6">
      <div className="border-b bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="px-3 py-3 sm:px-6 sm:py-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">
                <Settings className="h-6 w-6 text-blue-600" />
                {t('rate.definition')}
              </h1>
              <p className="mt-1 text-sm text-gray-600 dark:text-slate-400">
                {t('rate.definitionDesc')}
              </p>
            </div>
            <Button
              onClick={() => setCreating(true)}
              className="h-10 w-full shrink-0 bg-blue-600 text-white shadow-premium hover:bg-blue-700 sm:w-auto"
            >
              <Plus className="mr-2 h-4 w-4" />
              {t('rate.addNewCurrency')}
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-3 sm:space-y-6 sm:p-4 lg:p-6">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-2 lg:grid-cols-4 lg:gap-4">
          <StatCard
            title={t('rate.totalFx')}
            value={String(stats.total)}
            icon={<Globe className="h-5 w-5" />}
            tone="blue"
            sublabel={t('rate.allDefined')}
          />
          <StatCard
            title={t('common.active')}
            value={String(stats.active)}
            icon={<CheckCircle2 className="h-5 w-5" />}
            tone="emerald"
            sublabel={t('rate.passiveCount', { count: stats.total - stats.active })}
            progress={stats.total > 0 ? (stats.active / stats.total) * 100 : 0}
          />
          <StatCard
            title={t('rate.avgBuySpread')}
            value={`%${stats.avgBuy.toFixed(3)}`}
            icon={<TrendingDown className="h-5 w-5" />}
            tone="amber"
          />
          <StatCard
            title={t('rate.avgSellSpread')}
            value={`%${stats.avgSell.toFixed(3)}`}
            icon={<TrendingUp className="h-5 w-5" />}
            tone="rose"
          />
        </div>

        <Card className="rounded-lg border border-gray-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="border-b border-gray-200 p-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base text-gray-900 dark:text-slate-50">
                <Settings className="h-5 w-5 text-blue-600" />
                {t('rate.definition')}
              </CardTitle>
              <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                  className="rounded"
                />
                {t('rate.showInactive')}
              </label>
            </div>
            <CardDescription className="text-gray-600 dark:text-slate-400">
              {t('rate.fxListedCount', { count: visible.length })}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 dark:border-slate-800 dark:bg-slate-900">
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">{t('common.code')}</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">{t('common.name')}</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">{t('common.symbol')}</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('rate.decimals')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('rate.buySpread')}
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('rate.sellSpread')}
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('common.status')}
                    </th>
                    <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 dark:text-slate-400">
                      {t('common.action')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-12 text-center text-sm text-gray-400"
                      >
                        {t('rate.noFxDefined')}
                      </td>
                    </tr>
                  ) : (
                    visible.map((r) => (
                      <tr
                        key={r.code}
                        className={`border-b border-gray-100 transition-colors hover:bg-gray-50 dark:border-slate-800 dark:hover:bg-slate-800/40 ${
                          !r.active ? 'opacity-60' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gradient-to-br from-blue-500 to-blue-600 text-xs font-bold text-white">
                              {r.code.slice(0, 3)}
                            </div>
                            <span className="font-mono font-semibold">{r.code}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-gray-900 dark:text-slate-100">
                          {r.name}
                        </td>
                        <td className="px-4 py-3 font-mono text-gray-600 dark:text-slate-400">
                          {r.symbol}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline" className="font-mono">
                            {r.decimalDigits}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-emerald-600">
                          %{Number(r.buySpread).toFixed(4)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium text-rose-600">
                          %{Number(r.sellSpread).toFixed(4)}
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={r.active ? 'success' : 'outline'}
                            className={r.active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : ''}
                          >
                            {r.active ? t('common.active') : t('common.inactive')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setEditing(r)}
                              title={t('common.edit')}
                            >
                              <Edit className="h-3 w-3" />
                            </Button>
                            {r.active ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setSoftDeleting(r)}
                                className="text-orange-600 hover:bg-orange-50 dark:text-orange-300 dark:hover:bg-orange-950/40"
                                title={t('rate.deactivate')}
                              >
                                <Power className="h-3 w-3" />
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => reactivateMutation.mutate(r.code)}
                                className="text-emerald-600 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
                                title={t('rate.activate')}
                                disabled={reactivateMutation.isPending}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setHardDeleting(r)}
                              className="text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
                              title={t('rate.hardDelete')}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* CREATE Modal */}
      <CurrencyFormModal
        open={creating}
        available={Object.values(CURRENCY_META).filter(
          (m) => !items.find((i) => i.code === m.code),
        )}
        onClose={() => setCreating(false)}
        onSubmit={(data) => createMutation.mutate(data)}
        submitting={createMutation.isPending}
      />

      {/* EDIT Modal */}
      <CurrencyFormModal
        open={editing !== null}
        editMode
        initial={editing ?? undefined}
        available={Object.values(CURRENCY_META)}
        onClose={() => setEditing(null)}
        onSubmit={(data) => editing && updateMutation.mutate({ code: editing.code, data })}
        submitting={updateMutation.isPending}
      />

      {/* Soft Delete Confirm */}
      <ConfirmModal
        open={softDeleting !== null}
        title={t('rate.deactivateTitle')}
        description={
          softDeleting
            ? t('rate.deactivateDesc', { code: softDeleting.code, name: softDeleting.name })
            : ''
        }
        reason={reason}
        onReasonChange={setReason}
        requireReason
        confirmLabel={t('rate.deactivate')}
        confirmTone="orange"
        icon={<Power className="h-5 w-5 text-orange-600" />}
        submitting={softDeleteMutation.isPending}
        onConfirm={() =>
          softDeleting &&
          softDeleteMutation.mutate({ code: softDeleting.code, reason })
        }
        onClose={() => {
          setSoftDeleting(null);
          setReason('');
        }}
      />

      {/* Hard Delete Confirm */}
      <ConfirmModal
        open={hardDeleting !== null}
        title={t('rate.hardDeleteTitle')}
        description={
          hardDeleting
            ? t('rate.hardDeleteDesc', { code: hardDeleting.code })
            : ''
        }
        reason={reason}
        onReasonChange={setReason}
        requireReason
        confirmLabel={t('rate.hardDeleteConfirm')}
        confirmTone="red"
        icon={<AlertTriangle className="h-5 w-5 text-red-600" />}
        submitting={hardDeleteMutation.isPending}
        onConfirm={() =>
          hardDeleting &&
          hardDeleteMutation.mutate({ code: hardDeleting.code, reason })
        }
        onClose={() => {
          setHardDeleting(null);
          setReason('');
        }}
      />
    </div>
  );
}

// =========================================================================
// CurrencyFormModal
// =========================================================================
interface CurrencyFormModalProps {
  open: boolean;
  initial?: CurrencyRow;
  available: { code: CurrencyCode; name: string; symbol: string; decimalDigits: number }[];
  editMode?: boolean;
  onClose: () => void;
  onSubmit: (data: FormVals) => void;
  submitting: boolean;
}

function CurrencyFormModal({
  open,
  initial,
  available,
  editMode = false,
  onClose,
  onSubmit,
  submitting,
}: CurrencyFormModalProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState<FormVals>(EMPTY_FORM);

  // Reset form when modal toggles or initial changes
  useMemo(() => {
    if (!open) return;
    if (initial) {
      setForm({
        code: initial.code,
        name: initial.name,
        symbol: initial.symbol,
        decimalDigits: initial.decimalDigits,
        buySpread: initial.buySpread,
        sellSpread: initial.sellSpread,
        active: initial.active,
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, initial]);

  function pickPreset(p: { code: string; name: string; symbol: string; decimalDigits: number }) {
    setForm((f) => ({
      ...f,
      code: p.code,
      name: p.name,
      symbol: p.symbol,
      decimalDigits: p.decimalDigits,
    }));
  }

  function handleSubmit() {
    if (!form.code || !form.name || !form.symbol) {
      toast.error(t('rate.requiredFields'));
      return;
    }
    onSubmit({
      ...form,
      code: form.code.toUpperCase(),
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editMode ? t('rate.editCurrency') : t('rate.newCurrency')}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={submitting}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {submitting ? t('common.saving') : editMode ? t('common.update') : t('common.add')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {!editMode && (
          <div>
            <label className="mb-2 block text-xs font-medium text-gray-600 dark:text-slate-400 dark:text-slate-400">
              {t('rate.pickFromList')}
            </label>
            <div className="grid max-h-32 grid-cols-3 gap-1 overflow-y-auto rounded-lg border border-gray-200 bg-gray-50 p-2 dark:border-slate-700 dark:bg-slate-800">
              {available.length === 0 ? (
                <p className="col-span-3 p-2 text-center text-xs text-gray-400">
                  {t('rate.allAlreadyAdded')}
                </p>
              ) : (
                available.map((p) => (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => pickPreset(p)}
                    className="flex items-center justify-between rounded px-2 py-1.5 text-xs hover:bg-white dark:hover:bg-slate-700"
                  >
                    <span className="font-bold">{p.code}</span>
                    <span className="ml-1 truncate text-gray-500">{p.symbol}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-slate-400">{t('common.code')}</label>
            <input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
              disabled={editMode}
              maxLength={3}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-sm disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              placeholder="USD"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-slate-400">{t('common.symbol')}</label>
            <input
              value={form.symbol}
              onChange={(e) => setForm({ ...form, symbol: e.target.value })}
              maxLength={8}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              placeholder="$"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-slate-400">{t('common.name')}</label>
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder={t('rate.usdNameExample')}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-slate-400">{t('rate.decimals')}</label>
            <input
              type="number"
              min={0}
              max={8}
              value={form.decimalDigits}
              onChange={(e) =>
                setForm({ ...form, decimalDigits: Number(e.target.value) || 0 })
              }
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-slate-400">{t('rate.buySpreadPct')}</label>
            <input
              type="number"
              step="0.01"
              value={form.buySpread}
              onChange={(e) => setForm({ ...form, buySpread: e.target.value })}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-slate-400">
              {t('rate.sellSpreadPct')}
            </label>
            <input
              type="number"
              step="0.01"
              value={form.sellSpread}
              onChange={(e) => setForm({ ...form, sellSpread: e.target.value })}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />
          <span className="text-sm">{t('common.active')}</span>
        </label>
      </div>
    </Modal>
  );
}

// =========================================================================
// ConfirmModal
// =========================================================================
interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  reason: string;
  onReasonChange: (v: string) => void;
  requireReason?: boolean;
  confirmLabel: string;
  confirmTone: 'red' | 'orange' | 'blue';
  icon: React.ReactNode;
  onConfirm: () => void;
  onClose: () => void;
  submitting: boolean;
}

const TONE_CLASS = {
  red: 'bg-red-600 hover:bg-red-700',
  orange: 'bg-orange-600 hover:bg-orange-700',
  blue: 'bg-blue-600 hover:bg-blue-700',
} as const;

function ConfirmModal({
  open,
  title,
  description,
  reason,
  onReasonChange,
  requireReason,
  confirmLabel,
  confirmTone,
  icon,
  onConfirm,
  onClose,
  submitting,
}: ConfirmModalProps) {
  const { t } = useTranslation();
  const canConfirm = !submitting && (!requireReason || reason.trim().length >= 3);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={onConfirm}
            disabled={!canConfirm}
            className={`text-white ${TONE_CLASS[confirmTone]}`}
          >
            {submitting ? t('common.processing') : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          {icon}
          <p className="text-sm text-gray-700 dark:text-slate-300">{description}</p>
        </div>
        {requireReason && (
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-slate-400">
              {t('common.reason')} <span className="text-red-500">*</span>
            </label>
            <input
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              placeholder={t('rate.reasonMinChars')}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        )}
      </div>
    </Modal>
  );
}

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ClipboardList } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { GoldJewelerNav } from '@/components/shared/GoldJewelerNav';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { useBranchId } from '@/hooks/use-branch-id';
import { currentNumberLocale } from '@/lib/format';
import { parseDecimal } from '@/lib/gold-counter';

type CountListRow = {
  id: string;
  countNo: string;
  status: string;
  countedAt: string;
  _count?: { lines: number };
};

type CountLine = {
  id: string;
  systemQty: number | string;
  systemGrams: number | string;
  countedQty: number | string;
  countedGrams: number | string;
  product: { name: string; barcode?: string | null; piece: boolean };
};

type CountDetail = CountListRow & { lines: CountLine[] };

function fmt(n: number, digits = 2) {
  return n.toLocaleString(currentNumberLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: 4,
  });
}

export function GoldCountPage() {
  const { t } = useTranslation();
  const branchId = useBranchId() ?? '';
  const qc = useQueryClient();
  const [activeId, setActiveId] = useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});

  const listQ = useQuery({
    queryKey: ['jeweler-counts', branchId],
    enabled: Boolean(branchId),
    queryFn: () => api.get('/jeweler/counts', { params: { branchId } }).then((r) => r.data as CountListRow[]),
  });

  const openCount = (listQ.data ?? []).find((row) => row.status === 'OPEN');
  const selectedId = activeId || openCount?.id || listQ.data?.[0]?.id || '';

  const detailQ = useQuery({
    queryKey: ['jeweler-count', selectedId, branchId],
    enabled: Boolean(branchId && selectedId),
    queryFn: () =>
      api.get(`/jeweler/counts/${selectedId}`, { params: { branchId } }).then((r) => r.data as CountDetail),
  });

  const create = useMutation({
    mutationFn: () => api.post('/jeweler/counts', { branchId }).then((r) => r.data as CountDetail),
    onSuccess: (row) => {
      toast.success(t('gold.countOpened'));
      setActiveId(row.id);
      qc.invalidateQueries({ queryKey: ['jeweler-counts', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const saveLine = useMutation({
    mutationFn: (line: CountLine) => {
      const raw = draft[line.id];
      const amount = parseDecimal(raw ?? '');
      return api
        .post(`/jeweler/counts/${selectedId}/lines/${line.id}`, {
          branchId,
          countedQty: line.product.piece ? amount : undefined,
          countedGrams: line.product.piece ? undefined : amount,
        })
        .then((r) => r.data);
    },
    onSuccess: (_data, line) => {
      setDraft((prev) => ({ ...prev, [line.id]: '' }));
      qc.invalidateQueries({ queryKey: ['jeweler-count', selectedId, branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const post = useMutation({
    mutationFn: () => api.post(`/jeweler/counts/${selectedId}/post`, { branchId }).then((r) => r.data),
    onSuccess: () => {
      toast.success(t('gold.countPosted'));
      qc.invalidateQueries({ queryKey: ['jeweler-counts', branchId] });
      qc.invalidateQueries({ queryKey: ['jeweler-count', selectedId, branchId] });
      qc.invalidateQueries({ queryKey: ['gold-counter-products', branchId] });
      qc.invalidateQueries({ queryKey: ['gold-counter-stock', branchId] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const diffs = useMemo(() => {
    return (detailQ.data?.lines ?? []).filter((line) =>
      line.product.piece
        ? Number(line.systemQty) !== Number(line.countedQty)
        : Number(line.systemGrams) !== Number(line.countedGrams),
    ).length;
  }, [detailQ.data]);

  return (
    <PageShell>
      <PageHeader icon={ClipboardList} title={t('gold.countTitle')} description={t('gold.countSubtitle')} />
      <GoldJewelerNav current="/vezne/gold-count" />

      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={create.isPending || Boolean(openCount)} onClick={() => create.mutate()}>
          {t('gold.openCountSlip')}
        </Button>
        {detailQ.data?.status === 'OPEN' ? (
          <Button type="button" variant="outline" disabled={post.isPending} onClick={() => post.mutate()}>
            {t('gold.postCount')}
          </Button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(listQ.data ?? []).map((row) => (
          <button
            key={row.id}
            type="button"
            onClick={() => setActiveId(row.id)}
            className={`rounded-lg border px-2 py-2 text-start text-xs font-semibold ${
              selectedId === row.id
                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40'
                : 'border-gray-200 bg-white dark:border-slate-700 dark:bg-slate-900'
            }`}
          >
            {row.countNo}
            <span className="mt-0.5 block font-normal text-gray-500">
              {row.status === 'OPEN' ? t('gold.countOpen') : t('gold.countPostedStatus')}
            </span>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle>
            {detailQ.data ? `${detailQ.data.countNo} · ${t('gold.countDiffs', { count: diffs })}` : t('gold.countLines')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {!detailQ.data ? (
            <p className="text-sm text-gray-500">{t('gold.noCount')}</p>
          ) : (
            detailQ.data.lines.map((line) => {
              const system = line.product.piece ? Number(line.systemQty) : Number(line.systemGrams);
              const counted = line.product.piece ? Number(line.countedQty) : Number(line.countedGrams);
              return (
                <div
                  key={line.id}
                  className="grid gap-2 rounded-xl border border-gray-200 p-2.5 dark:border-slate-700 sm:grid-cols-[1fr_auto]"
                >
                  <div>
                    <p className="text-sm font-semibold">{line.product.name}</p>
                    <p className="text-[11px] text-gray-500">
                      {line.product.barcode || t('gold.noBarcode')} · {t('gold.systemStock')}:{' '}
                      {fmt(system, line.product.piece ? 0 : 4)}
                      {line.product.piece ? ` ${t('gold.quantity')}` : ' g'} · {t('gold.countedStock')}:{' '}
                      {fmt(counted, line.product.piece ? 0 : 4)}
                    </p>
                  </div>
                  {detailQ.data.status === 'OPEN' ? (
                    <div className="flex items-end gap-2">
                      <Input
                        inputMode="decimal"
                        className="w-28"
                        value={draft[line.id] ?? ''}
                        onChange={(e) => setDraft((prev) => ({ ...prev, [line.id]: e.target.value }))}
                        placeholder={line.product.piece ? t('gold.quantity') : t('gold.grams')}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={saveLine.isPending || !(draft[line.id] ?? '').trim()}
                        onClick={() => saveLine.mutate(line)}
                      >
                        {t('gold.saveCountLine')}
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </PageShell>
  );
}

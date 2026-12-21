import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ShieldAlert } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageShell } from '@/components/ui/page-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';

export function WatchlistPage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [fullName, setFullName] = useState('');
  const [aliases, setAliases] = useState('');
  const [screenName, setScreenName] = useState('');
  const [threshold, setThreshold] = useState('');

  const listQ = useQuery({
    queryKey: ['watchlist'],
    queryFn: () => api.get('/compliance/watchlist').then((r) => r.data),
  });
  const thresholdQ = useQuery({
    queryKey: ['kyc-threshold'],
    queryFn: () => api.get('/compliance/kyc-threshold').then((r) => r.data),
  });

  const add = useMutation({
    mutationFn: () => api.post('/compliance/watchlist', { fullName, aliases }),
    onSuccess: () => {
      toast.success(t('watchlist.saved'));
      setFullName('');
      setAliases('');
      qc.invalidateQueries({ queryKey: ['watchlist'] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const toggle = useMutation({
    mutationFn: (row: { id: string; active: boolean }) =>
      api.patch(`/compliance/watchlist/${row.id}`, { active: !row.active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['watchlist'] }),
  });

  const saveThreshold = useMutation({
    mutationFn: () => api.post('/compliance/kyc-threshold', { amount: Number(threshold) }),
    onSuccess: () => {
      toast.success(t('watchlist.thresholdSaved'));
      qc.invalidateQueries({ queryKey: ['kyc-threshold'] });
    },
    onError: (e: { response?: { data?: { message?: string } } }) =>
      toast.error(e.response?.data?.message ?? t('common.error')),
  });

  const screen = useMutation({
    mutationFn: () => api.get('/compliance/screen', { params: { name: screenName } }).then((r) => r.data),
    onSuccess: (data: { blocked: boolean; message?: string }) => {
      if (data.blocked) toast.error(data.message ?? t('watchlist.blocked'));
      else toast.success(t('watchlist.clear'));
    },
  });

  return (
    <PageShell>
      <PageHeader icon={ShieldAlert} title={t('watchlist.title')} description={t('watchlist.subtitle')} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('watchlist.kycThreshold')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-gray-600">
              {t('watchlist.currentThreshold')}: {thresholdQ.data?.amount ?? '—'} IQD
            </p>
            <Input
              type="number"
              inputMode="decimal"
              placeholder={String(thresholdQ.data?.amount ?? '')}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
            <Button onClick={() => saveThreshold.mutate()}>{t('common.save')}</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t('watchlist.screen')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input value={screenName} onChange={(e) => setScreenName(e.target.value)} />
            <Button onClick={() => screen.mutate()}>{t('watchlist.runScreen')}</Button>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{t('watchlist.add')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <Label>{t('watchlist.fullName')}</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <Label>{t('watchlist.aliases')}</Label>
              <Input value={aliases} onChange={(e) => setAliases(e.target.value)} />
            </div>
          </div>
          <Button onClick={() => add.mutate()}>{t('watchlist.save')}</Button>
          <div className="space-y-2 text-sm">
            {(listQ.data ?? []).map((row: { id: string; fullName: string; aliases?: string; active: boolean }) => (
              <div key={row.id} className="flex items-center justify-between border-b py-2">
                <span>
                  {row.fullName}
                  {row.aliases ? ` · ${row.aliases}` : ''} · {row.active ? t('status.open') : t('status.closed')}
                </span>
                <Button size="sm" variant="outline" onClick={() => toggle.mutate(row)}>
                  {row.active ? t('watchlist.deactivate') : t('watchlist.activate')}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </PageShell>
  );
}

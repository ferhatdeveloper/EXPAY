import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PhoneCall, Check, SkipForward, Bell, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

interface QueueTicket {
  id: string;
  code: string;
  counterId?: string | null;
  status: string;
  serviceType: string;
  priority: string;
  customerName?: string | null;
  createdAt: string;
  calledAt?: string | null;
}

interface BoardData {
  branchId?: string;
  recent: QueueTicket[];
  waiting: QueueTicket[];
  stats: { total: number; waiting: number; called: number; completed: number };
  counters: string[];
}

/**
 * Vezne Çağrı Paneli (Gişe Ekranı).
 * - Auth'lu kullanıcı için. Sıradakini çağırır, tamamlar veya atlar.
 * - Sıra numarası seçip manuel çağrı da yapılabilir.
 */
export function CounterCallPage() {
  const { t } = useTranslation();
  const [counterId, setCounterId] = useState<string>(() => {
    try {
      return localStorage.getItem('counterId') ?? t('queue.counterPlaceholder');
    } catch {
      return t('queue.counterPlaceholder');
    }
  });
  const [board, setBoard] = useState<BoardData | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');

  // İlk yüklemede branchId çek
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/branches');
        if (res.ok) {
          const arr = await res.json();
          const list = Array.isArray(arr) ? arr : arr?.items ?? [];
          if (list.length > 0) setBranchId(list[0].id);
        }
      } catch {
        /* */
      }
    })();
  }, []);

  // Board fetch (3 sn polling)
  useEffect(() => {
    if (!branchId) return;
    const branch = branchId;
    const fetchBoard = async () => {
      try {
        const res = await fetch(`/api/queue/board/${branch}`);
        if (!res.ok) return;
        setBoard(await res.json());
        setError(null);
      } catch {
        /* */
      }
    };
    fetchBoard();
    const id = setInterval(fetchBoard, 3000);
    return () => clearInterval(id);
  }, [branchId]);

  // Şu anki gişede aktif olan bilet
  const activeTicket = useMemo(() => {
    if (!board) return null;
    return (
      board.recent.find(
        (t) => t.counterId === counterId && (t.status === 'CALLED' || t.status === 'SERVING'),
      ) ?? null
    );
  }, [board, counterId]);

  function authHeaders(): HeadersInit {
    try {
      const auth = JSON.parse(localStorage.getItem('doviz-auth') ?? '{}');
      const tok = auth?.state?.accessToken ?? '';
      return tok ? { Authorization: `Bearer ${tok}` } : {};
    } catch {
      return {};
    }
  }

  async function callNext(specificTicketId?: string) {
    if (!branchId) return;
    setBusy('call');
    setError(null);
    try {
      const res = await fetch(`/api/queue/call/${branchId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ counterId, ticketId: specificTicketId }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e?.message ?? `HTTP ${res.status}`);
      }
      const tk: QueueTicket = await res.json();
      toast.success(`${t('queue.callSuccess')}: ${tk.code} → ${counterId}`);
    } catch (e: any) {
      setError(e?.message ?? t('queue.callError'));
      toast.error(e?.message ?? t('queue.callError'));
    } finally {
      setBusy(null);
    }
  }

  async function complete(ticketId: string) {
    setBusy(ticketId);
    try {
      const res = await fetch(`/api/queue/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ ticketId }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e?.message ?? `HTTP ${res.status}`);
      }
      toast.success(t('queue.completeSuccess'));
    } catch (e: any) {
      toast.error(e?.message ?? t('queue.completeError'));
    } finally {
      setBusy(null);
    }
  }

  async function skip(ticketId: string) {
    if (!branchId) return;
    setBusy(ticketId);
    try {
      const res = await fetch(`/api/queue/skip/${branchId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ ticketId, reason: t('queue.customerNoShow') }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e?.message ?? `HTTP ${res.status}`);
      }
      toast.success(t('queue.skipSuccess'));
    } catch (e: any) {
      toast.error(e?.message ?? t('queue.skipError'));
    } finally {
      setBusy(null);
    }
  }

  const filteredWaiting = useMemo(() => {
    const list = board?.waiting ?? [];
    if (!searchTerm) return list;
    const q = searchTerm.toLowerCase();
    return list.filter(
      (t) =>
        t.code.toLowerCase().includes(q) ||
        (t.customerName ?? '').toLowerCase().includes(q),
    );
  }, [board?.waiting, searchTerm]);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* ÜST - Gişe seçimi + Çağrı butonu */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardContent className="p-6">
            <h2 className="mb-4 text-sm font-bold uppercase tracking-widest text-gray-500 dark:text-slate-400">
              {t('queue.counterName')}
            </h2>
            <Input
              value={counterId}
              onChange={(e) => {
                const v = e.target.value;
                setCounterId(v);
                try {
                  localStorage.setItem('counterId', v);
                } catch {
                  /* */
                }
              }}
              placeholder={t('queue.counterPlaceholder')}
              className="h-14 rounded-xl text-2xl font-bold"
            />
            <Button
              onClick={() => callNext()}
              disabled={busy === 'call'}
              className="mt-4 h-16 w-full bg-gradient-to-r from-emerald-500 to-emerald-600 text-xl font-black shadow-premium"
            >
              {busy === 'call' ? (
                <Loader2 className="mr-2 h-6 w-6 animate-spin" />
              ) : (
                <PhoneCall className="mr-2 h-6 w-6" />
              )}
              {t('queue.callNextBtn')}
            </Button>
            {activeTicket && (
              <div className="mt-6 rounded-2xl border-2 border-blue-300 bg-blue-50 p-5 dark:border-blue-800 dark:bg-blue-950/40">
                <p className="mb-1 text-xs font-bold uppercase tracking-widest text-blue-700 dark:text-blue-300">
                  {t('queue.nowAtCounter')}
                </p>
                <p className="font-black text-blue-700 dark:text-blue-300 text-6xl">
                  {activeTicket.code}
                </p>
                {activeTicket.customerName && (
                  <p className="mt-2 text-lg font-bold text-blue-900 dark:text-blue-200">
                    {activeTicket.customerName}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <Button
                    onClick={() => complete(activeTicket.id)}
                    disabled={busy === activeTicket.id}
                    className="h-12 flex-1 bg-emerald-600 text-base font-bold hover:bg-emerald-700"
                  >
                    <Check className="mr-2 h-5 w-5" /> {t('queue.completeBtn')}
                  </Button>
                  <Button
                    onClick={() => skip(activeTicket.id)}
                    disabled={busy === activeTicket.id}
                    variant="outline"
                    className="h-12 flex-1 text-base font-bold"
                  >
                    <SkipForward className="mr-2 h-5 w-5" /> {t('queue.skipBtn')}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-gray-500 dark:text-slate-400">
                <Bell className="h-4 w-4" />
                {t('queue.waitQueue')} ({board?.waiting.length ?? 0})
              </h2>
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('queue.searchPlaceholder')}
                className="h-9 w-48 text-sm"
              />
            </div>
            <div className="max-h-[520px] space-y-2 overflow-y-auto pr-2">
              {filteredWaiting.length === 0 && (
                <p className="py-12 text-center text-lg text-gray-400 dark:text-slate-500">
                  {t('queue.noWaiting')}
                </p>
              )}
              {filteredWaiting.map((tk, idx) => (
                <div
                  key={tk.id}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 transition-all ${
                    idx === 0
                      ? 'border-2 border-blue-400 bg-blue-50 dark:border-blue-700 dark:bg-blue-950/40'
                      : 'border-gray-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums text-gray-900 dark:text-slate-100 text-3xl">
                      {tk.code}
                    </span>
                    <Badge
                      variant={
                        tk.priority === 'VIP'
                          ? 'warning'
                          : tk.priority === 'ELDERLY'
                            ? 'warning'
                            : 'outline'
                      }
                    >
                      {tk.priority === 'VIP' ? t('status.vip') : tk.priority === 'ELDERLY' ? t('status.elderly') : tk.priority === 'NORMAL' ? t('status.normal') : tk.priority}
                    </Badge>
                    <Badge variant="outline">
                      {tk.serviceType === 'BUY' ? t('status.buy') : tk.serviceType === 'SELL' ? t('status.sell') : tk.serviceType === 'TRANSFER' ? t('status.transfer') : tk.serviceType === 'OTHER' ? t('queue.other') : tk.serviceType}
                    </Badge>
                    {tk.customerName && (
                      <span className="text-sm text-gray-500 dark:text-slate-400">
                        {tk.customerName}
                      </span>
                    )}
                  </div>
                  <Button
                    onClick={() => callNext(tk.id)}
                    disabled={busy !== null}
                    size="sm"
                    className="bg-blue-600 hover:bg-blue-700"
                  >
                    <PhoneCall className="mr-1 h-4 w-4" /> {t('queue.callNext')}
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ALT - Son çağrılanlar */}
      <Card>
        <CardContent className="p-6">
          <h2 className="mb-4 text-sm font-bold uppercase tracking-widest text-gray-500 dark:text-slate-400">
            {t('queue.recentTickets')}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
            {(board?.recent ?? []).map((tk) => (
              <div
                key={tk.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-slate-800 dark:bg-slate-900/60"
              >
                <p className="font-bold tabular-nums text-gray-900 dark:text-slate-100 text-2xl">
                  {tk.code}
                </p>
                {tk.counterId && (
                  <p className="mt-1 text-xs text-gray-500 dark:text-slate-400">
                    {tk.counterId}
                  </p>
                )}
                <Badge
                  variant={tk.status === 'COMPLETED' ? 'success' : 'default'}
                  className="mt-1"
                >
                  {tk.status === 'COMPLETED' ? t('queue.completed') : t('queue.called')}
                </Badge>
              </div>
            ))}
            {(board?.recent ?? []).length === 0 && (
              <p className="col-span-full py-8 text-center text-gray-400 dark:text-slate-500">
                {t('queue.noRecentCalls')}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-700 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </div>
      )}
    </div>
  );
}

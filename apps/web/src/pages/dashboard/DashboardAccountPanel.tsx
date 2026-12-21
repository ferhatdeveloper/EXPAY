import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calculator,
  FileBarChart,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/lib/api';
import { formatCurrency, formatDateTime, formatNumber, type Locale } from '@/lib/format';
import { CurrencyCode } from '@doviz/shared';
import { useAuthStore } from '@/stores/auth-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useBranchId } from '@/hooks/use-branch-id';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Receipt80mmModal } from '@/components/shared/Receipt80mmModal';
import type { PrintableReceipt } from '@/lib/receipt-80mm';

type ScopeMode = 'branch' | 'all';
type TabKey = 'cash' | 'cari' | 'receipts';

type CashBalanceRow = {
  cashAccountId: string;
  accountName: string;
  balances: Array<{ currencyCode: string; balance: number }>;
};

type CashMovement = {
  id: string;
  branchId?: string;
  cashAccount?: { code?: string; name?: string };
  currencyCode: string;
  direction: 'IN' | 'OUT' | string;
  amount: string | number;
  description?: string | null;
  movementDate: string;
  refType?: string | null;
  refId?: string | null;
  user?: { fullName?: string | null; username?: string | null } | null;
};

type CustomerBalance = {
  customerId: string;
  fullName: string;
  balances: Array<{ currencyCode: string; balance: number }>;
};

type CustomerMovement = {
  id: string;
  branchId?: string;
  customerId?: string;
  customer?: { id?: string; fullName?: string };
  currencyCode: string;
  direction: 'DEBIT' | 'CREDIT' | string;
  amount: string | number;
  description?: string | null;
  movementDate: string;
  refType?: string | null;
  refId?: string | null;
  user?: { fullName?: string | null; username?: string | null } | null;
};

type ReceiptRow = PrintableReceipt & {
  branchId?: string;
};

type MovementDetail = {
  date: string;
  account: string;
  currency: string;
  amount: string;
  direction: string;
  description: string;
  extra?: Array<{ label: string; value: string }>;
};

type DrawerRow = {
  drawerId: string;
  code: string;
  name: string;
  status: string;
  balances?: Array<{ currencyCode: string; foreignBalance?: number; tryBalance?: number }>;
};

type VezneBalanceItem = {
  currencyCode: string;
  totalForeign?: number;
  totalTry?: number;
};

type RateRow = { code: string; buyRate: number; sellRate: number };

type LedgerRow = {
  id: string;
  cashAccount?: { code?: string; name?: string };
  currencyCode: string;
  debit?: string | number;
  credit?: string | number;
  description?: string | null;
  txnDate?: string;
  refType?: string | null;
  refId?: string | null;
};

const RECEIPT_REF_TYPES = new Set(['VEZNE_RECEIPT', 'VEZNE_RECEIPT_FOREIGN', 'VEZNE_FEE']);

function receiptNoFromText(text?: string | null) {
  const match = String(text || '').match(/R-\d{8}-\d+/);
  return match?.[0] ?? null;
}

function isReceiptLinked(refType?: string | null, description?: string | null) {
  return RECEIPT_REF_TYPES.has(String(refType || '')) || !!receiptNoFromText(description);
}

function asPrintableReceipt(row: ReceiptRow | Record<string, unknown> | null | undefined): PrintableReceipt | null {
  if (!row) return null;
  const receiptNo = String((row as ReceiptRow).receiptNo || '');
  const receiptType = (row as ReceiptRow).receiptType;
  if (!receiptNo || (receiptType !== 'BUY' && receiptType !== 'SELL')) return null;
  return row as PrintableReceipt;
}

const PIE_COLORS = ['#059669', '#d97706', '#2563eb', '#7c3aed', '#dc2626', '#0f766e'];

function can(user: { roleCode?: string; permissions?: string[] } | null, ...codes: string[]) {
  if (!user) return false;
  if (user.roleCode === 'ADMIN') return true;
  return codes.some((code) => (user.permissions ?? []).includes(code));
}

async function safeGet<T>(path: string, params: Record<string, unknown> | undefined, fallback: T): Promise<T> {
  try {
    const res = await api.get(path, { params });
    return (res.data ?? fallback) as T;
  } catch {
    return fallback;
  }
}

function lastDays(count: number) {
  const days: string[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function toIqd(amount: number, currency: string | undefined, rates: RateRow[], base: string) {
  const code = (currency || base || 'IQD').toUpperCase();
  if (code === 'IQD') return amount;
  const rate = rates.find((row) => row.code === code);
  const factor = Number(rate?.buyRate || rate?.sellRate || 0);
  return factor > 0 ? amount * factor : amount;
}

/** Tek hesap özeti: mobil ve masaüstünde aynı kasa / cari / fiş görünümü. */
export function DashboardAccountPanel() {
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const branchId = useBranchId();
  const baseCurrency = useSettingsStore((s) => s.baseCurrency);
  const loc: Locale = (i18n.language || 'tr').split('-')[0] as Locale;
  const money = (value: number, currency?: string) =>
    formatCurrency(value, (currency as CurrencyCode) || (baseCurrency as CurrencyCode) || CurrencyCode.IQD, loc);

  const isAdmin = user?.roleCode === 'ADMIN';
  const canCashLedger = can(user, 'cash.balance', 'cash.list');
  const canCashReport = can(user, 'cash.ledger');
  const canVezneCash = can(user, 'vezne.balanceReport', 'vezne.monitor', 'vezne.view');
  const canCash = canCashLedger || canCashReport || canVezneCash;
  const canCari = can(user, 'customer.list', 'customer.balance', 'customer.detail');
  const canReceipts = can(user, 'vezne.list');
  const canReceiptReport = can(user, 'report.receiptList');
  const canSeeReceipts = canReceipts || canReceiptReport;

  const [scope, setScope] = useState<ScopeMode>('branch');
  const [tab, setTab] = useState<TabKey>(canCash ? 'cash' : canCari ? 'cari' : 'receipts');
  const [customerId, setCustomerId] = useState('all');
  const [customerQuery, setCustomerQuery] = useState('');
  const [detail, setDetail] = useState<MovementDetail | null>(null);
  const [printReceipt, setPrintReceipt] = useState<PrintableReceipt | null>(null);
  const [resolvingReceipt, setResolvingReceipt] = useState(false);

  const scopedBranchIds = useMemo(() => {
    const allowed = user?.branchIds ?? [];
    if (isAdmin && scope === 'all') return allowed;
    return branchId ? [branchId] : allowed.slice(0, 1);
  }, [branchId, isAdmin, scope, user?.branchIds]);

  const scopeKey = scopedBranchIds.join(',');

  useEffect(() => {
    setCustomerId('all');
    setCustomerQuery('');
  }, [branchId, scope]);

  useEffect(() => {
    if (tab === 'cash' && !canCash) setTab(canCari ? 'cari' : 'receipts');
    if (tab === 'cari' && !canCari) setTab(canCash ? 'cash' : 'receipts');
    if (tab === 'receipts' && !canSeeReceipts) setTab(canCash ? 'cash' : 'cari');
  }, [tab, canCash, canCari, canSeeReceipts]);

  const branchesQ = useQuery({
    queryKey: ['dashboard-account-branches'],
    queryFn: () =>
      api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as Array<{ id: string; code: string; name: string }>),
  });

  const ratesQ = useQuery({
    queryKey: ['dashboard-account-rates', branchId],
    enabled: !!branchId,
    queryFn: async () => {
      const current = await safeGet<RateRow[]>('/exchange-rates/current', { branchId }, []);
      if (Array.isArray(current) && current.length) return current;
      const latest = await safeGet<Array<{ currency?: string; code?: string; buyRate?: number; sellRate?: number }>>(
        `/exchange-rates/latest-for-input/${branchId}?rateType=FREE`,
        undefined,
        [],
      );
      const rows = Array.isArray(latest) ? latest : [];
      const mapped = rows
        .map((row) => ({
          code: String(row.code || row.currency || ''),
          buyRate: Number(row.buyRate || 0),
          sellRate: Number(row.sellRate || 0),
        }))
        .filter((row) => row.code);
      if (mapped.length) return mapped;
      const pub = await safeGet<Array<{ currency?: string; code?: string; buyRate?: number; sellRate?: number }>>(
        '/public/exchange-rates',
        { rateType: 'FREE', baseCurrency: 'IQD' },
        [],
      );
      return (Array.isArray(pub) ? pub : [])
        .map((row) => ({
          code: String(row.code || row.currency || ''),
          buyRate: Number(row.buyRate || 0),
          sellRate: Number(row.sellRate || 0),
        }))
        .filter((row) => row.code);
    },
  });

  const cashQ = useQuery({
    queryKey: ['dashboard-account-cash', scopeKey, canCashLedger, canCashReport, canVezneCash],
    enabled: canCash && scopedBranchIds.length > 0,
    queryFn: async () => {
      const balances: CashBalanceRow[] = [];
      const movements: CashMovement[] = [];
      const drawers: DrawerRow[] = [];
      const vezneItems: VezneBalanceItem[] = [];
      for (const id of scopedBranchIds) {
        if (canCashLedger) {
          const rows = await safeGet<CashBalanceRow[]>('/cash/balances', { branchId: id }, []);
          balances.push(...(Array.isArray(rows) ? rows : []));
          const mv = await safeGet<CashMovement[]>('/cash/movements', { branchId: id }, []);
          movements.push(...(Array.isArray(mv) ? mv.map((row) => ({ ...row, branchId: row.branchId ?? id })) : []));
        } else if (canCashReport) {
          const ledger = await safeGet<LedgerRow[] | { items?: LedgerRow[] }>('/reports/cash-ledger', { branchId: id }, []);
          const rows = Array.isArray(ledger) ? ledger : ledger.items ?? [];
          for (const row of rows) {
            const debit = Number(row.debit || 0);
            const credit = Number(row.credit || 0);
            movements.push({
              id: row.id,
              branchId: id,
              cashAccount: row.cashAccount,
              currencyCode: row.currencyCode,
              direction: debit > 0 ? 'IN' : 'OUT',
              amount: debit > 0 ? debit : credit,
              description: row.description,
              movementDate: row.txnDate ?? '',
              refType: row.refType,
              refId: row.refId,
            });
          }
        } else if (canVezneCash) {
          const report = await safeGet<{ items?: VezneBalanceItem[] }>('/vezne/balances', { branchId: id }, { items: [] });
          vezneItems.push(...(report.items ?? []));
        }
        if (can(user, 'vezne.monitor')) {
          const rows = await safeGet<DrawerRow[]>('/vezne/monitor', { branchId: id }, []);
          drawers.push(...(Array.isArray(rows) ? rows : []));
        }
      }
      return { balances, movements, drawers, vezneItems };
    },
  });

  const cariQ = useQuery({
    queryKey: ['dashboard-account-cari', scopeKey, customerId],
    enabled: canCari && scopedBranchIds.length > 0,
    queryFn: async () => {
      const customers: CustomerBalance[] = [];
      const movements: CustomerMovement[] = [];
      for (const id of scopedBranchIds) {
        const bals = await safeGet<CustomerBalance[]>('/customers/balances/all', { branchId: id }, []);
        customers.push(...(Array.isArray(bals) ? bals : []));
        const mv = await safeGet<CustomerMovement[]>(
          '/customers/movements/list',
          { branchId: id, customerId: customerId !== 'all' ? customerId : undefined },
          [],
        );
        movements.push(...(Array.isArray(mv) ? mv.map((row) => ({ ...row, branchId: row.branchId ?? id })) : []));
      }
      return { customers, movements };
    },
  });

  const receiptsQ = useQuery({
    queryKey: ['dashboard-account-receipts', scopeKey, canReceipts, canReceiptReport],
    enabled: canSeeReceipts && scopedBranchIds.length > 0,
    queryFn: async () => {
      const items: ReceiptRow[] = [];
      for (const id of scopedBranchIds) {
        if (canReceipts) {
          const res = await safeGet<{ items?: ReceiptRow[] } | ReceiptRow[]>(
            '/vezne/receipts',
            { branchId: id, page: 1, pageSize: 50 },
            { items: [] },
          );
          const batch = Array.isArray(res) ? res : res.items ?? [];
          items.push(...batch.map((row) => ({ ...row, branchId: row.branchId ?? id })));
        } else if (canReceiptReport) {
          const res = await safeGet<ReceiptRow[] | { items?: ReceiptRow[] }>(
            '/reports/receipt-list',
            { branchId: id },
            [],
          );
          const batch = Array.isArray(res) ? res : res.items ?? [];
          items.push(...batch.map((row) => ({ ...row, branchId: row.branchId ?? id })));
        }
      }
      return items;
    },
  });

  const branches = branchesQ.data ?? [];
  const rates = Array.isArray(ratesQ.data) ? ratesQ.data : [];
  const cash = cashQ.data;
  const cari = cariQ.data;
  const receipts = receiptsQ.data ?? [];

  const cashByCurrency = useMemo(() => {
    const map = new Map<string, number>();
    if (cash?.balances?.length) {
      for (const account of cash.balances) {
        for (const row of account.balances ?? []) {
          map.set(row.currencyCode, (map.get(row.currencyCode) ?? 0) + Number(row.balance || 0));
        }
      }
    } else {
      for (const item of cash?.vezneItems ?? []) {
        map.set(item.currencyCode, (map.get(item.currencyCode) ?? 0) + Number(item.totalForeign || item.totalTry || 0));
      }
      if (!map.size) {
        for (const drawer of cash?.drawers ?? []) {
          for (const row of drawer.balances ?? []) {
            map.set(row.currencyCode, (map.get(row.currencyCode) ?? 0) + Number(row.foreignBalance || row.tryBalance || 0));
          }
        }
      }
      if (!map.size) {
        for (const mv of cash?.movements ?? []) {
          const signed = mv.direction === 'IN' ? Number(mv.amount || 0) : -Number(mv.amount || 0);
          map.set(mv.currencyCode, (map.get(mv.currencyCode) ?? 0) + signed);
        }
      }
    }
    return [...map.entries()]
      .map(([currencyCode, balance]) => ({
        currencyCode,
        balance,
        iqd: toIqd(balance, currencyCode, rates, baseCurrency),
      }))
      .sort((a, b) => Math.abs(b.iqd) - Math.abs(a.iqd));
  }, [cash, rates, baseCurrency]);

  const selectedCustomer = (cari?.customers ?? []).find((c) => c.customerId === customerId);
  const filteredCustomers = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    const list = cari?.customers ?? [];
    if (!q) return list;
    return list.filter((c) => c.fullName.toLowerCase().includes(q));
  }, [cari?.customers, customerQuery]);

  const cariBalances = useMemo(() => {
    const source = selectedCustomer
      ? selectedCustomer.balances
      : (() => {
          const map = new Map<string, number>();
          for (const customer of cari?.customers ?? []) {
            for (const row of customer.balances ?? []) {
              map.set(row.currencyCode, (map.get(row.currencyCode) ?? 0) + Number(row.balance || 0));
            }
          }
          return [...map.entries()].map(([currencyCode, balance]) => ({ currencyCode, balance }));
        })();
    return source.map((row) => ({
      ...row,
      iqd: toIqd(Number(row.balance || 0), row.currencyCode, rates, baseCurrency),
    }));
  }, [cari?.customers, selectedCustomer, rates, baseCurrency]);

  const cariMovements = useMemo(() => {
    const rows = [...(cari?.movements ?? [])];
    if (customerId !== 'all') {
      return rows.filter((m) => (m.customerId ?? m.customer?.id) === customerId);
    }
    return rows;
  }, [cari?.movements, customerId]);

  const receiptSplit = useMemo(() => {
    const buy = receipts.filter((r) => r.receiptType === 'BUY').length;
    const sell = receipts.filter((r) => r.receiptType === 'SELL').length;
    return [
      { name: t('common.buy'), value: buy },
      { name: t('common.sell'), value: sell },
    ].filter((row) => row.value > 0);
  }, [receipts, t]);

  const cashFlowChart = useMemo(() => {
    const days = lastDays(7);
    return days.map((day) => {
      const inbound = (cash?.movements ?? [])
        .filter((m) => String(m.movementDate).slice(0, 10) === day && m.direction === 'IN')
        .reduce((sum, m) => sum + toIqd(Number(m.amount || 0), m.currencyCode, rates, baseCurrency), 0);
      const outbound = (cash?.movements ?? [])
        .filter((m) => String(m.movementDate).slice(0, 10) === day && m.direction === 'OUT')
        .reduce((sum, m) => sum + toIqd(Number(m.amount || 0), m.currencyCode, rates, baseCurrency), 0);
      return { day: day.slice(5), inbound, outbound };
    });
  }, [cash?.movements, rates, baseCurrency]);

  const cariFlowChart = useMemo(() => {
    const days = lastDays(7);
    return days.map((day) => {
      const debit = cariMovements
        .filter((m) => String(m.movementDate).slice(0, 10) === day && m.direction === 'DEBIT')
        .reduce((sum, m) => sum + toIqd(Number(m.amount || 0), m.currencyCode, rates, baseCurrency), 0);
      const credit = cariMovements
        .filter((m) => String(m.movementDate).slice(0, 10) === day && m.direction === 'CREDIT')
        .reduce((sum, m) => sum + toIqd(Number(m.amount || 0), m.currencyCode, rates, baseCurrency), 0);
      return { day: day.slice(5), debit, credit };
    });
  }, [cariMovements, rates, baseCurrency]);

  const receiptDayChart = useMemo(() => {
    const days = lastDays(7);
    return days.map((day) => ({
      day: day.slice(5),
      count: receipts.filter((r) => String(r.receiptDate ?? '').slice(0, 10) === day).length,
    }));
  }, [receipts]);

  const openDrawers = (cash?.drawers ?? []).filter((d) => d.status === 'OPEN').length;
  const closedDrawers = (cash?.drawers ?? []).filter((d) => d.status !== 'OPEN').length;
  const cashChartHasValues = cashByCurrency.some((row) => Math.abs(Number(row.iqd || 0)) > 0);
  const cariChartHasValues = cariBalances.some((row) => Math.abs(Number(row.iqd || 0)) > 0);
  const cashFlowHasValues = cashFlowChart.some((row) => Number(row.inbound || 0) !== 0 || Number(row.outbound || 0) !== 0);
  const cariFlowHasValues = cariFlowChart.some((row) => Number(row.debit || 0) !== 0 || Number(row.credit || 0) !== 0);
  const receiptDayHasValues = receiptDayChart.some((row) => Number(row.count || 0) > 0);
  const branchLabel =
    isAdmin && scope === 'all'
      ? t('mobile.scopeAllBranches')
      : branches.find((b) => b.id === branchId)?.name || t('mobile.defaultOffice');

  const shortcuts = [
    {
      to: '/vezne/receipts/create?type=BUY',
      label: t('mobile.fxIn'),
      icon: ArrowDownLeft,
      show: can(user, 'vezne.receipt.create'),
      tone: 'in' as const,
    },
    {
      to: '/vezne/receipts/create?type=SELL',
      label: t('mobile.fxOut'),
      icon: ArrowUpRight,
      show: can(user, 'vezne.receipt.create'),
      tone: 'out' as const,
    },
    { to: '/markets', label: t('mobile.shortcutRates'), icon: RefreshCw, show: true, tone: 'rates' as const },
    {
      to: '/accounting/day-end',
      label: t('mobile.shortcutAccounting'),
      icon: Calculator,
      show: can(user, 'manager.dayEnd'),
      tone: 'acct' as const,
    },
    { to: '/cash/balances', label: t('mobile.shortcutCash'), icon: Wallet, show: can(user, 'cash.balance'), tone: 'cash' as const },
    {
      to: '/reports/receipt-list',
      label: t('mobile.shortcutReports'),
      icon: FileBarChart,
      show: can(user, 'report.receiptList'),
      tone: 'report' as const,
    },
  ].filter((item) => item.show);

  const tabs: Array<{ key: TabKey; label: string; show: boolean }> = [
    { key: 'cash', label: t('mobile.tabCash'), show: canCash },
    { key: 'cari', label: t('mobile.tabCari'), show: canCari },
    { key: 'receipts', label: t('mobile.tabReceipts'), show: canSeeReceipts },
  ];

  const roleLabel = isAdmin ? t('mobile.roleAdmin') : canCari && !canVezneCash ? t('mobile.roleCari') : t('mobile.roleBranch');

  const findReceipt = async (opts: { refId?: string | null; description?: string | null; branchId?: string }) => {
    const pool = receipts;
    const byId = opts.refId ? pool.find((row) => row.id === opts.refId) : undefined;
    const receiptNo = receiptNoFromText(opts.description);
    const byNo = receiptNo ? pool.find((row) => row.receiptNo === receiptNo) : undefined;
    const local = asPrintableReceipt(byId ?? byNo);
    if (local) return local;
    if (!canSeeReceipts) return null;
    const branchIds = opts.branchId ? [opts.branchId] : scopedBranchIds;
    for (const id of branchIds) {
      const res = await safeGet<{ items?: ReceiptRow[] } | ReceiptRow[]>(
        '/vezne/receipts',
        { branchId: id, page: 1, pageSize: 200 },
        { items: [] },
      );
      const batch = Array.isArray(res) ? res : res.items ?? [];
      const match =
        (opts.refId ? batch.find((row) => row.id === opts.refId) : undefined) ??
        (receiptNo ? batch.find((row) => row.receiptNo === receiptNo) : undefined);
      const printable = asPrintableReceipt(match ? { ...match, branchId: match.branchId ?? id } : null);
      if (printable) return printable;
    }
    return null;
  };

  const openCashMovement = async (row: CashMovement) => {
    if (isReceiptLinked(row.refType, row.description)) {
      setResolvingReceipt(true);
      const receipt = await findReceipt({ refId: row.refId, description: row.description, branchId: row.branchId });
      setResolvingReceipt(false);
      if (receipt) {
        setPrintReceipt(receipt);
        return;
      }
    }
    setDetail({
      date: formatDateTime(row.movementDate),
      account: row.cashAccount?.name || row.cashAccount?.code || row.currencyCode,
      currency: row.currencyCode,
      amount: formatNumber(Number(row.amount || 0), loc, 2),
      direction: row.direction === 'IN' ? t('mobile.cashIn') : t('mobile.cashOut'),
      description: row.description || '—',
      extra: [
        ...(row.cashAccount?.code ? [{ label: t('dashboard.branchCode'), value: row.cashAccount.code }] : []),
        ...(row.user?.fullName || row.user?.username
          ? [{ label: t('vezne.veznedar'), value: row.user?.fullName || row.user?.username || '' }]
          : []),
      ],
    });
  };

  const openCariMovement = async (row: CustomerMovement) => {
    if (isReceiptLinked(row.refType, row.description)) {
      setResolvingReceipt(true);
      const receipt = await findReceipt({ refId: row.refId, description: row.description, branchId: row.branchId });
      setResolvingReceipt(false);
      if (receipt) {
        setPrintReceipt(receipt);
        return;
      }
    }
    setDetail({
      date: formatDateTime(row.movementDate),
      account: row.customer?.fullName || selectedCustomer?.fullName || t('mobile.tabCari'),
      currency: row.currencyCode,
      amount: formatNumber(Number(row.amount || 0), loc, 2),
      direction: row.direction === 'CREDIT' ? t('mobile.credit') : t('mobile.debit'),
      description: row.description || '—',
      extra: row.user?.fullName || row.user?.username
        ? [{ label: t('vezne.veznedar'), value: row.user?.fullName || row.user?.username || '' }]
        : undefined,
    });
  };

  const openReceiptMovement = (row: ReceiptRow) => {
    const printable = asPrintableReceipt(row);
    if (printable) {
      setPrintReceipt(printable);
      return;
    }
    setDetail({
      date: formatDateTime(row.receiptDate),
      account: row.customerName || t('vezne.guestCustomer'),
      currency: row.currencyCode || '—',
      amount: money(Number(row.tryAmount || 0)),
      direction: row.receiptType === 'BUY' ? t('common.buy') : t('common.sell'),
      description: row.description || row.status || '—',
    });
  };

  return (
    <div className="max-w-full space-y-2.5 overflow-x-hidden">
      {shortcuts.length ? (
        <div className="grid max-w-full grid-cols-3 gap-1.5 min-[520px]:grid-cols-6 lg:hidden">
          {shortcuts.map((item) => {
            const Icon = item.icon;
            const tone = SHORTCUT_TONES[item.tone];
            return (
              <Link
                key={item.to}
                to={item.to}
                title={item.label}
                className={`flex min-h-9 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 text-center transition-colors ${tone.card}`}
              >
                <span className={`inline-flex h-6 w-6 items-center justify-center rounded-lg ${tone.iconWrap}`}>
                  <Icon className={`h-3.5 w-3.5 ${tone.icon}`} strokeWidth={2.2} />
                </span>
                <span className="w-full truncate text-[10px] font-semibold leading-3 text-slate-800 dark:text-slate-100">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}

      <div className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-baseline justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {roleLabel}
            </div>
            <div className="truncate text-sm font-extrabold text-slate-900 dark:text-white">{t('mobile.ownAccounts')}</div>
          </div>
          <div className="shrink-0 text-[11px] font-medium text-slate-600 dark:text-slate-300">{branchLabel}</div>
        </div>
        <p className="mt-1 hidden text-xs leading-5 text-slate-500 dark:text-slate-400 lg:block">{t('mobile.showingOwnData')}</p>
      </div>

      {isAdmin || tabs.some((item) => item.show) ? (
        <div className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-1.5">
          {isAdmin ? (
            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
              <ScopeChip active={scope === 'branch'} onClick={() => setScope('branch')}>
                {t('mobile.scopeThisBranch')}
              </ScopeChip>
              <ScopeChip active={scope === 'all'} onClick={() => setScope('all')}>
                {t('mobile.scopeAllBranches')}
              </ScopeChip>
            </div>
          ) : null}

          {tabs.filter((item) => item.show).length ? (
            <div
              className={`flex min-w-0 max-w-full flex-wrap items-center gap-1.5 ${
                isAdmin ? 'ms-auto justify-end' : ''
              }`}
            >
              {tabs
                .filter((item) => item.show)
                .map((item) => (
                  <ScopeChip key={item.key} active={tab === item.key} onClick={() => setTab(item.key)}>
                    {item.label}
                  </ScopeChip>
                ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {tab === 'cash' && canCash ? (
        <section className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <StatusChip label={t('mobile.openDrawers')} value={String(openDrawers)} tone="ok" />
            <StatusChip label={t('mobile.closedDrawers')} value={String(closedDrawers)} tone="muted" />
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t('mobile.accountStatus')}</h2>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {cashByCurrency.length ? (
                cashByCurrency.map((row) => (
                  <div key={row.currencyCode} className="flex min-h-9 items-center justify-between rounded-lg bg-slate-50 px-2.5 dark:bg-slate-950">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{row.currencyCode}</span>
                    <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatNumber(row.balance, loc, 2)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="py-3 text-sm text-slate-500">{t('dashboard.noData')}</p>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:grid sm:grid-cols-2">
          <ChartCard title={t('mobile.chartCashIqd')}>
            {cashChartHasValues ? (
              <ResponsiveContainer width="100%" height={156}>
                <BarChart data={cashByCurrency} layout="vertical" margin={{ top: 4, right: 8, left: 4, bottom: 4 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="currencyCode" width={46} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(value: number) => formatNumber(Number(value), loc, 2)} />
                  <Bar dataKey="iqd" radius={[0, 8, 8, 0]} fill="#d97706" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart />
            )}
          </ChartCard>
          {canCashLedger || canCashReport ? (
            <ChartCard title={t('mobile.last7DaysIqd')}>
              {cashFlowHasValues ? (
                <ResponsiveContainer width="100%" height={120}>
                  <AreaChart data={cashFlowChart} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                    <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} width={48} />
                    <Tooltip />
                    <Area type="monotone" dataKey="inbound" stroke="#059669" fill="#05966933" name={t('mobile.cashIn')} />
                    <Area type="monotone" dataKey="outbound" stroke="#d97706" fill="#d9770633" name={t('mobile.cashOut')} />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart />
              )}
            </ChartCard>
          ) : null}
          </div>
          <MovementList
            title={t('mobile.accountMovements')}
            empty={t('mobile.noMovements')}
            openLabel={t('mobile.openMovementDetail')}
            rows={(cash?.movements ?? []).slice(0, 12).map((row) => ({
              id: row.id,
              title: `${row.cashAccount?.code ?? row.currencyCode} · ${row.currencyCode}`,
              subtitle: row.description || formatDateTime(row.movementDate),
              amount: `${row.direction === 'IN' ? '+' : '-'}${formatNumber(Number(row.amount || 0), loc, 2)}`,
              badge: row.direction === 'IN' ? t('mobile.cashIn') : t('mobile.cashOut'),
              positive: row.direction === 'IN',
              onOpen: () => {
                void openCashMovement(row);
              },
            }))}
          />
        </section>
      ) : null}

      {tab === 'cari' && canCari ? (
        <section className="space-y-2">
          <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">{t('mobile.cariHint')}</p>
            <div className="mt-2 flex flex-col gap-2 sm:grid sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">{t('mobile.searchCari')}
            <input
              value={customerQuery}
              onChange={(e) => setCustomerQuery(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-base text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white"
              placeholder={t('mobile.searchCari')}
            />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">{t('mobile.selectCustomer')}
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-base text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-white"
            >
              <option value="all">{t('mobile.allCustomers')}</option>
              {filteredCustomers.map((customer) => (
                <option key={customer.customerId} value={customer.customerId}>
                  {customer.fullName}
                </option>
              ))}
            </select>
            </label>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
          <StatusChip
            label={t('mobile.customerCount')}
            value={String(customerId === 'all' ? cari?.customers.length ?? 0 : 1)}
            tone="ok"
          />
          <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {selectedCustomer ? selectedCustomer.fullName : t('mobile.customerBalance')}
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {cariBalances.length ? (
                cariBalances.map((row) => (
                  <div key={row.currencyCode} className="flex min-h-9 items-center justify-between rounded-lg bg-slate-50 px-2.5 dark:bg-slate-950">
                    <span className="text-sm font-bold">{row.currencyCode}</span>
                    <span className="text-sm font-semibold tabular-nums">{formatNumber(row.balance, loc, 2)}</span>
                  </div>
                ))
              ) : (
                <p className="py-3 text-sm text-slate-500">{t('dashboard.noData')}</p>
              )}
            </div>
          </div>
          </div>
          <div className="flex flex-col gap-2 sm:grid sm:grid-cols-2">
          <ChartCard title={t('mobile.chartCariIqd')}>
            {cariChartHasValues ? (
              <ResponsiveContainer width="100%" height={156}>
                <BarChart data={cariBalances} layout="vertical" margin={{ top: 4, right: 8, left: 4, bottom: 4 }}>
                  <XAxis type="number" hide />
                  <YAxis type="category" dataKey="currencyCode" width={46} tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(value: number) => formatNumber(Number(value), loc, 2)} />
                  <Bar dataKey="iqd" radius={[0, 8, 8, 0]} fill="#059669" />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart />
            )}
          </ChartCard>
          <ChartCard title={t('mobile.last7DaysIqd')}>
            {cariFlowHasValues ? (
              <ResponsiveContainer width="100%" height={148}>
                <AreaChart data={cariFlowChart} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#64748b' }} width={48} />
                  <Tooltip />
                  <Area type="monotone" dataKey="debit" stroke="#dc2626" fill="#dc262633" name={t('mobile.debit')} />
                  <Area type="monotone" dataKey="credit" stroke="#059669" fill="#05966933" name={t('mobile.credit')} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart />
            )}
          </ChartCard>
          </div>
          <MovementList
            title={t('mobile.accountMovements')}
            empty={t('mobile.noMovements')}
            openLabel={t('mobile.openMovementDetail')}
            rows={cariMovements.slice(0, 12).map((row) => ({
              id: row.id,
              title: row.customer?.fullName || selectedCustomer?.fullName || t('mobile.tabCari'),
              subtitle: `${row.currencyCode} · ${row.description || formatDateTime(row.movementDate)}`,
              amount: `${row.direction === 'CREDIT' ? '+' : '-'}${formatNumber(Number(row.amount || 0), loc, 2)}`,
              badge: row.direction === 'CREDIT' ? t('mobile.credit') : t('mobile.debit'),
              positive: row.direction === 'CREDIT',
              onOpen: () => {
                void openCariMovement(row);
              },
            }))}
          />
        </section>
      ) : null}

      {tab === 'receipts' && canSeeReceipts ? (
        <section className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <StatusChip label={t('common.buy')} value={String(receipts.filter((r) => r.receiptType === 'BUY').length)} tone="ok" />
            <StatusChip label={t('common.sell')} value={String(receipts.filter((r) => r.receiptType === 'SELL').length)} tone="warn" />
          </div>
          <div className="flex flex-col gap-2 sm:grid sm:grid-cols-2">
          <ChartCard title={t('mobile.chartReceiptsTitle')}>
            {receiptSplit.length ? (
              <ResponsiveContainer width="100%" height={156}>
                <PieChart>
                  <Pie data={receiptSplit} dataKey="value" nameKey="name" innerRadius={32} outerRadius={52} paddingAngle={3}>
                    {receiptSplit.map((entry, index) => (
                      <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart />
            )}
            <div className="mt-1 flex justify-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
              {receiptSplit.map((row, index) => (
                <span key={row.name} className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: PIE_COLORS[index % PIE_COLORS.length] }} />
                  {row.name} {row.value}
                </span>
              ))}
            </div>
          </ChartCard>
          <ChartCard title={t('mobile.last7Days')}>
            {receiptDayHasValues ? (
              <ResponsiveContainer width="100%" height={148}>
                <BarChart data={receiptDayChart} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} width={32} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyChart />
            )}
          </ChartCard>
          </div>
          <MovementList
            title={t('mobile.recentTx')}
            empty={t('mobile.noRecentTx')}
            openLabel={t('mobile.openMovementDetail')}
            rows={receipts.slice(0, 12).map((row, index) => ({
              id: row.id ?? `${row.currencyCode}-${index}`,
              title: `${row.currencyCode ?? '—'} · ${row.customerName || t('vezne.guestCustomer')}`,
              subtitle: `${row.status || t('mobile.posted')} · ${formatDateTime(row.receiptDate)}`,
              amount: money(Number(row.tryAmount || 0)),
              badge: row.receiptType === 'BUY' ? t('common.buy') : t('common.sell'),
              positive: row.receiptType === 'BUY',
              onOpen: () => openReceiptMovement(row),
            }))}
          />
        </section>
      ) : null}

      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={t('mobile.movementDetail')}
        description={t('mobile.movementDetailHint')}
        size="sm"
        footer={
          <Button variant="outline" onClick={() => setDetail(null)}>
            {t('common.close')}
          </Button>
        }
      >
        {detail ? (
          <dl className="space-y-2 text-sm">
            {[
              { label: t('common.date'), value: detail.date },
              { label: t('common.account'), value: detail.account },
              { label: t('common.currency'), value: detail.currency },
              { label: t('common.amount'), value: detail.amount },
              { label: t('kasa.direction'), value: detail.direction },
              { label: t('common.description'), value: detail.description },
              ...(detail.extra ?? []),
            ].map((item) => (
              <div key={`${item.label}-${item.value}`} className="flex items-start justify-between gap-3 rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-950">
                <dt className="shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">{item.label}</dt>
                <dd className="min-w-0 text-end text-sm font-semibold text-slate-900 dark:text-slate-50">{item.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Modal>

      {resolvingReceipt ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/20 text-sm font-semibold text-white">
          {t('common.loading')}
        </div>
      ) : null}

      <Receipt80mmModal receipt={printReceipt} open={!!printReceipt} onClose={() => setPrintReceipt(null)} />
    </div>
  );
}

const SHORTCUT_TONES = {
  in: {
    card: 'border-emerald-200/80 bg-emerald-50/80 hover:border-emerald-300 hover:bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/70',
    iconWrap: 'bg-emerald-500/15 dark:bg-emerald-400/15',
    icon: 'text-emerald-700 dark:text-emerald-300',
  },
  out: {
    card: 'border-amber-200/80 bg-amber-50/80 hover:border-amber-300 hover:bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/35 dark:hover:border-amber-700 dark:hover:bg-amber-950/60',
    iconWrap: 'bg-amber-500/15 dark:bg-amber-400/15',
    icon: 'text-amber-700 dark:text-amber-300',
  },
  rates: {
    card: 'border-sky-200/80 bg-sky-50/80 hover:border-sky-300 hover:bg-sky-50 dark:border-sky-900/60 dark:bg-sky-950/40 dark:hover:border-sky-700 dark:hover:bg-sky-950/70',
    iconWrap: 'bg-sky-500/15 dark:bg-sky-400/15',
    icon: 'text-sky-700 dark:text-sky-300',
  },
  acct: {
    card: 'border-violet-200/80 bg-violet-50/80 hover:border-violet-300 hover:bg-violet-50 dark:border-violet-900/60 dark:bg-violet-950/40 dark:hover:border-violet-700 dark:hover:bg-violet-950/70',
    iconWrap: 'bg-violet-500/15 dark:bg-violet-400/15',
    icon: 'text-violet-700 dark:text-violet-300',
  },
  cash: {
    card: 'border-teal-200/80 bg-teal-50/80 hover:border-teal-300 hover:bg-teal-50 dark:border-teal-900/60 dark:bg-teal-950/40 dark:hover:border-teal-700 dark:hover:bg-teal-950/70',
    iconWrap: 'bg-teal-500/15 dark:bg-teal-400/15',
    icon: 'text-teal-700 dark:text-teal-300',
  },
  report: {
    card: 'border-indigo-200/80 bg-indigo-50/80 hover:border-indigo-300 hover:bg-indigo-50 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/70',
    iconWrap: 'bg-indigo-500/15 dark:bg-indigo-400/15',
    icon: 'text-indigo-700 dark:text-indigo-300',
  },
} as const;

function ScopeChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold ${
        active
          ? 'bg-amber-500 text-[#0B1120]'
          : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
      }`}
    >
      {children}
    </button>
  );
}

function StatusChip({ label, value, tone }: { label: string; value: string; tone: 'ok' | 'warn' | 'muted' }) {
  const toneClass =
    tone === 'ok'
      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200'
      : tone === 'warn'
        ? 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200'
        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200';
  return (
    <div className={`min-h-9 rounded-xl px-2.5 py-1 ${toneClass}`}>
      <div className="text-[11px] font-semibold">{label}</div>
      <div className="text-base font-extrabold tabular-nums">{value}</div>
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
      <div className="h-auto w-full max-w-full">{children}</div>
    </div>
  );
}

function EmptyChart() {
  const { t } = useTranslation();
  return (
    <p className="rounded-lg bg-slate-50 py-3 text-center text-xs text-slate-500 dark:bg-slate-950 dark:text-slate-400">
      {t('dashboard.noData')}
    </p>
  );
}

function MovementList({
  title,
  empty,
  openLabel,
  rows,
}: {
  title: string;
  empty: string;
  openLabel: string;
  rows: Array<{
    id: string;
    title: string;
    subtitle: string;
    amount: string;
    badge: string;
    positive: boolean;
    onOpen: () => void;
  }>;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
      <div className="mt-1 divide-y divide-slate-200 dark:divide-slate-700">
        {rows.length ? (
          rows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={row.onOpen}
              aria-label={`${openLabel}: ${row.title}`}
              className="flex min-h-11 w-full items-center justify-between gap-2 py-2 text-start transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">{row.title}</div>
                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{row.subtitle}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className={`text-sm font-bold tabular-nums ${row.positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                  {row.amount}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{row.badge}</div>
              </div>
            </button>
          ))
        ) : (
          <p className="py-4 text-sm text-slate-500 dark:text-slate-400">{empty}</p>
        )}
      </div>
    </div>
  );
}

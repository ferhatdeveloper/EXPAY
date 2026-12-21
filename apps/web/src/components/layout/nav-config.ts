import type { ComponentType } from 'react';
import {
  BarChart3,
  Wallet,
  Coins,
  DollarSign,
  FileText,
  CreditCard,
  Users,
  Calculator,
  Settings as SettingsIcon,
  Wrench,
  BookOpen,
  UsersRound,
  SendHorizontal,
  TrendingUp,
} from 'lucide-react';

export type NavItem = {
  key: string;
  to: string;
  permission?: string;
  labelKey?: string;
};

export type NavGroup = {
  key: string;
  icon: ComponentType<{ className?: string }>;
  to?: string;
  labelKey?: string;
  items?: NavItem[];
};

export const NAV_GROUPS: NavGroup[] = [
  { key: 'dashboard', icon: BarChart3, to: '/', labelKey: 'nav.dashboard' },
  { key: 'markets', icon: TrendingUp, to: '/markets', labelKey: 'nav.markets' },
  {
    key: 'vezne',
    icon: Wallet,
    labelKey: 'nav.vezne',
    items: [
      { key: 'receiptCreate', labelKey: 'vezne.receiptCreate', to: '/vezne/receipts/create', permission: 'vezne.receipt.create' },
      { key: 'receiptList', labelKey: 'vezne.receiptList', to: '/vezne/receipts', permission: 'vezne.list' },
      { key: 'transferCreate', labelKey: 'vezne.transfer', to: '/vezne/transfer', permission: 'vezne.transfer.create' },
      { key: 'arbitrage', labelKey: 'nav.arbitrage', to: '/vezne/arbitrage', permission: 'vezne.receipt.create' },
      { key: 'monitor', labelKey: 'vezne.monitor', to: '/vezne/monitor', permission: 'vezne.monitor' },
      { key: 'banknoteCount', labelKey: 'vezne.banknoteCount', to: '/vezne/banknote', permission: 'vezne.banknoteCount' },
      { key: 'balanceReport', labelKey: 'vezne.balanceReport', to: '/vezne/balance', permission: 'vezne.balanceReport' },
    ],
  },
  {
    key: 'gold',
    icon: Coins,
    labelKey: 'nav.goldMenu',
    items: [
      { key: 'goldCounter', labelKey: 'nav.gold', to: '/vezne/gold', permission: 'vezne.receipt.create' },
      { key: 'goldStock', labelKey: 'nav.goldStock', to: '/vezne/gold-stock', permission: 'vezne.receipt.create' },
      { key: 'goldPurchase', labelKey: 'nav.goldPurchase', to: '/vezne/gold-purchase', permission: 'vezne.receipt.create' },
      { key: 'goldDebts', labelKey: 'nav.goldDebts', to: '/vezne/gold-debts', permission: 'customer.balance' },
      { key: 'goldWorkshop', labelKey: 'nav.goldWorkshop', to: '/vezne/gold-workshop', permission: 'vezne.receipt.create' },
      { key: 'goldCount', labelKey: 'nav.goldCount', to: '/vezne/gold-count', permission: 'vezne.receipt.create' },
      { key: 'goldReports', labelKey: 'nav.goldReports', to: '/vezne/gold-reports', permission: 'vezne.list' },
    ],
  },
  {
    key: 'rate',
    icon: DollarSign,
    labelKey: 'nav.rate',
    items: [
      { key: 'dailyInput', labelKey: 'rate.dailyInput', to: '/rate/daily-input', permission: 'rate.update' },
      { key: 'rawFree', labelKey: 'rate.rawFree', to: '/rate/raw-free', permission: 'rate.rawFree' },
      { key: 'free', labelKey: 'rate.free', to: '/rate/free', permission: 'rate.free' },
      { key: 'old', labelKey: 'rate.old', to: '/rate/old', permission: 'rate.old' },
      { key: 'closing', labelKey: 'rate.closing', to: '/rate/closing', permission: 'rate.closing' },
      { key: 'definition', labelKey: 'rate.definition', to: '/rate/definition', permission: 'rate.definition' },
      { key: 'deviation', labelKey: 'rate.deviation', to: '/rate/deviation', permission: 'rateDeviation.report' },
    ],
  },
  {
    key: 'reports',
    icon: FileText,
    labelKey: 'nav.reports',
    items: [
      { key: 'receiptList', labelKey: 'reports.receiptList', to: '/reports/receipt-list', permission: 'report.receiptList' },
      { key: 'dailyDetail', labelKey: 'reports.dailyDetail', to: '/reports/daily-detail', permission: 'report.dailyDetail' },
      { key: 'profitability', labelKey: 'reports.profitability', to: '/reports/profitability', permission: 'report.profitability' },
      { key: 'fifoProfit', labelKey: 'nav.fifoProfit', to: '/reports/fifo-profit', permission: 'report.profitability' },
      { key: 'exchangeXml', labelKey: 'nav.exchangeXml', to: '/reports/exchange-xml', permission: 'report.receiptList' },
      { key: 'commissionIncome', labelKey: 'reports.commissionIncome', to: '/reports/commission-income', permission: 'report.commission' },
      { key: 'personnel', labelKey: 'reports.personnel', to: '/reports/personnel', permission: 'report.personnel' },
      { key: 'cashLedger', labelKey: 'reports.cashLedger', to: '/reports/cash-ledger', permission: 'cash.ledger' },
      { key: 'changes', labelKey: 'reports.changes', to: '/reports/changes', permission: 'change.report' },
    ],
  },
  {
    key: 'cash',
    icon: CreditCard,
    labelKey: 'nav.cash',
    items: [
      { key: 'accounts', labelKey: 'kasa.accounts', to: '/cash/accounts', permission: 'cash.accountNames' },
      { key: 'movements', labelKey: 'kasa.movements', to: '/cash/movements', permission: 'cash.list' },
      { key: 'balances', labelKey: 'kasa.balances', to: '/cash/balances', permission: 'cash.balance' },
    ],
  },
  {
    key: 'customers',
    icon: Users,
    labelKey: 'nav.customers',
    items: [
      { key: 'customersList', labelKey: 'cari.customers', to: '/cari/customers', permission: 'customer.list' },
      { key: 'movements', labelKey: 'cari.movements', to: '/cari/movements', permission: 'customer.list' },
      { key: 'balances', labelKey: 'cari.balances', to: '/cari/balances', permission: 'customer.balance' },
      { key: 'emanet', labelKey: 'cari.emanet', to: '/cari/emanet', permission: 'customer.emanetView' },
    ],
  },
  {
    key: 'accounting',
    icon: Calculator,
    labelKey: 'nav.accounting',
    items: [
      { key: 'accounts', labelKey: 'muhasebe.accounts', to: '/accounting/accounts', permission: 'accounting.account.correct' },
      { key: 'vouchers', labelKey: 'muhasebe.vouchers', to: '/accounting/vouchers', permission: 'accounting.voucher.correct' },
      { key: 'fiscalYears', labelKey: 'muhasebe.fiscalYears', to: '/accounting/fiscal-years', permission: 'accounting.fiscalYear' },
      { key: 'dayEnd', labelKey: 'muhasebe.dayEnd', to: '/accounting/day-end', permission: 'manager.dayEnd' },
    ],
  },
  {
    key: 'queue',
    icon: UsersRound,
    labelKey: 'nav.queue',
    items: [
      { key: 'take', labelKey: 'queue.take', to: '/queue' },
      { key: 'counter', labelKey: 'queue.counter', to: '/counter', permission: 'queue.call' },
      { key: 'display', labelKey: 'queue.display', to: '/display' },
    ],
  },
  {
    key: 'transfer',
    icon: SendHorizontal,
    labelKey: 'nav.transfer',
    items: [
      { key: 'list', labelKey: 'nav.transferList', to: '/transfer' },
      { key: 'new', labelKey: 'nav.transferNew', to: '/transfer/new' },
      { key: 'incoming', labelKey: 'nav.incoming', to: '/transfer/incoming', permission: 'transfer.view' },
    ],
  },
  { key: 'technical', icon: Wrench, to: '/teknik', labelKey: 'nav.technical' },
  { key: 'docs', icon: BookOpen, to: '/docs', labelKey: 'nav.docs' },
  { key: 'settings', icon: SettingsIcon, to: '/settings', labelKey: 'nav.settings' },
  {
    key: 'admin',
    icon: SettingsIcon,
    labelKey: 'nav.admin',
    items: [
      { key: 'users', labelKey: 'admin.users', to: '/admin/users', permission: 'admin.users' },
      { key: 'roles', labelKey: 'admin.roles', to: '/admin/roles', permission: 'admin.roles' },
      { key: 'branches', labelKey: 'admin.branches', to: '/admin/branches', permission: 'admin.branches' },
      { key: 'watchlist', labelKey: 'nav.watchlist', to: '/admin/watchlist', permission: 'vezne.view' },
    ],
  },
];

export function canSeeNavItem(
  user: { roleCode?: string; permissions?: string[] } | null | undefined,
  permission?: string,
) {
  if (!user) return false;
  if (user.roleCode === 'ADMIN') return true;
  if (!permission) return true;
  return (user.permissions ?? []).includes(permission);
}

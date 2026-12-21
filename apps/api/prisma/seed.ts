import {
  PrismaClient,
  RateType,
  RateSource,
  ReceiptType,
  ReceiptStatus,
  UserStatus,
  Country,
  CashDrawerStatus,
  VoucherType,
  CustomerMovementDirection,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// ============================================================
// EXPAY Exchange — Seed (IQD Pivot — Irak pazarı)
// Bu script:
//   1) Tüm tabloları TRUNCATE ... CASCADE yapar
//   2) Demo verisini sıfırdan oluşturur (currency, branch, role, user,
//      customer, exchange rate, cash, vezne receipt, transfer fee rule,
//      money transfer, accounting voucher)
// ============================================================
//
// PIVOT: USD/IQD = 1.310  →  1 USD = 1.310 IQD
//   Tüm kurlar USD bazlıdır; herhangi bir para biriminin IQD değeri:
//     XXX/IQD = (1 / XXX_USD) * USD_IQD_PIVOT
//   (TRY artık referans değildir; TRY kayıtları tutulmaz.)
// ============================================================

const START_TIME = Date.now();

// --- 1) TRUNCATE listesi (tüm modeller) -------------------
const TABLO_LISTESI = [
  'MoneyTransfer', 'TransferFeeRule', 'TransferSequence',
  'CustomerEmanetTransaction', 'CustomerEmanet',
  'CashMovement', 'CashTransaction', 'CashAccount',
  'VezneBanknoteCount', 'VezneTransfer', 'VezneReceipt',
  'VezneReceiptSequence', 'CustomerMovement', 'Customer',
  'AccountingVoucherLine', 'AccountingVoucher',
  'ExchangeRate', 'RateDeviationLog',
  'DayEnd', 'SystemSetting',
  'BackupRecord', 'JobDefinition', 'PhoneDefinition',
  'QueueTicket', 'ChangeAuditLog',
  'UserBranchAssignment', 'RefreshToken',
  'User', 'RolePermission', 'Permission', 'Role',
  'TaxProfile', 'Currency', 'BranchFiscalYear', 'FiscalYear',
  'AccountingAccount', 'Branch', 'CashDrawer',
];

// --- 2) Pivot sabiti --------------------------------------
// 1 USD = 1.310 IQD  →  IQD ana pivot
const USD_IQD_PIVOT = 1.310;

// --- 3) Currency tanımları (TRY KALDIRILDI) -----------------
// 31 currency — TRY pivot'tan çıkarıldı; IQD ana pivot.
const CURRENCIES: Array<{
  code: string;
  name: string;
  symbol: string;
  decimalDigits: number;
  buySpread: number;
  sellSpread: number;
  // USD bazlı kur: 1 USD = ? XXX
  usdRate: number;
}> = [
  // Pivot (IQD) — ana para birimi
  { code: 'IQD', name: 'Iraqi Dinar',         symbol: 'IQD',  decimalDigits: 0, buySpread: 0.0075, sellSpread: 0.0100, usdRate: 1 / USD_IQD_PIVOT },
  { code: 'TRY', name: 'Turkish Lira',        symbol: 'TL',   decimalDigits: 2, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 34.5 },

  // Majör dövizler
  { code: 'USD', name: 'US Dollar',           symbol: '$',    decimalDigits: 2, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 1 },
  { code: 'EUR', name: 'Euro',                symbol: 'EUR',  decimalDigits: 2, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 0.92 },
  { code: 'GBP', name: 'British Pound',       symbol: 'GBP',  decimalDigits: 2, buySpread: 0.0075, sellSpread: 0.0100, usdRate: 0.79 },
  { code: 'CHF', name: 'Swiss Franc',         symbol: 'CHF',  decimalDigits: 2, buySpread: 0.0075, sellSpread: 0.0100, usdRate: 0.88 },
  { code: 'JPY', name: 'Japanese Yen',        symbol: 'JPY',  decimalDigits: 0, buySpread: 0.0075, sellSpread: 0.0100, usdRate: 150.0 },
  { code: 'AUD', name: 'Australian Dollar',   symbol: 'AUD',  decimalDigits: 2, buySpread: 0.0075, sellSpread: 0.0100, usdRate: 1.52 },
  { code: 'CAD', name: 'Canadian Dollar',     symbol: 'CAD',  decimalDigits: 2, buySpread: 0.0075, sellSpread: 0.0100, usdRate: 1.36 },

  // Bölgesel (Irak komşuları + Ortadoğu)
  { code: 'SAR', name: 'Saudi Riyal',         symbol: 'SAR',  decimalDigits: 2, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 3.75 },
  { code: 'AED', name: 'UAE Dirham',          symbol: 'AED',  decimalDigits: 2, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 3.673 },
  { code: 'KWD', name: 'Kuwaiti Dinar',       symbol: 'KWD',  decimalDigits: 3, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 0.307 },
  { code: 'BHD', name: 'Bahraini Dinar',      symbol: 'BHD',  decimalDigits: 3, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 0.376 },
  { code: 'OMR', name: 'Omani Rial',          symbol: 'OMR',  decimalDigits: 3, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 0.385 },
  { code: 'QAR', name: 'Qatari Riyal',        symbol: 'QAR',  decimalDigits: 2, buySpread: 0.0050, sellSpread: 0.0075, usdRate: 3.64 },
  { code: 'IRR', name: 'Iranian Rial',        symbol: 'IRR',  decimalDigits: 0, buySpread: 0.0100, sellSpread: 0.0150, usdRate: 42000 },
  { code: 'JOD', name: 'Jordanian Dinar',     symbol: 'JOD',  decimalDigits: 3, buySpread: 0.0075, sellSpread: 0.0100, usdRate: 0.709 },
  { code: 'LBP', name: 'Lebanese Pound',      symbol: 'LBP',  decimalDigits: 0, buySpread: 0.0150, sellSpread: 0.0200, usdRate: 89500 },
  { code: 'SYP', name: 'Syrian Pound',        symbol: 'SYP',  decimalDigits: 0, buySpread: 0.0150, sellSpread: 0.0200, usdRate: 13000 },
  { code: 'EGP', name: 'Egyptian Pound',      symbol: 'EGP',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0150, usdRate: 48.5 },

  // Asya
  { code: 'CNY', name: 'Chinese Yuan',        symbol: 'CNY',  decimalDigits: 2, buySpread: 0.0075, sellSpread: 0.0100, usdRate: 7.25 },
  { code: 'INR', name: 'Indian Rupee',        symbol: 'INR',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0150, usdRate: 83.5 },
  { code: 'PKR', name: 'Pakistani Rupee',     symbol: 'PKR',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0150, usdRate: 278 },
  { code: 'RUB', name: 'Russian Ruble',       symbol: 'RUB',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0150, usdRate: 92.5 },

  // Avrupa (küçük)
  { code: 'SEK', name: 'Swedish Krona',       symbol: 'SEK',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0125, usdRate: 10.5 },
  { code: 'NOK', name: 'Norwegian Krone',     symbol: 'NOK',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0125, usdRate: 10.7 },
  { code: 'DKK', name: 'Danish Krone',        symbol: 'DKK',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0125, usdRate: 6.85 },
  { code: 'PLN', name: 'Polish Zloty',        symbol: 'PLN',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0125, usdRate: 3.95 },

  // Diğer
  { code: 'AZN', name: 'Azerbaijani Manat',   symbol: 'AZN',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0125, usdRate: 1.7 },
  { code: 'GEL', name: 'Georgian Lari',       symbol: 'GEL',  decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0125, usdRate: 2.65 },
  { code: 'BAM', name: 'Bosnia-Herzegovina Mark', symbol: 'BAM', decimalDigits: 2, buySpread: 0.0100, sellSpread: 0.0125, usdRate: 1.8 },

  // Kıymetli madenler (precious metals) — XAU (altın) ve XAG (gümüş).
  // Bunlar Currency tablosunda Emanet için referans olarak yer alır.
  // 1 USD = 31.1 gram altın (XAU/USD ≈ 3300)  →  1 XAU = 3300 USD  →  usdRate=3300
  // 1 USD = 31.1 gram gümüş (XAG/USD ≈ 30)   →  1 XAG = 30 USD   →  usdRate=30
  { code: 'XAU', name: 'Gold (24K)',          symbol: 'Au',   decimalDigits: 4, buySpread: 0.0150, sellSpread: 0.0200, usdRate: 3300 },
  { code: 'XAG', name: 'Silver',              symbol: 'Ag',   decimalDigits: 4, buySpread: 0.0150, sellSpread: 0.0200, usdRate: 30 },
];

// --- 4) Branch tanımları (IQD pazarı — TRY şubesi YOK) -----
// 6 IQ şube + 1 ana merkez (MAIN = Bağdat HQ).
const BRANCHES: Array<{
  code: string;
  name: string;
  address: string;
  phone: string;
  country: 'IQ';
  timezone: string;
}> = [
  { code: 'MAIN',   name: 'Bağdat Merkez (HQ)',  address: 'Al-Karada, Bağdat',          phone: '+964 770 000 00 01', country: 'IQ', timezone: 'Asia/Baghdad' },
  { code: 'IQ-BGD', name: 'Bağdat Şube',         address: 'Mansour, Bağdat',             phone: '+964 770 000 00 02', country: 'IQ', timezone: 'Asia/Baghdad' },
  { code: 'IQ-ERB', name: 'Erbil Şube',          address: '60m St., Erbil',              phone: '+964 750 000 00 03', country: 'IQ', timezone: 'Asia/Baghdad' },
  { code: 'IQ-BAS', name: 'Basra Şube',          address: 'Al-Ashar, Basra',             phone: '+964 770 000 00 04', country: 'IQ', timezone: 'Asia/Baghdad' },
  { code: 'IQ-NAJ', name: 'Necef Şube',          address: 'Old City, Necef',             phone: '+964 780 000 00 05', country: 'IQ', timezone: 'Asia/Baghdad' },
  { code: 'IQ-KRB', name: 'Kerbela Şube',        address: 'Imam Husayn St., Kerbela',    phone: '+964 770 000 00 06', country: 'IQ', timezone: 'Asia/Baghdad' },
  { code: 'IQ-MOS', name: 'Musul Şube',          address: 'Al-Majmoaa St., Musul',       phone: '+964 770 000 00 07', country: 'IQ', timezone: 'Asia/Baghdad' },
];

// --- 5) Permission listesi ---------------------------------
const PERMISSIONS: Array<{ code: string; module: string; description?: string }> = [
  // dashboard
  { code: 'dashboard.view',           module: 'dashboard' },
  // vezne
  { code: 'vezne.view',               module: 'vezne' },
  { code: 'vezne.receipt.create',     module: 'vezne' },
  { code: 'vezne.receipt.correct',    module: 'vezne' },
  { code: 'vezne.transfer.create',    module: 'vezne' },
  { code: 'vezne.transfer.correct',   module: 'vezne' },
  { code: 'vezne.bulkTransfer',       module: 'vezne' },
  { code: 'vezne.rateControl',        module: 'vezne' },
  { code: 'vezne.monitor',            module: 'vezne' },
  { code: 'vezne.banknoteCount',      module: 'vezne' },
  { code: 'vezne.list',               module: 'vezne' },
  { code: 'vezne.balanceReport',      module: 'vezne' },
  { code: 'vezne.receiptTransfer',    module: 'vezne' },
  { code: 'vezne.receiptPost',        module: 'vezne' },
  // rate
  { code: 'rate.rawFree',             module: 'rate' },
  { code: 'rate.free',                module: 'rate' },
  { code: 'rate.old',                 module: 'rate' },
  { code: 'rate.closing',             module: 'rate' },
  { code: 'rate.definition',          module: 'rate' },
  { code: 'rate.update',              module: 'rate' },
  { code: 'rate.view',                module: 'rate' },
  // report
  { code: 'report.receiptList',       module: 'report' },
  { code: 'report.dailyDetail',       module: 'report' },
  { code: 'report.profitability',     module: 'report' },
  { code: 'report.commission',        module: 'report' },
  { code: 'report.personnel',         module: 'report' },
  { code: 'report.view',              module: 'report' },
  // cash
  { code: 'cash.account.create',      module: 'cash' },
  { code: 'cash.account.correct',     module: 'cash' },
  { code: 'cash.movement.create',     module: 'cash' },
  { code: 'cash.movement.correct',    module: 'cash' },
  { code: 'cash.ledger',              module: 'cash' },
  { code: 'cash.list',                module: 'cash' },
  { code: 'cash.detail',              module: 'cash' },
  { code: 'cash.balance',             module: 'cash' },
  { code: 'cash.accountNames',        module: 'cash' },
  { code: 'cash.view',                module: 'cash' },
  // customer
  { code: 'customer.create',          module: 'customer' },
  { code: 'customer.correct',         module: 'customer' },
  { code: 'customer.movement.create', module: 'customer' },
  { code: 'customer.movement.correct', module: 'customer' },
  { code: 'customer.list',            module: 'customer' },
  { code: 'customer.detail',          module: 'customer' },
  { code: 'customer.balance',         module: 'customer' },
  { code: 'customer.view',            module: 'customer' },
  { code: 'customer.emanetView',      module: 'customer' },
  { code: 'customer.emanetCreate',    module: 'customer' },
  { code: 'customer.emanetExit',      module: 'customer' },
  { code: 'customer.emanetRelease',   module: 'customer' },
  { code: 'customer.emanetAdjust',    module: 'customer' },
  // accounting
  { code: 'accounting.account.create', module: 'accounting' },
  { code: 'accounting.account.correct', module: 'accounting' },
  { code: 'accounting.voucher.create',  module: 'accounting' },
  { code: 'accounting.voucher.correct', module: 'accounting' },
  { code: 'accounting.openingVoucher',  module: 'accounting' },
  { code: 'accounting.closingVoucher',  module: 'accounting' },
  { code: 'accounting.fiscalYear',      module: 'accounting' },
  { code: 'accounting.ledger',          module: 'accounting' },
  { code: 'accounting.view',            module: 'accounting' },
  // admin
  { code: 'admin.users',             module: 'admin' },
  { code: 'admin.roles',             module: 'admin' },
  { code: 'admin.branches',          module: 'admin' },
  { code: 'admin.systemSettings',    module: 'admin' },
  // settings
  { code: 'settings.view',           module: 'settings' },
  { code: 'settings.update',         module: 'settings' },
  // queue & customer display
  { code: 'customerDisplay.view',    module: 'queue' },
  { code: 'queue.create',            module: 'queue' },
  { code: 'queue.call',              module: 'queue' },
  { code: 'queue.complete',          module: 'queue' },
  // transfer (yeni)
  { code: 'transfer.view',           module: 'transfer' },
  { code: 'transfer.create',         module: 'transfer' },
  { code: 'transfer.payout',         module: 'transfer' },
  { code: 'transfer.cancel',         module: 'transfer' },
  { code: 'transfer.manage',         module: 'transfer' },
];

// --- 6) Rol tanımları + atama kuralları --------------------
interface RoleSeed {
  code: string;
  name: string;
  description: string;
  permissionPrefixes?: string[];
  permissionCodes?: string[];
  allPermissions?: boolean;
}

const ROLES: RoleSeed[] = [
  {
    code: 'ADMIN',
    name: 'Administrator',
    description: 'Tüm yetkiler',
    allPermissions: true,
  },
  {
    code: 'VEZNE',
    name: 'Veznedar',
    description: 'Vezne ve kur işlemleri',
    permissionPrefixes: ['vezne.', 'rate.view', 'customer.view', 'customer.create'],
    permissionCodes: ['dashboard.view', 'customer.emanetCreate', 'customer.emanetExit', 'transfer.create', 'transfer.view'],
  },
  {
    code: 'MUHASEBE',
    name: 'Muhasebeci',
    description: 'Rapor ve muhasebe',
    permissionPrefixes: ['report.', 'accounting.', 'cash.view', 'dashboard.view'],
  },
  {
    code: 'TRANSFER_OPERATOR',
    name: 'Transfer Operasyon',
    description: 'Para transferi operasyonu',
    permissionPrefixes: ['transfer.', 'customer.view', 'dashboard.view'],
  },
  {
    code: 'DENETMEN',
    name: 'Denetmen',
    description: 'Read-only tüm modüller',
    permissionPrefixes: [],
    permissionCodes: [],
  },
];

// --- 7) Customer tanımları ---------------------------------
// 10 IQ müşteri (Arapça/Kürtçe isim) + 5 TR müşteri (TR vatandaşı gönderici için).
const CUSTOMERS: Array<{
  code: string;
  fullName: string;
  phone: string;
  taxNumber?: string;
  nid?: string; // National ID (IQ için)
  address: string;
  branchCode: string;
}> = [
  // IQ müşteriler (Arapça / Kürtçe isimler) — 10
  { code: 'CUST-001', fullName: 'Karim Al-Saadi',     phone: '+964 770 111 11 11', nid: 'IQ19901234501', address: 'Al-Karada, Bağdat',      branchCode: 'MAIN' },
  { code: 'CUST-002', fullName: 'Yusuf Al-Husseini',  phone: '+964 770 222 22 12', nid: 'IQ19850812022', address: 'Mansour, Bağdat',        branchCode: 'IQ-BGD' },
  { code: 'CUST-003', fullName: 'Omar Al-Mahdi',      phone: '+964 770 333 33 13', nid: 'IQ19920315003', address: 'Kadhimiya, Bağdat',      branchCode: 'IQ-BGD' },
  { code: 'CUST-004', fullName: 'Ali Barzani',        phone: '+964 750 444 44 14', nid: 'IQ19871210004', address: '60m St., Erbil',         branchCode: 'IQ-ERB' },
  { code: 'CUST-005', fullName: 'Hawre Talabani',     phone: '+964 750 555 55 15', nid: 'IQ19901122005', address: 'Salahaddin, Erbil',      branchCode: 'IQ-ERB' },
  { code: 'CUST-006', fullName: 'Layla Hassan',       phone: '+964 750 666 66 16', nid: 'IQ19950608006', address: 'Soran, Erbil',           branchCode: 'IQ-ERB' },
  { code: 'CUST-007', fullName: 'Nadia Al-Basri',     phone: '+964 770 777 77 17', nid: 'IQ19930717007', address: 'Al-Ashar, Basra',        branchCode: 'IQ-BAS' },
  { code: 'CUST-008', fullName: 'Khalid Al-Najjar',   phone: '+964 770 888 88 18', nid: 'IQ19881028008', address: 'Old Basra',              branchCode: 'IQ-BAS' },
  { code: 'CUST-009', fullName: 'Rezhin Hassan',      phone: '+964 770 999 99 19', nid: 'IQ19920505009', address: 'Sulaimani Center',       branchCode: 'IQ-ERB' },
  { code: 'CUST-010', fullName: 'Aram Khoshaba',      phone: '+964 770 101 10 20', nid: 'IQ19860229010', address: 'Duhok Main Road',        branchCode: 'IQ-MOS' },

  // TR müşteriler (TR vatandaşı gönderici) — 5
  { code: 'CUST-011', fullName: 'Ahmet Yılmaz',       phone: '+90 532 111 11 01', taxNumber: '11111111110', address: 'Kadıköy, İstanbul',  branchCode: 'MAIN' },
  { code: 'CUST-012', fullName: 'Mehmet Demir',       phone: '+90 533 222 22 02', taxNumber: '22222222220', address: 'Beşiktaş, İstanbul', branchCode: 'MAIN' },
  { code: 'CUST-013', fullName: 'Ayşe Kaya',          phone: '+90 534 333 33 03', taxNumber: '33333333330', address: 'Kızılay, Ankara',    branchCode: 'IQ-BGD' },
  { code: 'CUST-014', fullName: 'Fatma Çelik',        phone: '+90 535 444 44 04', taxNumber: '44444444440', address: 'Çankaya, Ankara',    branchCode: 'IQ-ERB' },
  { code: 'CUST-015', fullName: 'Ali Öztürk',         phone: '+90 536 555 55 05', taxNumber: '55555555550', address: 'Konak, İzmir',       branchCode: 'IQ-BAS' },
];

// ============================================================
// Yardımcı fonksiyonlar
// ============================================================
function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min: number, max: number, digits = 4): number {
  const v = Math.random() * (max - min) + min;
  const p = Math.pow(10, digits);
  return Math.round(v * p) / p;
}

function pickRandom<T>(arr: T[]): T {
  return arr[randomInt(0, arr.length - 1)];
}

function randomDateInRange(startISO: string, endISO: string): Date {
  const start = new Date(startISO).getTime();
  const end = new Date(endISO).getTime();
  // İş günleri için 09:00 - 18:00 arası
  const ts = randomInt(start, end);
  const d = new Date(ts);
  d.setHours(randomInt(9, 18), randomInt(0, 59), randomInt(0, 59), 0);
  return d;
}

/** 1 USD = ? IQD */
const USD_IQD_RATE = USD_IQD_PIVOT;

/** XXX/IQD = (XXX/USD_RATE) * USD_IQD_PIVOT  (örn. EUR/IQD = (1/0.92) * 1.310) */
function pivotRateIQD(usdRate: number): number {
  return (1 / usdRate) * USD_IQD_PIVOT;
}

// ============================================================
// MAIN
// ============================================================
async function main(): Promise<void> {
  // --- 1) TRUNCATE ------------------------------------------
  for (const t of TABLO_LISTESI) {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${t}" RESTART IDENTITY CASCADE;`);
  }
  console.log(`✓ Truncated all tables`);

  // --- 2) CURRENCIES (TRY YOK) -----------------------------
  await prisma.currency.createMany({
    data: CURRENCIES.map((c) => ({
      code: c.code,
      name: c.name,
      symbol: c.symbol,
      decimalDigits: c.decimalDigits,
      buySpread: c.buySpread,
      sellSpread: c.sellSpread,
      active: true,
    })),
  });
  console.log(`✓ ${CURRENCIES.length} currencies seeded (IQD pivot, TRY tanımlı)`);

  // --- 3) BRANCHES (7 IQ şube) -----------------------------
  const branchMap = new Map<string, string>();
  for (const b of BRANCHES) {
    const created = await prisma.branch.create({
      data: {
        code: b.code,
        name: b.name,
        address: b.address,
        phone: b.phone,
        country: Country.IQ,
        timezone: b.timezone,
        active: true,
      },
    });
    branchMap.set(b.code, created.id);
  }
  console.log(`✓ ${BRANCHES.length} IQ şubeleri seeded`);

  // --- 4) PERMISSIONS ---------------------------------------
  for (const p of PERMISSIONS) {
    await prisma.permission.create({
      data: { code: p.code, module: p.module, description: p.description ?? null },
    });
  }
  const allPerms = await prisma.permission.findMany();
  const permByCode = new Map<string, string>();
  for (const p of allPerms) permByCode.set(p.code, p.id);

  // --- 5) ROLES + role_permission ---------------------------
  const dashboardViewId = permByCode.get('dashboard.view') ?? null;
  const customerViewId = permByCode.get('customer.view') ?? null;
  const cashViewId = permByCode.get('cash.view') ?? null;
  const rateViewId = permByCode.get('rate.view') ?? null;
  const emanetCreateId = permByCode.get('customer.emanetCreate') ?? null;
  const emanetExitId = permByCode.get('customer.emanetExit') ?? null;
  const transferCreateId = permByCode.get('transfer.create') ?? null;
  const transferViewId = permByCode.get('transfer.view') ?? null;
  const transferPermIds = ['transfer.view', 'transfer.create', 'transfer.payout', 'transfer.cancel', 'transfer.manage']
    .map((c) => permByCode.get(c))
    .filter((x): x is string => Boolean(x));

  for (const role of ROLES) {
    const created = await prisma.role.create({
      data: {
        code: role.code,
        name: role.name,
        description: role.description,
        isSystem: true,
        active: true,
      },
    });

    const idsToAssign: string[] = [];
    if (role.allPermissions) {
      idsToAssign.push(...allPerms.map((p) => p.id));
      for (const p of allPerms) {
        if (p.code.endsWith('.view') && !idsToAssign.includes(p.id)) idsToAssign.push(p.id);
      }
    } else if (role.code === 'DENETMEN') {
      for (const p of allPerms) {
        if (p.code.endsWith('.view')) idsToAssign.push(p.id);
      }
    } else if (role.code === 'VEZNE') {
      for (const p of allPerms) {
        if (p.code.startsWith('vezne.')) idsToAssign.push(p.id);
      }
      if (rateViewId) idsToAssign.push(rateViewId);
      if (customerViewId) idsToAssign.push(customerViewId);
      // R-13 fix: veznedar yeni müşteri açabilmeli (inline-create)
      const customerCreateId = permByCode.get('customer.create');
      if (customerCreateId) idsToAssign.push(customerCreateId);
      if (dashboardViewId) idsToAssign.push(dashboardViewId);
      if (emanetCreateId) idsToAssign.push(emanetCreateId);
      if (emanetExitId) idsToAssign.push(emanetExitId);
      if (transferCreateId) idsToAssign.push(transferCreateId);
      if (transferViewId) idsToAssign.push(transferViewId);
    } else if (role.code === 'MUHASEBE') {
      for (const p of allPerms) {
        if (p.code.startsWith('report.') || p.code.startsWith('accounting.')) idsToAssign.push(p.id);
      }
      if (cashViewId) idsToAssign.push(cashViewId);
      if (dashboardViewId) idsToAssign.push(dashboardViewId);
    } else if (role.code === 'TRANSFER_OPERATOR') {
      for (const id of transferPermIds) idsToAssign.push(id);
      if (customerViewId) idsToAssign.push(customerViewId);
      if (dashboardViewId) idsToAssign.push(dashboardViewId);
    }

    const unique = Array.from(new Set(idsToAssign));
    if (unique.length > 0) {
      await prisma.rolePermission.createMany({
        data: unique.map((pid) => ({ roleId: created.id, permissionId: pid })),
      });
    }
  }
  console.log(`✓ ${ROLES.length} roles + ${allPerms.length} permissions seeded`);

  // --- 6) USERS ---------------------------------------------
  const adminRole = await prisma.role.findUnique({ where: { code: 'ADMIN' } });
  const vezneRole = await prisma.role.findUnique({ where: { code: 'VEZNE' } });
  const muhasebeRole = await prisma.role.findUnique({ where: { code: 'MUHASEBE' } });
  const transferRole = await prisma.role.findUnique({ where: { code: 'TRANSFER_OPERATOR' } });

  if (!adminRole || !vezneRole || !muhasebeRole || !transferRole) {
    throw new Error('Rol oluşturulamadı');
  }

  const allBranchIds = Array.from(branchMap.values());
  const mainBranchId = branchMap.get('MAIN')!;
  const iqBgdId = branchMap.get('IQ-BGD')!;

  const adminPwd = await bcrypt.hash('admin123', 10);
  const veznePwd = await bcrypt.hash('vezne123', 10);
  const muhasebePwd = await bcrypt.hash('muhasebe123', 10);
  const transferPwd = await bcrypt.hash('transfer123', 10);

  const adminUser = await prisma.user.create({
    data: {
      username: 'admin',
      fullName: 'System Administrator',
      email: 'admin@doviz.local',
      passwordHash: adminPwd,
      roleId: adminRole.id,
      language: 'tr',
      status: UserStatus.ACTIVE,
    },
  });
  await prisma.userBranchAssignment.createMany({
    data: allBranchIds.map((bid) => ({ userId: adminUser.id, branchId: bid, isDefault: bid === mainBranchId })),
  });

  const adminIqUser = await prisma.user.create({
    data: {
      username: 'admin_iq',
      fullName: 'IQ Branch Admin',
      email: 'admin_iq@doviz.local',
      passwordHash: adminPwd,
      roleId: adminRole.id,
      language: 'ar',
      status: UserStatus.ACTIVE,
    },
  });
  await prisma.userBranchAssignment.createMany({
    data: allBranchIds.map((bid) => ({ userId: adminIqUser.id, branchId: bid, isDefault: bid === iqBgdId })),
  });

  const vezneIqUser = await prisma.user.create({
    data: {
      username: 'vezne_iq',
      fullName: 'Bağdat Veznedar',
      passwordHash: veznePwd,
      roleId: vezneRole.id,
      language: 'ar',
      status: UserStatus.ACTIVE,
    },
  });
  await prisma.userBranchAssignment.createMany({
    data: allBranchIds.map((bid) => ({ userId: vezneIqUser.id, branchId: bid, isDefault: bid === iqBgdId })),
  });

  const muhasebeUser = await prisma.user.create({
    data: {
      username: 'muhasebe',
      fullName: 'Muhasebe Sorumlusu',
      passwordHash: muhasebePwd,
      roleId: muhasebeRole.id,
      language: 'tr',
      status: UserStatus.ACTIVE,
    },
  });
  await prisma.userBranchAssignment.createMany({
    data: allBranchIds.map((bid) => ({ userId: muhasebeUser.id, branchId: bid, isDefault: bid === mainBranchId })),
  });

  const transferUser = await prisma.user.create({
    data: {
      username: 'transfer_op',
      fullName: 'Transfer Operator',
      passwordHash: transferPwd,
      roleId: transferRole.id,
      language: 'tr',
      status: UserStatus.ACTIVE,
    },
  });
  await prisma.userBranchAssignment.createMany({
    data: [mainBranchId, iqBgdId].map((bid) => ({ userId: transferUser.id, branchId: bid, isDefault: bid === mainBranchId })),
  });

  console.log(`✓ 5 users seeded (IQ pazarı için)`);

  // --- 7) CUSTOMERS (10 IQ + 5 TR) -------------------------
  const customerIdByCode = new Map<string, string>();
  for (const c of CUSTOMERS) {
    const branchId = branchMap.get(c.branchCode);
    if (!branchId) continue;
    const created = await prisma.customer.create({
      data: {
        branchId,
        code: c.code,
        fullName: c.fullName,
        phone: c.phone,
        taxNumber: c.taxNumber ?? null,
        address: c.address,
        active: true,
      },
    });
    customerIdByCode.set(c.code, created.id);
  }
  console.log(`✓ ${CUSTOMERS.length} customers seeded (10 IQ + 5 TR)`);

  // --- 8) EXCHANGE RATES (USD/IQD pivot) -------------------
  // Tüm kurlar USD bazlı pivot'tan türetiliyor. Her şube × currency × rateType.
  const rateTypeList: RateType[] = [RateType.FREE, RateType.RAW_FREE];
  const currencyCodes = CURRENCIES.map((c) => c.code);
  const rateRows: Array<{
    branchId: string;
    currencyCode: string;
    rateType: RateType;
    buyRate: number;
    sellRate: number;
    rawBuyRate: number;
    rawSellRate: number;
  }> = [];

  for (const [, branchId] of branchMap) {
    for (const code of currencyCodes) {
      const def = CURRENCIES.find((c) => c.code === code);
      if (!def) continue;
      const usdRate = def.usdRate; // 1 USD = usdRate XXX
      const _iqdPerUnit = pivotRateIQD(usdRate); // 1 XXX = ? IQD (referans)

      // Piyasa (RAW_FREE) kuru: 1 XXX = ? IQD
      const rawBuy = _iqdPerUnit;
      const rawSell = _iqdPerUnit;

      // FREE kur: spread uygulanmış (bizim alış / satış)
      const freeBuy = rawBuy * (1 - def.buySpread);
      const freeSell = rawSell * (1 + def.sellSpread);

      rateRows.push({
        branchId,
        currencyCode: code,
        rateType: RateType.FREE,
        buyRate: round8(freeBuy),
        sellRate: round8(freeSell),
        rawBuyRate: round8(rawBuy),
        rawSellRate: round8(rawSell),
      });
      rateRows.push({
        branchId,
        currencyCode: code,
        rateType: RateType.RAW_FREE,
        buyRate: round8(rawBuy),
        sellRate: round8(rawSell),
        rawBuyRate: round8(rawBuy),
        rawSellRate: round8(rawSell),
      });
    }
  }

  await prisma.exchangeRate.createMany({
    data: rateRows.map((row) => ({
      branchId: row.branchId,
      currencyCode: row.currencyCode,
      rateType: row.rateType,
      buyRate: row.buyRate,
      sellRate: row.sellRate,
      rawBuyRate: row.rawBuyRate,
      rawSellRate: row.rawSellRate,
      effectiveAt: new Date('2026-09-01T08:00:00Z'),
      createdById: adminUser.id,
      source: RateSource.RAW_FREE,
    })),
  });
  console.log(`✓ ${rateRows.length} exchange rates (USD/IQD pivot, IQD referans)`);

  // --- 9) CASH DRAWER + CASH ACCOUNT -----------------------
  // Her şube için 1 IQD drawer + 1 USD drawer + 1 EUR drawer.
  // IQD pivot olduğu için IQD cash account zorunlu (TRY kasası kaldırıldı).
  const cashDrawerMap = new Map<string, Map<string, string>>();
  const cashAccountMap = new Map<string, Map<string, string>>();

  for (const b of BRANCHES) {
    const branchId = branchMap.get(b.code)!;
    const drawerMap = new Map<string, string>();
    const accountMap = new Map<string, string>();

    for (const ccy of ['IQD', 'USD', 'EUR']) {
      const drawer = await prisma.cashDrawer.create({
        data: {
          branchId,
          code: `D-${ccy}`,
          name: `${b.name} - ${ccy} Vezne`,
          status: CashDrawerStatus.OPEN,
          openingBalance: ccy === 'IQD' ? 100_000_000 : 50_000,
          closingBalance: ccy === 'IQD' ? 100_000_000 : 50_000,
          openedAt: new Date('2026-09-01T08:00:00Z'),
        },
      });
      drawerMap.set(ccy, drawer.id);

      const account = await prisma.cashAccount.create({
        data: {
          branchId,
          code: `K-${ccy}`,
          name: `${b.name} - ${ccy} Kasa`,
          currencyCode: ccy,
          active: true,
        },
      });
      accountMap.set(ccy, account.id);

      // Açılış cash transaction
      await prisma.cashTransaction.create({
        data: {
          branchId,
          cashAccountId: account.id,
          currencyCode: ccy,
          debit: ccy === 'IQD' ? 100_000_000 : 50_000,
          credit: 0,
          description: 'Açılış bakiyesi',
          refType: 'OPENING',
          txnDate: new Date('2026-09-01T08:00:00Z'),
        },
      });
    }

    cashDrawerMap.set(b.code, drawerMap);
    cashAccountMap.set(b.code, accountMap);
  }
  console.log(`✓ ${BRANCHES.length * 3} cash accounts + drawers seeded (IQD pivot)`);

  // --- 10) VEZNE RECEIPTS — 120 adet (USD/IQD) -------------
  // 60 BUY  : müşteri USD satıyor, IQD alıyor (USD kasaya +, IQD kasadan -)
  // 60 SELL : müşteri IQD satıyor, USD alıyor (IQD kasaya +, USD kasadan -)
  // Tüm amount'lar pozitif.
  const receiptRows: Array<{
    branchId: string;
    cashDrawerId: string;
    userId: string;
    receiptNo: string;
    receiptType: ReceiptType;
    currencyCode: string;
    foreignAmount: number;
    rate: number;
    tryAmount: number; // sütun adı korunuyor; anlamı: IQD pivot değeri
    customerId: string | null;
    customerName: string | null;
    description: string;
    status: ReceiptStatus;
    receiptDate: Date;
  }> = [];

  const allCustomerIds = Array.from(customerIdByCode.values());

  // Rate hesaplama: 1 USD = 1.310 IQD (USD_IQD_RATE)
  // BUY: customer USD satıyor → USD foreignAmount, IQD tryAmount (= USD * USD_IQD_RATE)
  // SELL: customer IQD satıyor → IQD foreignAmount, IQD tryAmount (= IQD * 1)

  for (let i = 0; i < 60; i++) {
    // BUY: müşteri USD satıyor (50 - 5000 USD)
    const usdAmount = randomFloat(50, 5000, 2);
    const rate = USD_IQD_RATE; // 1 USD = 1.310 IQD
    const iqdAmount = round4(usdAmount * rate);

    const branchCode = pickRandom(BRANCHES.map((b) => b.code));
    const branchId = branchMap.get(branchCode)!;
    // USD drawer (müşteri USD veriyor, USD kasaya giriyor)
    const usdDrawerId = cashDrawerMap.get(branchCode)!.get('USD')!;
    const userId = branchCode === 'MAIN' || branchCode === 'IQ-BGD' ? vezneIqUser.id : adminUser.id;
    const customerId = pickRandom(allCustomerIds);
    const customer = CUSTOMERS.find((c) => customerIdByCode.get(c.code) === customerId);
    const date = randomDateInRange('2026-09-01T09:00:00Z', '2026-09-05T18:00:00Z');

    receiptRows.push({
      branchId,
      cashDrawerId: usdDrawerId,
      userId,
      receiptNo: `R-20260905-${String(i + 1).padStart(4, '0')}`,
      receiptType: ReceiptType.BUY,
      currencyCode: 'USD',
      foreignAmount: usdAmount, // pozitif (USD)
      rate,
      tryAmount: iqdAmount, // pozitif (IQD pivot değeri)
      customerId,
      customerName: customer?.fullName ?? null,
      description: `USD alış — ${iqdAmount.toLocaleString('tr-TR')} IQD`,
      status: ReceiptStatus.POSTED,
      receiptDate: date,
    });
  }

  for (let i = 0; i < 60; i++) {
    // SELL: müşteri IQD satıyor (100.000 - 5.000.000 IQD)
    const iqdAmount = randomFloat(100_000, 5_000_000, 0);
    const usdReceived = round4(iqdAmount / USD_IQD_RATE); // müşteriye verilen USD

    const branchCode = pickRandom(BRANCHES.map((b) => b.code));
    const branchId = branchMap.get(branchCode)!;
    const iqdDrawerId = cashDrawerMap.get(branchCode)!.get('IQD')!;
    const userId = branchCode === 'MAIN' || branchCode === 'IQ-BGD' ? vezneIqUser.id : adminUser.id;
    const customerId = pickRandom(allCustomerIds);
    const customer = CUSTOMERS.find((c) => customerIdByCode.get(c.code) === customerId);
    const date = randomDateInRange('2026-09-01T09:00:00Z', '2026-09-05T18:00:00Z');

    receiptRows.push({
      branchId,
      cashDrawerId: iqdDrawerId,
      userId,
      receiptNo: `R-20260905-${String(60 + i + 1).padStart(4, '0')}`,
      receiptType: ReceiptType.SELL,
      currencyCode: 'IQD',
      foreignAmount: iqdAmount, // pozitif (IQD)
      rate: 1 / USD_IQD_RATE, // 1 IQD = 0.763 USD
      tryAmount: iqdAmount, // pozitif (IQD pivot değeri, aynı döviz)
      customerId,
      customerName: customer?.fullName ?? null,
      description: `IQD satış — ${usdReceived.toLocaleString('en-US', { maximumFractionDigits: 2 })} USD`,
      status: ReceiptStatus.POSTED,
      receiptDate: date,
    });
  }

  // VezneReceiptSequence güncelle
  const seqMap = new Map<string, number>();
  for (const r of receiptRows) {
    const dateKey = new Date(r.receiptDate).toISOString().slice(0, 10);
    const key = `${r.branchId}|${dateKey}`;
    const cur = seqMap.get(key) ?? 0;
    seqMap.set(key, cur + 1);
  }
  for (const [key, lastNumber] of seqMap) {
    const [branchId, dateStr] = key.split('|');
    await prisma.vezneReceiptSequence.create({
      data: {
        branchId,
        date: new Date(`${dateStr}T00:00:00Z`),
        lastNumber,
      },
    });
  }

  for (const r of receiptRows) {
    const created = await prisma.vezneReceipt.create({
      data: {
        branchId: r.branchId,
        cashDrawerId: r.cashDrawerId,
        userId: r.userId,
        receiptNo: r.receiptNo,
        receiptType: r.receiptType,
        currencyCode: r.currencyCode,
        foreignAmount: r.foreignAmount,
        rate: r.rate,
        tryAmount: r.tryAmount,
        customerId: r.customerId,
        customerName: r.customerName,
        description: r.description,
        status: r.status,
        receiptDate: r.receiptDate,
        postedAt: r.receiptDate,
      },
    });

    if (r.customerId) {
      // BUY: müşteri USD sattı (USD bakiyesi azaldı → CREDIT'de artı), IQD aldı (IQD bakiyesi arttı → CREDIT)
      //      Tek yön: customer USD üzerinden
      // SELL: müşteri IQD sattı (IQD bakiyesi azaldı → DEBIT), USD aldı (USD bakiyesi arttı)
      const cmDirection = r.receiptType === ReceiptType.BUY ? CustomerMovementDirection.CREDIT : CustomerMovementDirection.DEBIT;
      await prisma.customerMovement.create({
        data: {
          branchId: r.branchId,
          customerId: r.customerId,
          userId: r.userId,
          currencyCode: r.currencyCode,
          direction: cmDirection,
          amount: r.foreignAmount,
          foreignAmount: r.foreignAmount,
          foreignCurrency: r.currencyCode,
          rate: r.rate,
          refType: 'VEZNE_RECEIPT',
          refId: created.id,
          description: r.description,
          movementDate: r.receiptDate,
        },
      });
    }
  }
  console.log(`✓ ${receiptRows.length} vezne receipts (USD/IQD pivot, tümü pozitif)`);

  // --- 11) ACCOUNTING VOUCHERS (her receipt için) ----------
  const accountingAccountMap = new Map<string, string>();
  const accDefs: Array<{ code: string; name: string; type: string }> = [
    { code: '100', name: 'Kasa',                  type: 'ASSET' },
    { code: '102', name: 'Bankalar',              type: 'ASSET' },
    { code: '120', name: 'Alıcılar',              type: 'ASSET' },
    { code: '320', name: 'Satıcılar',             type: 'LIABILITY' },
    { code: '360', name: 'Ödenecek Vergi',        type: 'LIABILITY' },
    { code: '361', name: 'CBK (Iraq Tax)',        type: 'LIABILITY' },
    { code: '397', name: 'Sayım Farkı',           type: 'EXPENSE' },
    { code: '500', name: 'Sermaye',               type: 'EQUITY' },
    { code: '600', name: 'Yurtiçi Satışlar',      type: 'INCOME' },
    { code: '601', name: 'Yurtdışı Satışlar',     type: 'INCOME' },
    { code: '602', name: 'Komisyon Geliri',       type: 'INCOME' },
    { code: '646', name: 'Kur Farkı Gelir',       type: 'INCOME' },
    { code: '656', name: 'Kur Farkı Gider',       type: 'EXPENSE' },
    { code: '760', name: 'Genel Yönetim Giderleri', type: 'EXPENSE' },
  ];
  for (const a of accDefs) {
    const created = await prisma.accountingAccount.create({
      data: {
        code: a.code,
        name: a.name,
        type: a.type,
        currencyCode: 'IQD', // varsayılan pivot
        active: true,
      },
    });
    accountingAccountMap.set(a.code, created.id);
  }

  // Her receipt için 1 voucher + 2 satır (borç/alacak) — IQD cinsinden.
  const kasa100 = accountingAccountMap.get('100')!;
  const yurtici600 = accountingAccountMap.get('600')!;
  const yurtdisi601 = accountingAccountMap.get('601')!;

  let voucherCounter = 0;
  for (const r of receiptRows) {
    voucherCounter++;
    const voucherNo = `V-20260905-${String(voucherCounter).padStart(5, '0')}`;
    // Bağdat/Erbil/Basra → yurtiçi (Irak içi); diğerleri yurtdışı
    const incomeAccount = ['MAIN', 'IQ-BGD', 'IQ-ERB', 'IQ-BAS', 'IQ-NAJ', 'IQ-KRB', 'IQ-MOS']
      .includes(BRANCHES.find((b) => branchMap.get(b.code) === r.branchId)?.code ?? '')
      ? yurtici600
      : yurtdisi601;

    const voucher = await prisma.accountingVoucher.create({
      data: {
        branchId: r.branchId,
        voucherNo,
        voucherType: VoucherType.NORMAL,
        voucherDate: r.receiptDate,
        description: `${r.receiptNo} - ${r.description}`,
        totalDebit: r.tryAmount,
        totalCredit: r.tryAmount,
        userId: r.userId,
        postedAt: r.receiptDate,
      },
    });

    await prisma.accountingVoucherLine.createMany({
      data: [
        {
          voucherId: voucher.id,
          accountId: kasa100,
          currencyCode: 'IQD',
          debit: r.tryAmount,
          credit: 0,
          description: `${r.receiptNo} kasa`,
        },
        {
          voucherId: voucher.id,
          accountId: incomeAccount,
          currencyCode: 'IQD',
          debit: 0,
          credit: r.tryAmount,
          description: `${r.receiptNo} gelir`,
        },
      ],
    });
  }
  console.log(`✓ ${voucherCounter} accounting vouchers (IQD cinsinden)`);

  // --- 12) TRANSFER FEE RULES (USD/IQD, IQD) ----------------
  const transferFeeRuleData = [
    { currencyCode: 'USD', channel: 'CASH_PICKUP'  as const, feeFixed: 5,     feePercent: 1.5, minAmount: 0,    maxAmount: null },
    { currencyCode: 'USD', channel: 'BANK_ACCOUNT' as const, feeFixed: 3,     feePercent: 1.0, minAmount: 0,    maxAmount: null },
    { currencyCode: 'USD', channel: 'WALLET'       as const, feeFixed: 2,     feePercent: 0.5, minAmount: 0,    maxAmount: null },
    { currencyCode: 'EUR', channel: 'CASH_PICKUP'  as const, feeFixed: 5,     feePercent: 1.5, minAmount: 0,    maxAmount: null },
    { currencyCode: 'IQD', channel: 'CASH_PICKUP'  as const, feeFixed: 5000,  feePercent: 0.5, minAmount: 0,    maxAmount: null },
  ];

  for (const rule of transferFeeRuleData) {
    await prisma.transferFeeRule.create({
      data: {
        branchId: null, // global kural
        currencyCode: rule.currencyCode,
        channel: rule.channel,
        feeFixed: rule.feeFixed,
        feePercent: rule.feePercent,
        minAmount: rule.minAmount,
        maxAmount: rule.maxAmount,
        active: true,
      },
    });
  }
  console.log(`✓ ${transferFeeRuleData.length} transfer fee rules (IQD/USD örnekleri)`);

  // --- 13) MONEY TRANSFERS (30 adet) -----------------------
  const kycImageBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
  const transferAmounts = [100, 500, 1000, 2500, 5000];
  const payoutMethods = ['CASH_PICKUP', 'BANK_ACCOUNT', 'WALLET'] as const;
  const KYC_THRESHOLD = 5000;

  // statusPool: 8 PAID_OUT, 15 POSTED, 7 DRAFT
  const statusPool: Array<'PAID_OUT' | 'POSTED' | 'DRAFT'> = [
    'PAID_OUT', 'PAID_OUT', 'PAID_OUT', 'PAID_OUT', 'PAID_OUT',
    'PAID_OUT', 'PAID_OUT', 'PAID_OUT',
    'POSTED', 'POSTED', 'POSTED', 'POSTED', 'POSTED',
    'POSTED', 'POSTED', 'POSTED', 'POSTED', 'POSTED',
    'POSTED', 'POSTED', 'POSTED', 'POSTED', 'POSTED',
    'DRAFT', 'DRAFT', 'DRAFT', 'DRAFT', 'DRAFT',
    'DRAFT', 'DRAFT',
  ];

  const receiverCountries = ['IQ', 'TR', 'IR', 'AE', 'SA'];
  const receiverCities: Record<string, string[]> = {
    IQ: ['Bağdat', 'Erbil', 'Basra', 'Necef', 'Musul'],
    TR: ['İstanbul', 'Ankara', 'İzmir'],
    IR: ['Tahran', 'Meşhed'],
    AE: ['Dubai', 'Abu Dabi'],
    SA: ['Riyad', 'Cidde'],
  };

  let transferCounter = 0;
  for (const method of payoutMethods) {
    for (const amount of transferAmounts) {
      for (let dup = 0; dup < 2; dup++) {
        if (transferCounter >= 30) break;

        const status = statusPool[transferCounter] ?? 'POSTED';
        const useKyc = amount >= KYC_THRESHOLD && transferCounter % 5 !== 0;

        const branchId = pickRandom([mainBranchId, iqBgdId, branchMap.get('IQ-ERB')!, branchMap.get('IQ-BAS')!]);
        const senderId = pickRandom(allCustomerIds);
        const date = randomDateInRange('2026-09-01T09:00:00Z', '2026-09-05T18:00:00Z');
        const transferNo = `MT-20260905-${String(transferCounter + 1).padStart(5, '0')}`;

        // Pivot IQD: payoutAmount = amount * USD_IQD_RATE
        const payoutAmount = +(amount * USD_IQD_RATE).toFixed(4);
        const feeTotal = +(((amount * 1.5) / 100) + 5).toFixed(4);

        const recvCountry = pickRandom(receiverCountries);
        const recvCity = pickRandom(receiverCities[recvCountry] ?? ['Bağdat']);

        transferCounter++;
        await prisma.moneyTransfer.create({
          data: {
            branchId,
            userId: transferUser.id,
            transferNo,
            currencyCode: 'USD',
            amount: amount,
            feeFixed: 5,
            feePercent: 1.5,
            feeTotal,
            feeIncluded: false,
            payoutAmount,
            payoutCurrency: 'IQD',
            appliedRate: USD_IQD_RATE,
            channel: method,
            status: status as never,
            senderId,
            receiverFullName: `Recipient ${transferCounter}`,
            receiverPhone: `+964 770 ${String(transferCounter).padStart(3, '0')} 00 00`,
            receiverCountry: recvCountry,
            receiverCity: recvCity,
            idDocumentType: useKyc ? 'PASSPORT' : null,
            idDocumentNumber: useKyc ? `P${String(transferCounter).padStart(7, '0')}` : null,
            idDocumentImage: useKyc ? kycImageBase64 : null,
            idDocumentMime: useKyc ? 'image/png' : null,
            idCapturedAt: useKyc ? date : null,
            pickupCode: method === 'CASH_PICKUP' ? `PU-${String(transferCounter).padStart(5, '0')}` : null,
            postedAt: status !== 'DRAFT' ? date : null,
            paidOutAt: status === 'PAID_OUT' ? date : null,
            notes: `${method} transfer ${amount} USD → ${recvCity}`,
          },
        });
      }
    }
  }
  console.log(`✓ ${transferCounter} money transfers (USD→IQD pivot, alıcı IQ/TR/IR/AE/SA)`);

  // --- 14) FISCAL YEAR --------------------------------------
  const fy2026 = await prisma.fiscalYear.create({
    data: {
      year: 2026,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-12-31'),
      active: true,
    },
  });
  for (const [, branchId] of branchMap) {
    await prisma.branchFiscalYear.create({
      data: { branchId, fiscalYearId: fy2026.id, isCurrent: true },
    });
  }

  // --- 15) TAX PROFILES (IQ CBK — IQ pazarı vergi yapısı) --
  const taxProfiles = [
    { country: Country.IQ, currencyCode: 'IQD', cbkRate: 0.01, minAmount: 1000,  exempted: false, active: true,  description: 'IQ IQD CBK %1' },
    { country: Country.IQ, currencyCode: 'USD', cbkRate: 0.01, minAmount: 100,   exempted: false, active: true,  description: 'IQ USD CBK %1' },
    { country: Country.IQ, currencyCode: 'EUR', cbkRate: 0.01, minAmount: 100,   exempted: false, active: true,  description: 'IQ EUR CBK %1' },
    { country: Country.IQ, currencyCode: 'GBP', cbkRate: 0.01, minAmount: 100,   exempted: false, active: true,  description: 'IQ GBP CBK %1' },
    { country: Country.IQ, currencyCode: 'IRR', cbkRate: 0.01, minAmount: 100000, exempted: false, active: true,  description: 'IQ IRR CBK %1' },
  ];
  for (const p of taxProfiles) {
    await prisma.taxProfile.create({ data: p });
  }
  console.log(`✓ ${taxProfiles.length} tax profiles (IQ CBK pivot)`);

  // --- 16) EMANET (30 emanet: 5 currency × altın/gümüş dahil)
  // Currency: USD, EUR, IQD, SAR, AED + XAU (altın) + XAG (gümüş)
  // kind: CURRENCY | PRECIOUS_METAL
  const emanetRows = [
    // 10 USD emanet
    ...Array(10).fill(0).map((_, i) => ({
      customerId: pickRandom(allCustomerIds),
      currency: 'USD',
      kind: 'CURRENCY',
      initialAmount: randomFloat(500, 20000, 2),
      unit: 'PIECE',
      entryRate: randomFloat(1.30, 1.32, 4), // 1 USD = ~1.31 IQD
    })),
    // 5 EUR emanet
    ...Array(5).fill(0).map((_, i) => ({
      customerId: pickRandom(allCustomerIds),
      currency: 'EUR',
      kind: 'CURRENCY',
      initialAmount: randomFloat(200, 10000, 2),
      unit: 'PIECE',
      entryRate: randomFloat(1.40, 1.45, 4),
    })),
    // 5 IQD emanet
    ...Array(5).fill(0).map((_, i) => ({
      customerId: pickRandom(allCustomerIds),
      currency: 'IQD',
      kind: 'CURRENCY',
      initialAmount: randomFloat(500000, 5000000, 0),
      unit: 'PIECE',
      entryRate: 1,
    })),
    // 5 SAR emanet
    ...Array(5).fill(0).map((_, i) => ({
      customerId: pickRandom(allCustomerIds),
      currency: 'SAR',
      kind: 'CURRENCY',
      initialAmount: randomFloat(1000, 50000, 2),
      unit: 'PIECE',
      entryRate: randomFloat(0.34, 0.36, 4),
    })),
    // 3 altın emanet (XAU)
    ...Array(3).fill(0).map((_, i) => ({
      customerId: pickRandom(allCustomerIds),
      currency: 'XAU',
      kind: 'PRECIOUS_METAL',
      metalType: 'GOLD_24K',
      weightGrams: randomFloat(10, 250, 2),
      purity: 0.999,
      initialAmount: randomFloat(10, 250, 2),
      unit: 'GRAM',
      entryRate: randomFloat(75000, 80000, 2), // 1 gr altın = ~77.500 IQD
    })),
    // 2 gümüş emanet (XAG)
    ...Array(2).fill(0).map((_, i) => ({
      customerId: pickRandom(allCustomerIds),
      currency: 'XAG',
      kind: 'PRECIOUS_METAL',
      metalType: 'SILVER_999',
      weightGrams: randomFloat(100, 1000, 2),
      purity: 0.999,
      initialAmount: randomFloat(100, 1000, 2),
      unit: 'GRAM',
      entryRate: randomFloat(950, 1050, 2), // 1 gr gümüş = ~1000 IQD
    })),
  ];

  let emanetCounter = 0;
  for (const e of emanetRows) {
    emanetCounter++;
    const branchId = (await prisma.customer.findUnique({ where: { id: e.customerId } }))!.branchId;
    const referenceNo = `EMT-2026-${String(emanetCounter).padStart(5, '0')}`;
    const initialAmount = e.initialAmount;
    const entryRate = e.entryRate;
    const iqdEquivalent = +(initialAmount * entryRate).toFixed(4);

    await prisma.customerEmanet.create({
      data: {
        branchId,
        customerId: e.customerId,
        currency: e.currency,
        kind: e.kind as never,
        metalType: (e as any).metalType ?? null,
        weightGrams: (e as any).weightGrams ?? null,
        purity: (e as any).purity ?? null,
        initialAmount,
        currentAmount: initialAmount,
        unit: e.unit,
        entryRate,
        entryTRYEquivalent: iqdEquivalent, // sütun adı TRY ama anlamı IQD
        currentTRYEquivalent: iqdEquivalent,
        referenceNo,
        openedBy: adminUser.id,
        status: 'OPEN',
      },
    });
  }
  console.log(`✓ ${emanetCounter} emanet seeded (5 currency + altın/gümüş)`);

  // --- DONE ------------------------------------------------
  const elapsed = ((Date.now() - START_TIME) / 1000).toFixed(2);
  console.log(`✓ Seed completed in ${elapsed}s — IQD pivot, ${BRANCHES.length} IQ şube`);
}

// ----- helpers -----
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
function round8(n: number): number {
  return Math.round(n * 100000000) / 100000000;
}

main()
  .catch((e) => {
    console.error(e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });

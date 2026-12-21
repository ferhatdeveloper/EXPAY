import { formatDateTime, formatFixed, formatIqd, formatRate } from '@/lib/format';

export interface PrintableReceipt {
  id?: string;
  branchId?: string;
  receiptNo: string;
  receiptType: 'BUY' | 'SELL';
  currencyCode: string;
  foreignAmount: string | number;
  rate: string | number;
  tryAmount: string | number;
  feeTotal?: string | number | null;
  feeIncluded?: boolean | null;
  feePercent?: string | number | null;
  customerName?: string | null;
  customerPhone?: string | null;
  idType?: string | null;
  idNumber?: string | null;
  description?: string | null;
  status?: string | null;
  receiptDate: string;
  user?: { fullName?: string | null; username?: string | null } | null;
  cashDrawer?: { code?: string | null; name?: string | null } | null;
  customer?: { fullName?: string | null } | null;
  purity?: string | number | null;
  fineGrams?: string | number | null;
  fireGrams?: string | number | null;
  laborIqd?: string | number | null;
  productLabel?: string | null;
  quoteCurrency?: string | null;
}

export interface ReceiptOfficeInfo {
  officeName: string;
  branchName?: string;
  address?: string;
  phone?: string;
  phone2?: string;
}

export interface Receipt80Labels {
  buy: string;
  sell: string;
  receiptNo: string;
  date: string;
  type: string;
  cashier: string;
  drawer: string;
  customer: string;
  phone: string;
  id: string;
  guest: string;
  currency: string;
  quantity: string;
  rate: string;
  equivalent: string;
  grams?: string;
  purity?: string;
  unitPrice?: string;
  total?: string;
  fineGrams?: string;
  fireGrams?: string;
  labor?: string;
  product?: string;
  fee: string;
  feeIncluded: string;
  feeExcluded: string;
  received: string;
  given: string;
  description: string;
  customerSign: string;
  cashierSign: string;
  thanks: string;
  voided: string;
  corrected: string;
  status: string;
}

export interface ReceiptLine {
  label: string;
  value: string;
}

export interface ReceiptSlipModel {
  office: ReceiptOfficeInfo;
  title: string;
  stamp?: string;
  meta: ReceiptLine[];
  party: ReceiptLine[];
  amounts: ReceiptLine[];
  received: string[];
  given: string[];
  description?: string;
  labels: Receipt80Labels;
  dir: 'ltr' | 'rtl';
}

function isMetal(code: string) {
  return code === 'XAU' || code === 'XAG';
}

function moneyFx(amount: number, currency: string) {
  if (isMetal(currency)) return `${formatFixed(amount, 4)} g ${currency}`;
  return `${formatFixed(amount, 2)} ${currency}`;
}

function moneyIqd(amount: number, currency = 'IQD') {
  const code = String(currency || 'IQD').toUpperCase();
  if (code === 'TRY') return `${formatFixed(amount, 2)} TRY`;
  return `${formatIqd(amount)} ${code === 'IQD' ? 'IQD' : code}`;
}

export function buildReceiptSlip(
  receipt: PrintableReceipt,
  office: ReceiptOfficeInfo,
  labels: Receipt80Labels,
  dir: 'ltr' | 'rtl' = 'ltr',
): ReceiptSlipModel {
  const foreign = Number(receipt.foreignAmount) || 0;
  const rate = Number(receipt.rate) || 0;
  const quote = String(receipt.quoteCurrency || 'IQD').toUpperCase();
  const iqd = quote === 'TRY' ? Number(Number(receipt.tryAmount) || 0) : Math.round(Number(receipt.tryAmount) || 0);
  const fee = quote === 'TRY' ? Number(Number(receipt.feeTotal ?? 0) || 0) : Math.round(Number(receipt.feeTotal ?? 0) || 0);
  const money = (amount: number) => moneyIqd(amount, quote);
  const included = Boolean(receipt.feeIncluded);
  const isBuy = receipt.receiptType === 'BUY';
  const customer = receipt.customerName || receipt.customer?.fullName || labels.guest;
  const cashier = receipt.user?.fullName || receipt.user?.username || '—';
  const drawer = receipt.cashDrawer?.name || receipt.cashDrawer?.code;

  const received: string[] = [];
  const given: string[] = [];
  if (isBuy) {
    received.push(moneyFx(foreign, receipt.currencyCode));
    if (fee > 0 && !included) received.push(money(fee));
    given.push(money(iqd));
  } else {
    received.push(money(iqd));
    if (fee > 0 && !included) received.push(money(fee));
    given.push(moneyFx(foreign, receipt.currencyCode));
  }

  const stamp =
    receipt.status === 'VOIDED' ? labels.voided : receipt.status === 'CORRECTED' ? labels.corrected : undefined;

  return {
    office,
    title: isBuy ? labels.buy : labels.sell,
    stamp,
    meta: [
      { label: labels.receiptNo, value: receipt.receiptNo },
      { label: labels.date, value: formatDateTime(receipt.receiptDate) },
      { label: labels.type, value: isBuy ? labels.buy : labels.sell },
      { label: labels.cashier, value: cashier },
      ...(drawer ? [{ label: labels.drawer, value: drawer }] : []),
    ],
    party: [
      { label: labels.customer, value: customer },
      ...(receipt.customerPhone ? [{ label: labels.phone, value: receipt.customerPhone }] : []),
      ...(receipt.idNumber
        ? [{ label: labels.id, value: `${receipt.idType ?? ''} ${receipt.idNumber}`.trim() }]
        : []),
    ],
    amounts: isMetal(receipt.currencyCode)
      ? [
          { label: labels.currency, value: receipt.currencyCode },
          ...(receipt.productLabel ? [{ label: labels.product ?? 'Product', value: receipt.productLabel }] : []),
          { label: labels.grams ?? labels.quantity, value: `${formatFixed(foreign, 4)} g` },
          {
            label: labels.purity ?? 'Purity',
            value: formatFixed(Number(receipt.purity ?? 1), 4),
          },
          ...(Number(receipt.fireGrams) > 0
            ? [{ label: labels.fireGrams ?? 'Fire', value: `${formatFixed(Number(receipt.fireGrams), 4)} g` }]
            : []),
          {
            label: labels.fineGrams ?? 'Fine g',
            value: `${formatFixed(Number(receipt.fineGrams ?? foreign * Number(receipt.purity ?? 1)), 4)} g`,
          },
          { label: labels.unitPrice ?? labels.rate, value: `${formatRate(rate)} ${quote}/g` },
          ...(Number(receipt.laborIqd) > 0
            ? [{ label: labels.labor ?? 'Labor', value: money(Number(receipt.laborIqd)) }]
            : []),
          { label: labels.total ?? labels.equivalent, value: money(iqd) },
        ]
      : [
          { label: labels.currency, value: receipt.currencyCode },
          { label: labels.quantity, value: formatFixed(foreign, 2) },
          { label: labels.rate, value: formatRate(rate) },
          { label: labels.equivalent, value: money(iqd) },
          {
            label: labels.fee,
            value: fee > 0 ? `${money(fee)} · ${included ? labels.feeIncluded : labels.feeExcluded}` : money(0),
          },
        ],
    received,
    given,
    description: receipt.description?.trim() || undefined,
    labels,
    dir,
  };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rowsHtml(lines: ReceiptLine[]) {
  return lines
    .map(
      (line) =>
        `<div class="row"><span>${escapeHtml(line.label)}</span><strong>${escapeHtml(line.value)}</strong></div>`,
    )
    .join('');
}

export function receiptSlipHtml(slip: ReceiptSlipModel) {
  const phones = [slip.office.phone, slip.office.phone2].filter(Boolean).join(' · ');
  return `<!doctype html>
<html lang="tr" dir="${slip.dir}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(slip.meta[0]?.value ?? 'Fiş')}</title>
  <style>
    @page { size: 80mm auto; margin: 0; }
    html, body { width: 80mm; margin: 0; padding: 0; background: #fff; color: #000; }
    .slip {
      width: 72mm;
      margin: 0 auto;
      padding: 3mm 1mm 8mm;
      font-family: "Courier New", Courier, monospace;
      font-size: 11px;
      line-height: 1.35;
    }
    .center { text-align: center; }
    .office { font-size: 14px; font-weight: 700; letter-spacing: 0.04em; }
    .muted { font-size: 10px; }
    .rule { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
    .title { font-size: 13px; font-weight: 700; margin: 4px 0; }
    .stamp { font-size: 12px; font-weight: 700; margin-top: 4px; }
    .row { display: flex; justify-content: space-between; gap: 6px; }
    .row span { flex: 0 0 42%; }
    .row strong { flex: 1; text-align: end; font-weight: 700; word-break: break-word; }
    .block-title { font-weight: 700; margin-bottom: 2px; }
    .sign { display: flex; justify-content: space-between; gap: 8px; margin-top: 14px; }
    .sign div { width: 46%; text-align: center; }
    .sign .line { border-top: 1px solid #000; margin-top: 18px; padding-top: 3px; }
    .thanks { margin-top: 10px; text-align: center; font-size: 10px; }
  </style>
</head>
<body>
  <article class="slip">
    <div class="center">
      <div class="office">${escapeHtml(slip.office.officeName)}</div>
      ${slip.office.branchName ? `<div>${escapeHtml(slip.office.branchName)}</div>` : ''}
      ${slip.office.address ? `<div class="muted">${escapeHtml(slip.office.address)}</div>` : ''}
      ${phones ? `<div class="muted">${escapeHtml(phones)}</div>` : ''}
    </div>
    <hr class="rule" />
    <div class="center title">${escapeHtml(slip.title)}</div>
    ${slip.stamp ? `<div class="center stamp">${escapeHtml(slip.stamp)}</div>` : ''}
    ${rowsHtml(slip.meta)}
    <hr class="rule" />
    ${rowsHtml(slip.party)}
    <hr class="rule" />
    ${rowsHtml(slip.amounts)}
    <hr class="rule" />
    <div class="block-title">${escapeHtml(slip.labels.received)}</div>
    ${slip.received.map((item) => `<div class="row"><span></span><strong>${escapeHtml(item)}</strong></div>`).join('')}
    <div class="block-title" style="margin-top:4px">${escapeHtml(slip.labels.given)}</div>
    ${slip.given.map((item) => `<div class="row"><span></span><strong>${escapeHtml(item)}</strong></div>`).join('')}
    ${
      slip.description
        ? `<hr class="rule" /><div class="block-title">${escapeHtml(slip.labels.description)}</div><div>${escapeHtml(slip.description)}</div>`
        : ''
    }
    <div class="sign">
      <div><div class="line">${escapeHtml(slip.labels.customerSign)}</div></div>
      <div><div class="line">${escapeHtml(slip.labels.cashierSign)}</div></div>
    </div>
    <div class="thanks">${escapeHtml(slip.labels.thanks)}</div>
  </article>
</body>
</html>`;
}

export function printReceipt80mm(slip: ReceiptSlipModel) {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const frameWindow = iframe.contentWindow;
  const frameDocument = iframe.contentDocument ?? frameWindow?.document;
  if (!frameWindow || !frameDocument) {
    iframe.remove();
    return false;
  }

  frameDocument.open();
  frameDocument.write(receiptSlipHtml(slip));
  frameDocument.close();

  const cleanup = () => {
    window.setTimeout(() => iframe.remove(), 800);
  };
  frameWindow.addEventListener('afterprint', cleanup);
  window.setTimeout(() => {
    frameWindow.focus();
    frameWindow.print();
    cleanup();
  }, 250);
  return true;
}

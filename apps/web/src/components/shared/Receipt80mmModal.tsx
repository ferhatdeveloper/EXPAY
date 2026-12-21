import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Printer } from 'lucide-react';
import { toast } from 'sonner';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useSettingsStore } from '@/stores/settings-store';
import { RTL_LANGUAGES } from '@doviz/i18n';
import { useBranchId } from '@/hooks/use-branch-id';
import {
  buildReceiptSlip,
  printReceipt80mm,
  type PrintableReceipt,
  type Receipt80Labels,
} from '@/lib/receipt-80mm';

interface BranchLite {
  id: string;
  name: string;
  address?: string | null;
  phone?: string | null;
}

export function Receipt80mmModal({
  receipt,
  open,
  onClose,
}: {
  receipt: PrintableReceipt | null;
  open: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const selectedBranchId = useBranchId();
  const branchId = receipt?.branchId || selectedBranchId;
  const officeName = useSettingsStore((s) => s.officeName);
  const phone = useSettingsStore((s) => s.phone);
  const phone2 = useSettingsStore((s) => s.phone2);

  const branchesQ = useQuery({
    queryKey: ['branches-all'],
    queryFn: () => api.get('/branches').then((r) => (Array.isArray(r.data) ? r.data : r.data?.items ?? []) as BranchLite[]),
    enabled: open,
  });

  const labels = useMemo<Receipt80Labels>(
    () => ({
      buy: t('common.buy'),
      sell: t('common.sell'),
      receiptNo: t('vezne.receiptNo'),
      date: t('common.date'),
      type: t('vezne.type'),
      cashier: t('vezne.veznedar'),
      drawer: t('vezne.vezne'),
      customer: t('vezne.customer'),
      phone: t('common.phone'),
      id: t('vezne.idSnapshot'),
      guest: t('vezne.guestCustomer'),
      currency: t('common.currency'),
      quantity: t('vezne.foreignAmount'),
      rate: t('common.rate'),
      equivalent: t('vezne.iqdEquivalent'),
      grams: t('gold.grams'),
      purity: t('gold.purity'),
      unitPrice: t('gold.unitPrice'),
      total: t('gold.iqdAmount'),
      fineGrams: t('gold.fineGrams'),
      fireGrams: t('gold.fireGrams'),
      labor: t('gold.labor'),
      product: t('gold.product'),
      fee: t('vezne.receiptFee'),
      feeIncluded: t('vezne.receiptFeeInternal'),
      feeExcluded: t('vezne.receiptFeeExternal'),
      received: t('vezne.receiptReceived'),
      given: t('vezne.receiptGiven'),
      description: t('common.description'),
      customerSign: t('vezne.customerSign'),
      cashierSign: t('vezne.cashierSign'),
      thanks: t('vezne.receiptThanks'),
      voided: t('status.voided'),
      corrected: t('status.corrected'),
      status: t('common.status'),
    }),
    [t],
  );

  const slip = useMemo(() => {
    if (!receipt) return null;
    const branch = (branchesQ.data ?? []).find((item) => item.id === branchId);
    const dir = (RTL_LANGUAGES as readonly string[]).includes(i18n.language) ? 'rtl' : 'ltr';
    return buildReceiptSlip(
      receipt,
      {
        officeName: officeName?.trim() || 'EXPAY Exchange',
        branchName: branch?.name,
        address: branch?.address ?? undefined,
        phone: phone || branch?.phone || undefined,
        phone2: phone2 || undefined,
      },
      labels,
      dir,
    );
  }, [receipt, branchesQ.data, branchId, officeName, phone, phone2, labels, i18n.language]);

  const handlePrint = () => {
    if (!slip) return;
    const ok = printReceipt80mm(slip);
    if (!ok) toast.error(t('vezne.receiptPrintBlocked'));
  };

  return (
    <Modal
      open={open && !!receipt}
      onClose={onClose}
      title={t('vezne.receiptPrintTitle')}
      description={t('vezne.receiptPrintHint')}
      size="receipt"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button className="bg-blue-600 text-white hover:bg-blue-700" onClick={handlePrint}>
            <Printer className="mr-2 h-4 w-4" />
            {t('vezne.printReceipt80')}
          </Button>
        </>
      }
    >
      {slip ? (
        <div className="flex justify-center bg-gray-100 p-3 dark:bg-slate-950">
          <article
            dir={slip.dir}
            className="w-[80mm] bg-white px-[3mm] py-[3mm] font-mono text-[11px] leading-snug text-black shadow-sm"
          >
            <div className="text-center">
              <div className="text-sm font-bold tracking-wide">{slip.office.officeName}</div>
              {slip.office.branchName ? <div>{slip.office.branchName}</div> : null}
              {slip.office.address ? <div className="text-[10px]">{slip.office.address}</div> : null}
              {[slip.office.phone, slip.office.phone2].filter(Boolean).length ? (
                <div className="text-[10px]">{[slip.office.phone, slip.office.phone2].filter(Boolean).join(' · ')}</div>
              ) : null}
            </div>
            <div className="my-2 border-t border-dashed border-black" />
            <div className="text-center text-[13px] font-bold">{slip.title}</div>
            {slip.stamp ? <div className="text-center text-xs font-bold">{slip.stamp}</div> : null}
            {slip.meta.map((line) => (
              <div key={line.label} className="flex justify-between gap-2">
                <span>{line.label}</span>
                <strong className="text-end">{line.value}</strong>
              </div>
            ))}
            <div className="my-2 border-t border-dashed border-black" />
            {slip.party.map((line) => (
              <div key={line.label} className="flex justify-between gap-2">
                <span>{line.label}</span>
                <strong className="text-end">{line.value}</strong>
              </div>
            ))}
            <div className="my-2 border-t border-dashed border-black" />
            {slip.amounts.map((line) => (
              <div key={line.label} className="flex justify-between gap-2">
                <span>{line.label}</span>
                <strong className="text-end">{line.value}</strong>
              </div>
            ))}
            <div className="my-2 border-t border-dashed border-black" />
            <div className="font-bold">{slip.labels.received}</div>
            {slip.received.map((item) => (
              <div key={item} className="text-end font-bold">
                {item}
              </div>
            ))}
            <div className="mt-1 font-bold">{slip.labels.given}</div>
            {slip.given.map((item) => (
              <div key={item} className="text-end font-bold">
                {item}
              </div>
            ))}
            {slip.description ? (
              <>
                <div className="my-2 border-t border-dashed border-black" />
                <div className="font-bold">{slip.labels.description}</div>
                <div>{slip.description}</div>
              </>
            ) : null}
            <div className="mt-4 flex justify-between gap-3 text-center">
              <div className="w-[46%] border-t border-black pt-1">{slip.labels.customerSign}</div>
              <div className="w-[46%] border-t border-black pt-1">{slip.labels.cashierSign}</div>
            </div>
            <div className="mt-3 text-center text-[10px]">{slip.labels.thanks}</div>
          </article>
        </div>
      ) : null}
    </Modal>
  );
}

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronRight,
  ArrowLeftRight,
  DollarSign,
  ShieldCheck,
  RotateCcw,
  Check,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast as sonnerToast } from 'sonner';
import { PageInfoButton } from '@/components/shared/PageInfoButton';

type Step = 'pick' | 'form' | 'done';
type Service = 'BUY' | 'SELL' | 'TRANSFER' | 'OTHER';

interface QueueTicket {
  id: string;
  code: string;
  serviceType: string;
  priority: string;
  branchId: string;
  createdAt: string;
}

/**
 * Sıra Alma Ekranı (kiosk/dokunmatik tablet).
 * - 3 adım: servis seç → iletişim (opsiyonel) → bilet yazdır
 * - Bittiğinde animasyonlu dev "Sıra Numaranız" + barkod/QR
 */
export function QueueTakePage() {
  const { t, i18n } = useTranslation();
  const [step, setStep] = useState<Step>('pick');
  const [service, setService] = useState<Service | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [ticket, setTicket] = useState<QueueTicket | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [branchId, setBranchId] = useState<string | null>(null);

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
        /* kiosk için ops. */
      }
    })();
  }, []);

  async function submit() {
    if (!service) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        serviceType: service,
        customerName: name || undefined,
        phone: phone || undefined,
      };
      const url = branchId
        ? `/api/queue/ticket/${branchId}`
        : '/api/queue/ticket';
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message ?? `HTTP ${res.status}`);
      }
      const tk: QueueTicket = await res.json();
      setTicket(tk);
      setStep('done');
      sonnerToast.success(`${t('queue.queueCreatedToast')}: ${tk.code}`);
    } catch (e: any) {
      setError(e?.message ?? t('queue.ticketCreateError'));
      sonnerToast.error(e?.message ?? t('queue.ticketCreateError'));
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep('pick');
    setService(null);
    setName('');
    setPhone('');
    setTicket(null);
    setError(null);
  }

  if (step === 'done' && ticket) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-blue-600 via-blue-500 to-cyan-600 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_transparent_20%,_rgba(0,0,0,0.15)_80%)]" />
        <div className="relative z-10 mx-4 w-full max-w-3xl rounded-3xl bg-white/10 p-6 text-center shadow-2xl backdrop-blur-md sm:mx-auto sm:p-16">
          <motion.p
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-lg font-bold uppercase tracking-[0.2em] text-blue-100 sm:text-3xl sm:tracking-[0.4em]"
          >
            {t('queue.yourNumber')}
          </motion.p>
          <motion.p
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 200, delay: 0.1 }}
            className="my-6 font-black leading-none tracking-tighter text-white text-6xl sm:my-10 sm:text-[10rem]"
          >
            {ticket.code}
          </motion.p>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="text-lg font-bold sm:text-3xl"
          >
            {t('queue.followScreen')}
          </motion.p>
          {ticket.serviceType && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="mt-4 inline-block rounded-full bg-white/20 px-6 py-2 text-xl font-bold"
            >
              {ticket.serviceType === 'BUY'
                ? t('status.buy')
                : ticket.serviceType === 'SELL'
                  ? t('status.sell')
                  : ticket.serviceType === 'TRANSFER'
                    ? t('status.transfer')
                    : ticket.serviceType === 'OTHER'
                      ? t('queue.other')
                      : ticket.serviceType}
            </motion.div>
          )}
          <div className="mt-12 flex justify-center gap-4">
            <button
              onClick={reset}
              className="flex items-center gap-2 rounded-2xl bg-white px-6 py-3 text-lg font-black text-blue-600 shadow-2xl transition-transform hover:scale-105 sm:px-8 sm:py-4 sm:text-2xl"
            >
              <RotateCcw className="h-6 w-6" /> {t('queue.newQueue')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 text-white sm:p-8 lg:p-12">
      <div className="mb-6 flex items-center justify-end gap-2">
        <PageInfoButton variant="header" />
        <select
          value={i18n.language.split('-')[0]}
          onChange={(e) => void i18n.changeLanguage(e.target.value)}
          className="rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-label={t('common.language')}
        >
          <option value="tr">Türkçe</option>
          <option value="en">English</option>
          <option value="ar">العربية</option>
          <option value="ku">Kurmancî</option>
          <option value="ckb">سۆرانی</option>
          <option value="fa">فارسی</option>
        </select>
      </div>
      <AnimatePresence mode="wait">
        {step === 'pick' && (
          <motion.div
            key="pick"
            initial={{ opacity: 0, x: -40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            className="mx-auto max-w-6xl"
          >
            <div className="mb-8 text-center sm:mb-12">
              <h1 className="text-3xl font-black tracking-tight sm:text-6xl lg:text-7xl">
                {t('queue.askQueueTitle')}
              </h1>
              <p className="mt-3 text-base text-slate-400 sm:mt-4 sm:text-2xl">
                {t('queue.pickService')}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {SERVICE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                return (
                  <motion.button
                    key={opt.v}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      setService(opt.v);
                      setStep('form');
                    }}
                    className={`group relative overflow-hidden rounded-3xl bg-gradient-to-br ${opt.color} p-5 text-start shadow-2xl sm:p-10 lg:p-12`}
                  >
                    <div className="absolute inset-0 bg-white/0 transition-colors group-hover:bg-white/5" />
                    <Icon className="mb-3 h-10 w-10 text-white drop-shadow-md sm:mb-6 sm:h-20 sm:w-20" />
                    <p className="text-2xl font-black sm:text-4xl lg:text-5xl">{t(`queue.${opt.key}`)}</p>
                    <p className="mt-1 pe-8 text-sm text-white/80 sm:mt-2 sm:text-xl">{t(`queue.${opt.descKey}`)}</p>
                    <ChevronRight className="ltr-flip absolute end-4 top-4 h-6 w-6 text-white/60 transition-transform group-hover:translate-x-1 sm:end-8 sm:top-8 sm:h-10 sm:w-10" />
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}

        {step === 'form' && (
          <motion.div
            key="form"
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            className="mx-auto max-w-3xl"
          >
            <button
              onClick={() => setStep('pick')}
              className="mb-6 text-xl text-slate-400 hover:text-white"
            >
              {t('queue.backToPick')}
            </button>
            <h2 className="mb-2 text-3xl font-black sm:text-5xl">{t('queue.yourInfo')}</h2>
            <p className="mb-6 text-base text-slate-400 sm:mb-10 sm:text-xl">
              {t('queue.yourInfoDesc')}
            </p>
            <div className="space-y-6">
              <div>
                <label className="mb-3 block text-base font-medium sm:text-xl">{t('queue.yourName')}</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-2xl border-2 border-slate-700 bg-slate-800 px-4 py-3 text-base text-white focus:border-blue-500 focus:outline-none sm:px-6 sm:py-5 sm:text-2xl"
                  placeholder={t('queue.yourNamePlaceholder')}
                />
              </div>
              <div>
                <label className="mb-3 block text-base font-medium sm:text-xl">{t('queue.yourPhone')}</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-2xl border-2 border-slate-700 bg-slate-800 px-4 py-3 text-base text-white focus:border-blue-500 focus:outline-none sm:px-6 sm:py-5 sm:text-2xl"
                  placeholder={t('queue.yourPhonePlaceholder')}
                  inputMode="tel"
                />
              </div>
              {error && (
                <div className="rounded-xl border border-rose-700 bg-rose-900/30 p-4 text-lg text-rose-200">
                  {error}
                </div>
              )}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                disabled={busy}
                onClick={submit}
                className="flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-blue-500 to-cyan-500 py-4 text-xl font-black text-white shadow-2xl disabled:opacity-50 sm:py-7 sm:text-3xl"
              >
                {busy ? t('queue.pleaseWait') : (
                  <>
                    <Check className="h-8 w-8" /> {t('queue.take')}
                  </>
                )}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const SERVICE_OPTIONS: Array<{
  v: Service;
  key: string;
  descKey: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}> = [
  {
    v: 'BUY',
    key: 'currency_buy',
    descKey: 'currency_buyDesc',
    icon: DollarSign,
    color: 'from-emerald-500 to-emerald-600',
  },
  {
    v: 'SELL',
    key: 'currency_sell',
    descKey: 'currency_sellDesc',
    icon: DollarSign,
    color: 'from-blue-500 to-blue-600',
  },
  {
    v: 'TRANSFER',
    key: 'transfer',
    descKey: 'transferDesc',
    icon: ArrowLeftRight,
    color: 'from-purple-500 to-purple-600',
  },
  {
    v: 'OTHER',
    key: 'other',
    descKey: 'otherDesc',
    icon: ShieldCheck,
    color: 'from-slate-500 to-slate-600',
  },
];

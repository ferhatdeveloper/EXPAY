// EXPAY Exchange — Sayfa Bilgi Butonu
// Her sayfanın başlığının yanında görünür. Tıklayınca popover açılır:
//  - Sayfanın ne işe yaradığı
//  - Adım adım nasıl kullanılacağı
//  - Örnek senaryo(lar)
//  - İpuçları
//
// Veriler docs-registry'den gelir; metinler i18n üzerinden 5 dilde gelir.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Info, X, Lightbulb, ListChecks, Sparkles, BookOpen, ExternalLink, ChevronRight } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DOC_GROUPS, findDocByPath, resolveDocSection, type DocEntry, type DocSection } from '@/lib/docs-registry';
import { cn } from '@/lib/cn';

function renderSection(section: DocSection, t: (k: string, options?: { defaultValue?: string }) => string, idx: number) {
  const resolved = resolveDocSection(section, t);
  const titleKey = section.titleKey ?? '';
  const sourceTitle = section.title ?? '';
  const shownTitle = resolved.title ?? '';
  const tipNeedles = ['İpucu', 'Tips', 'Hint', t('docs.section.puclar')];
  const stepNeedles = ['Adım', 'Steps', t('docs.section.admlar')];
  const exampleNeedles = ['Örnek', 'Example', t('docs.section.rnek')];
  const hit = (needles: string[]) =>
    needles.some(
      (n) =>
        n &&
        (titleKey.includes(n) || sourceTitle.includes(n) || shownTitle.includes(n)),
    );
  const getSectionIcon = () => {
    if (titleKey.includes('puclar') || hit(tipNeedles)) return <Lightbulb className="h-3.5 w-3.5" />;
    if (
      titleKey.includes('admlar') ||
      titleKey.includes('sectionManual') ||
      titleKey.includes('sectionPercent') ||
      hit(stepNeedles)
    ) {
      return <ListChecks className="h-3.5 w-3.5" />;
    }
    if (titleKey.includes('rnek') || hit(exampleNeedles)) return <Sparkles className="h-3.5 w-3.5" />;
    return <BookOpen className="h-3.5 w-3.5" />;
  };

  return (
    <div key={idx} className="rounded-lg border border-gray-200 bg-white/70 p-3 dark:border-slate-700 dark:bg-slate-800/70">
      <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
        {getSectionIcon()}
        {resolved.title}
      </div>
      {resolved.body && (
        <p className="whitespace-pre-line text-xs leading-relaxed text-gray-700 dark:text-slate-300">{resolved.body}</p>
      )}
      {resolved.bullets && resolved.bullets.length > 0 && (
        <ul className="space-y-1 text-xs leading-relaxed text-gray-700 dark:text-slate-300">
          {resolved.bullets.map((b, i) => (
            <li key={i} className="flex gap-1.5">
              <span className="mt-1.5 inline-block h-1 w-1 flex-shrink-0 rounded-full bg-blue-500" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
      {resolved.example && (
        <div className="mt-1.5 rounded-md border border-blue-100 bg-blue-50/60 p-2 dark:border-blue-900/40 dark:bg-blue-950/30">
          <div className="mb-0.5 text-[11px] font-semibold text-blue-900 dark:text-blue-200">
            {resolved.example.title}
          </div>
          <div className="whitespace-pre-line text-xs leading-relaxed text-blue-900/80 dark:text-blue-200/80">
            {resolved.example.body}
          </div>
        </div>
      )}
      {resolved.examples && resolved.examples.length > 0 && (
        <div className="mt-1.5 space-y-2">
          {resolved.examples.map((ex, i) => (
            <div key={i} className="rounded-md border border-blue-100 bg-blue-50/60 p-2 dark:border-blue-900/40 dark:bg-blue-950/30">
              <div className="mb-0.5 text-[11px] font-semibold text-blue-900 dark:text-blue-200">{ex.title}</div>
              <div className="whitespace-pre-line text-xs leading-relaxed text-blue-900/80 dark:text-blue-200/80">{ex.body}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function DocPopoverContent({
  entry,
  t,
  onNavigate,
}: {
  entry: DocEntry;
  t: (k: string, options?: { defaultValue?: string; count?: number }) => string;
  onNavigate: () => void;
}) {
  const navigate = useNavigate();
  const handleOpenFull = () => {
    navigate('/docs?page=' + entry.id);
    onNavigate();
  };

  // titleKey ve summaryKey i18n
  const title = t(entry.titleKey);
  const summary = t(entry.summaryKey);

  return (
    <div className="w-[360px] max-w-[90vw] sm:w-[420px]">
      <div className="flex items-start justify-between gap-2 border-b border-gray-200 pb-2 dark:border-slate-700">
        <div className="flex items-start gap-2">
          <div className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300">
            <entry.icon className="h-4 w-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-gray-900 dark:text-slate-50">{title}</div>
            <div className="mt-0.5 text-[11px] text-gray-500 dark:text-slate-400">{entry.path}</div>
          </div>
        </div>
      </div>

      <div className="space-y-2 py-2">
        {summary && summary !== entry.summaryKey && (
          <p className="rounded-md bg-gray-50 px-2.5 py-1.5 text-xs italic leading-relaxed text-gray-700 dark:bg-slate-800/50 dark:text-slate-300">
            {summary}
          </p>
        )}
        {entry.sections.slice(0, 2).map((s, i) => renderSection(s, t, i))}
        {entry.sections.length > 2 && (
          <div className="text-center text-[11px] text-gray-500 dark:text-slate-500">
            {t('docs.moreSections', { defaultValue: '+ {{count}} bölüm daha', count: entry.sections.length - 2 })}
          </div>
        )}
      </div>

      <div className="border-t border-gray-200 pt-2 dark:border-slate-700">
        <button
          onClick={handleOpenFull}
          className="flex w-full items-center justify-between rounded-md bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-950/50"
        >
          <span className="flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5" />
            {t('docs.openFullGuide')}
          </span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MODAL — Tam dokümantasyon görünümü (page header'dan veya /docs'tan tetiklenir)
// ─────────────────────────────────────────────────────────────────────────────
export function PageDocModal({
  entry,
  onClose,
}: {
  entry: DocEntry;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const title = t(entry.titleKey);
  const summary = t(entry.summaryKey);

  return createPortal(
    <div className="fixed inset-0 z-[220] flex items-start justify-center overflow-y-auto bg-black/50 p-3 backdrop-blur-sm sm:p-6">
      <div className="my-4 w-full max-w-3xl rounded-2xl bg-white shadow-2xl ring-1 ring-gray-200 dark:bg-slate-900 dark:ring-slate-700">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 rounded-t-2xl border-b border-gray-200 bg-white/95 px-6 py-4 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white shadow-premium">
              <entry.icon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-slate-50">{title}</h2>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-500 dark:text-slate-400">
                <span className="font-mono">{entry.path}</span>
                <span>•</span>
                <span>{t(DOC_GROUPS.find((g) => g.id === entry.group)?.titleKey ?? `docs.group.${entry.group}`)}</span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-gray-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label={t('common.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto px-6 py-5">
          {summary && summary !== entry.summaryKey && (
            <div className="mb-4 rounded-xl border border-blue-100 bg-blue-50/60 p-3 dark:border-blue-900/40 dark:bg-blue-950/30">
              <p className="text-sm italic leading-relaxed text-blue-900 dark:text-blue-200">{summary}</p>
            </div>
          )}

          <div className="space-y-3">
            {entry.sections.map((s, i) => renderSection(s, t, i))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-200 px-6 py-3 dark:border-slate-700">
          <a
            href="/docs"
            className="inline-flex items-center gap-1.5 text-xs text-gray-500 transition-colors hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {t('docs.viewAllDocs')}
            <ExternalLink className="h-3 w-3" />
          </a>
          <button
            onClick={onClose}
            className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ANA BİLEŞEN — PageHeader'ın yanında kullanılır
// ─────────────────────────────────────────────────────────────────────────────
export function PageInfoButton({
  className,
  variant = 'header',
}: {
  className?: string;
  variant?: 'header' | 'inline';
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0, width: 420 });

  const entry = findDocByPath(location.pathname);

  useEffect(() => {
    setOpen(false);
    setModalOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(420, Math.max(280, window.innerWidth - 16));
      let left = rect.right - width;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const top = Math.min(rect.bottom + 8, window.innerHeight - 24);
      setPanelPos({ top, left, width });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open]);

  if (!entry) return null;

  const handleClick = () => {
    setOpen((o) => !o);
  };

  const handleOpenFull = () => {
    setOpen(false);
    navigate('/docs?page=' + entry.id);
  };

  const handleOpenModal = () => {
    setOpen(false);
    setModalOpen(true);
  };

  return (
    <>
      <div className="relative inline-block">
        <button
          ref={buttonRef}
          type="button"
          onClick={handleClick}
          title={t('docs.openHelp')}
          aria-label={t('docs.openHelp')}
          aria-expanded={open}
          className={cn(
            'group inline-flex items-center justify-center gap-1.5 rounded-lg text-blue-600 transition-all',
            'hover:bg-blue-50 hover:text-blue-700 active:scale-95',
            'focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1',
            'dark:text-blue-400 dark:hover:bg-blue-950/30 dark:hover:text-blue-300 dark:focus:ring-offset-slate-900',
            variant === 'header' && 'h-8 w-8 border border-blue-200 bg-white shadow-sm hover:shadow dark:border-blue-900/50 dark:bg-slate-900',
            variant === 'inline' && 'h-7 w-7 border border-blue-200 bg-white shadow-sm hover:shadow dark:border-blue-900/50 dark:bg-slate-900',
            className,
          )}
        >
          <Info className={cn(variant === 'header' ? 'h-4 w-4' : 'h-3.5 w-3.5')} />
        </button>

        {open &&
          createPortal(
            <>
              <div
                className="fixed inset-0 z-[200]"
                onClick={() => setOpen(false)}
                aria-hidden="true"
              />
              <div
                className="fixed z-[210] animate-in fade-in slide-in-from-top-2 duration-150"
                style={{ top: panelPos.top, left: panelPos.left, width: panelPos.width }}
              >
                <div className="max-h-[min(70vh,calc(100dvh-5.5rem))] overflow-y-auto rounded-xl bg-white p-3 shadow-2xl ring-1 ring-gray-200 dark:bg-slate-900 dark:ring-slate-700">
                  <DocPopoverContent entry={entry} t={t} onNavigate={() => setOpen(false)} />
                  <div className="mt-2 border-t border-gray-200 pt-2 dark:border-slate-700">
                    <button
                      onClick={handleOpenModal}
                      className="w-full rounded-md px-2.5 py-1.5 text-left text-xs text-gray-500 transition-colors hover:bg-gray-50 hover:text-gray-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300"
                    >
                      {t('docs.popupView')}
                    </button>
                  </div>
                </div>
              </div>
            </>,
            document.body,
          )}
      </div>

      {modalOpen && <PageDocModal entry={entry} onClose={() => setModalOpen(false)} />}
    </>
  );
}

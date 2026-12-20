import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  dismissInstallPrompt,
  isIosDevice,
  isStandaloneDisplay,
  installPromptRecentlyDismissed,
  type BeforeInstallPromptEvent,
} from '@/lib/pwa';

const HIDDEN_PATHS = new Set(['/display', '/queue']);

export function PwaInstallBanner() {
  const { t } = useTranslation();
  const location = useLocation();
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const ios = isIosDevice();

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (isStandaloneDisplay() || installPromptRecentlyDismissed() || HIDDEN_PATHS.has(location.pathname)) {
      setVisible(false);
      return;
    }

    const showPrompt = () => {
      if (window.__expayInstall) {
        setInstallEvent(window.__expayInstall);
        setVisible(true);
      }
    };
    showPrompt();
    window.addEventListener('expay-install-ready', showPrompt);

    const timer = window.setTimeout(() => {
      if (ios && !isStandaloneDisplay() && !installPromptRecentlyDismissed()) setVisible(true);
    }, 1200);

    return () => {
      window.removeEventListener('expay-install-ready', showPrompt);
      window.clearTimeout(timer);
    };
  }, [ios, location.pathname]);

  if (HIDDEN_PATHS.has(location.pathname)) return null;

  return (
    <>
      {offline ? (
        <div className="fixed inset-x-0 top-0 z-[80] flex items-center justify-center gap-2 bg-amber-500 px-3 py-2 text-center text-sm font-medium text-amber-950 pt-[max(0.5rem,env(safe-area-inset-top))]">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>{t('pwa.offlineBanner')}</span>
        </div>
      ) : null}

      {visible ? (
        <div className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-md rounded-2xl border border-blue-200 bg-white p-4 shadow-pop dark:border-slate-700 dark:bg-slate-900 sm:inset-x-auto sm:end-4 sm:bottom-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
              {ios ? <Share className="h-5 w-5" /> : <Download className="h-5 w-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-slate-50">{t('pwa.installTitle')}</p>
              <p className="mt-1 text-xs leading-5 text-gray-600 dark:text-slate-400">
                {ios ? t('pwa.iosHint') : t('pwa.installBody')}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!ios && installEvent ? (
                  <Button
                    size="sm"
                    className="bg-blue-600 text-white hover:bg-blue-700"
                    onClick={() => {
                      void installEvent.prompt().then(() => installEvent.userChoice).then((choice) => {
                        if (choice.outcome === 'accepted') setVisible(false);
                        setInstallEvent(null);
                      });
                    }}
                  >
                    {t('pwa.install')}
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    dismissInstallPrompt();
                    setVisible(false);
                  }}
                >
                  {t('pwa.later')}
                </Button>
              </div>
            </div>
            <button
              type="button"
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-slate-800"
              aria-label={t('common.close')}
              onClick={() => {
                dismissInstallPrompt();
                setVisible(false);
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

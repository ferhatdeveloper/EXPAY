import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import App from './App';
import { SettingsProvider } from './providers/SettingsProvider';
import { registerServiceWorker, type BeforeInstallPromptEvent } from './lib/pwa';
import i18n from './lib/i18n';
import { applyDevExtremeLocale } from './lib/devextreme';
import 'devextreme/dist/css/dx.light.css';
import './index.css';

applyDevExtremeLocale(i18n.language || 'tr');
i18n.on('languageChanged', applyDevExtremeLocale);

declare global {
  interface Window {
    __expayInstall?: BeforeInstallPromptEvent;
  }
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  window.__expayInstall = event as BeforeInstallPromptEvent;
  window.dispatchEvent(new Event('expay-install-ready'));
});

registerServiceWorker();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: 1, staleTime: 30_000 },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <BrowserRouter>
          <App />
          <Toaster richColors position="top-right" />
        </BrowserRouter>
      </SettingsProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
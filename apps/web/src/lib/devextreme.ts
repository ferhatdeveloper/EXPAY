import { locale, loadMessages } from 'devextreme/localization';
import config from 'devextreme/core/config';
import trMessages from 'devextreme/localization/messages/tr.json';
import enMessages from 'devextreme/localization/messages/en.json';
import arMessages from 'devextreme/localization/messages/ar.json';
import faMessages from 'devextreme/localization/messages/fa.json';
import { RTL_LANGUAGES } from '@doviz/i18n';

loadMessages(trMessages);
loadMessages(enMessages);
loadMessages(arMessages);
loadMessages(faMessages);

const DX_LOCALE: Record<string, string> = {
  tr: 'tr',
  en: 'en',
  ar: 'ar',
  fa: 'fa',
  ku: 'tr',
  ckb: 'ar',
};

export function applyDevExtremeLocale(language: string) {
  const lang = language.split('-')[0] || 'tr';
  locale(DX_LOCALE[lang] ?? 'tr');
  config({
    rtlEnabled: (RTL_LANGUAGES as readonly string[]).includes(lang),
  });
}

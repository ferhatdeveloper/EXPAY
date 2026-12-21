// EXPAY Exchange — Tüm sayfaların dokümantasyon metadata'sı
// Her sayfa için: amaç, nasıl kullanılır (adım adım), örnek senaryo, ipuçları, ilgili raporlar
//
// PageInfoButton ve DocsPage bu registry'den beslenir — tek kaynak.

import {
  Banknote,
  type LucideIcon,
  ArrowDownUp,
  ClipboardList,
  ArrowLeftRight,
  Activity,
  Coins,
  Package,
  Calculator,
  TrendingUp,
  Pencil,
  List,
  LineChart,
  Users,
  Receipt,
  BarChart3,
  Wallet,
  ArrowRightLeft,
  ScrollText,
  Settings as SettingsIcon,
  ServerCog,
  BookOpen,
  FileText,
  Building2,
  Clock,
  Tv,
  BellRing,
  KeyRound,
  ShieldCheck,
  Network,
  CircleDollarSign,
  Eye,
  SendHorizontal,
  Inbox,
  ShieldAlert,
  FileCode,
  History,
  Landmark,
  Zap,
  Scale,
  Wrench,
} from 'lucide-react';

export type DocExample = {
  title: string; // Türkçe yedek başlık
  titleKey?: string; // i18n anahtarı
  body: string; // Türkçe yedek örnek metni
  bodyKey?: string; // i18n anahtarı
};

export type DocSection = {
  title: string; // Türkçe yedek bölüm başlığı
  titleKey?: string; // i18n anahtarı (örn: 'docs.section.amac')
  body?: string; // Türkçe yedek düz metin
  bodyKey?: string;
  bullets?: string[]; // Türkçe yedek maddeler
  bulletKeys?: string[];
  example?: DocExample;
  examples?: DocExample[];
};

type TranslateFn = (key: string, options?: { defaultValue?: string }) => string;

export function resolveDocText(t: TranslateFn, key: string | undefined, fallback: string): string {
  if (!key) return fallback;
  const value = t(key, { defaultValue: fallback });
  if (!value || value === key) return fallback;
  return value;
}

export function resolveDocSection(section: DocSection, t: TranslateFn) {
  return {
    title: resolveDocText(t, section.titleKey, section.title),
    body: section.body ? resolveDocText(t, section.bodyKey, section.body) : undefined,
    bullets: section.bullets?.map((b, i) => resolveDocText(t, section.bulletKeys?.[i], b)),
    example: section.example
      ? {
          title: resolveDocText(t, section.example.titleKey, section.example.title),
          body: resolveDocText(t, section.example.bodyKey, section.example.body),
        }
      : undefined,
    examples: section.examples?.map((ex) => ({
      title: resolveDocText(t, ex.titleKey, ex.title),
      body: resolveDocText(t, ex.bodyKey, ex.body),
    })),
  };
}

export type DocEntry = {
  id: string; // benzersiz anahtar, route ile aynı
  path: string; // /rate/daily-input gibi
  group: string; // navigation grubu (sidebar başlığı)
  icon: LucideIcon;
  titleKey: string; // i18n anahtarı (örn: 'docs.rateDaily.title')
  summaryKey: string; // 1-2 cümlelik özet (i18n)
  sections: DocSection[];
  // Önemsiz sayfalar (örn: 404) için registry'de yer almaz
};

export type DocGroup = {
  id: string;
  titleKey: string;
  icon: LucideIcon;
};

// ─────────────────────────────────────────────────────────────────────────────
// GRUPLAR (sidebar kategorileri ile aynı sırada)
// ─────────────────────────────────────────────────────────────────────────────

export const DOC_GROUPS: DocGroup[] = [
  { id: 'genel', titleKey: 'docs.group.general', icon: BookOpen },
  { id: 'vezne', titleKey: 'docs.group.vezne', icon: Banknote },
  { id: 'altin', titleKey: 'docs.group.gold', icon: Coins },
  { id: 'rate', titleKey: 'docs.group.rate', icon: TrendingUp },
  { id: 'transfer', titleKey: 'docs.group.transfer', icon: SendHorizontal },
  { id: 'raporlar', titleKey: 'docs.group.reports', icon: BarChart3 },
  { id: 'kasa', titleKey: 'docs.group.cash', icon: Wallet },
  { id: 'cari', titleKey: 'docs.group.cari', icon: Users },
  { id: 'muhasebe', titleKey: 'docs.group.accounting', icon: ScrollText },
  { id: 'sira', titleKey: 'docs.group.queue', icon: BellRing },
  { id: 'teknik', titleKey: 'docs.group.technical', icon: ServerCog },
  { id: 'yonetim', titleKey: 'docs.group.admin', icon: ShieldCheck },
  { id: 'auth', titleKey: 'docs.group.auth', icon: KeyRound },
];

// ─────────────────────────────────────────────────────────────────────────────
// SAYFA KAYITLARI
// ─────────────────────────────────────────────────────────────────────────────

export const DOC_ENTRIES: DocEntry[] = [
  // ─── GENEL ─────────────────────────────────────────────────────────────────
  {
    id: 'dashboard',
    path: '/',
    group: 'genel',
    icon: Eye,
    titleKey: 'docs.dashboard.title',
    summaryKey: 'docs.dashboard.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.dashboard.s0.body',
        body:
          'Tüm şubelerin canlı performansını tek bir ekrandan izleyebileceğiniz yönetim panelidir. Günlük ciro, kâr/zarar, kur hareketleri ve şube sıralaması gibi kritik metrikler burada özetlenir.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.dashboard.s1.b0',
          'docs.help.dashboard.s1.b1',
          'docs.help.dashboard.s1.b2',
          'docs.help.dashboard.s1.b3',
        ],
        bullets: [
          'Üstteki filtre çubuğundan tarih aralığı seçin veya "Bugün" butonuna tıklayın.',
          'Üst menüdeki şube seçicide önce ülkeyi, ardından şubeyi seçin.',
          'KPI kartlarına tıklayarak ilgili detay raporuna geçebilirsiniz.',
          '"En İyi Performans" ve "Düşük Performans" listelerinden şubeleri karşılaştırın.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Günlük şube karşılaştırması',
          titleKey: 'docs.help.dashboard.s2.exTitle',
          bodyKey: 'docs.help.dashboard.s2.exBody',
          body:
            'Bugünün tarihini seçip 🇹🇷 Türkiye filtresini açın. "En İyi Performans" listesinde Bağdat Caddesi şubesinin 18.450 USD ciro yaptığını, "Düşük Performans" listesinde ise Bakırköy şubesinin sadece 3.120 USD yaptığını görürsünüz. Detay için satıra tıklayıp "Günlük Detay" raporuna geçebilirsiniz.',
        },
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.dashboard.s3.b0',
          'docs.help.dashboard.s3.b1',
          'docs.help.dashboard.s3.b2',
        ],
        bullets: [
          'Veriler her 30 saniyede otomatik yenilenir; manuel yenilemek için sağ üstteki yenile butonunu kullanabilirsiniz.',
          'Saat dilimi, Ayarlar > Genel\'den ayarlanabilir.',
          'Şube filtrelemesi sadece erişiminiz olan şubeleri gösterir.',
        ],
      },
    ],
  },
  {
    id: 'docs',
    path: '/docs',
    group: 'genel',
    icon: BookOpen,
    titleKey: 'docs.docs.title',
    summaryKey: 'docs.docs.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.docs.s0.body',
        body:
          'Sistemin tüm ekranlarına ait dokümantasyonu tek yerden arayıp bulabileceğiniz sayfadır. Her sayfanın nasıl kullanılacağı, örnek senaryolar ve sık sorulan sorular burada listelenir.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.docs.s1.b0',
          'docs.help.docs.s1.b1',
          'docs.help.docs.s1.b2',
        ],
        bullets: [
          'Üstteki arama kutusuna ekran adı veya anahtar kelime yazın (örn: "emanet", "kur girişi").',
          'Soldaki kategorilerden filtreleyin (Vezne, Kur, Raporlar vb.).',
          'Bir kayıt kartına tıklayın → detay sayfasında tüm adımlar, örnekler ve ipuçları görünür.',
        ],
      },
    ],
  },
  {
    id: 'settings',
    path: '/settings',
    group: 'genel',
    icon: SettingsIcon,
    titleKey: 'docs.settings.title',
    summaryKey: 'docs.settings.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.settings.s0.body',
        body:
          'Proje genelinde geçerli ayarları (ana para birimi, varsayılan kur çifti, ofis bilgileri, dil ve tema) tek yerden yönetebileceğiniz sayfadır.',
      },
      {
        title: 'Ayarlar',
        titleKey: 'docs.section.ayarlar',
        bulletKeys: [
          'docs.help.settings.s1.b0',
          'docs.help.settings.s1.b1',
          'docs.help.settings.s1.b2',
          'docs.help.settings.s1.b3',
          'docs.help.settings.s1.b4',
          'docs.help.settings.s1.b5',
        ],
        bullets: [
          'Ana Para Birimi: tüm raporlar ve dashboard için varsayılan cins.',
          'Varsayılan Kur Çifti: Vezne fiş oluşturmada ve Dashboard\'da ön plana çıkan parite (örn: USD/TRY).',
          'Favori Kurlar: Müşteri Ekranı\'nda üst sırada gösterilecek 5 kur çifti.',
          'Ofis Bilgileri: Ad, telefon 1-2 — fiş altlığında ve müşteri ekranında görünür.',
          'Dil: TR / EN / AR / KU / FA — arayüz dili.',
          'Tema: Açık / Koyu / Sistem.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Irak ofisi için ana para birimi IQD yapma',
          titleKey: 'docs.help.settings.s2.exTitle',
          bodyKey: 'docs.help.settings.s2.exBody',
          body:
            'Ayarlar > Para Birimi > Ana Para Birimi = IQD. Kaydet. Artık tüm dashboard kartları ve raporlar IQD cinsinden gösterilir. Müşteri Ekranı\'nda IQD birincil, USD/TRY paritesi varsayılan kur olarak gösterilir.',
        },
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.settings.s3.b0',
          'docs.help.settings.s3.b1',
        ],
        bullets: [
          'Ayar değişiklikleri anında tüm kullanıcılara yansır.',
          'Dil değiştirmek için TR/EN/AR/KU/CKB/FA dropdown da kullanılabilir.',
        ],
      },
    ],
  },

  // ─── VEZNE ────────────────────────────────────────────────────────────────
  {
    id: 'receipt-create',
    path: '/vezne/receipts/create',
    group: 'vezne',
    icon: Receipt,
    titleKey: 'docs.receiptCreate.title',
    summaryKey: 'docs.receiptCreate.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.receiptCreate.s0.body',
        body:
          'Müşteriden döviz ALIŞ veya müşteriye döviz SATIŞ fişi kesmek için kullanılır. Her fiş atomik olarak kasa, müşteri cari ve muhasebe defterlerine aynı anda yansır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.receiptCreate.s1.b0',
          'docs.help.receiptCreate.s1.b1',
          'docs.help.receiptCreate.s1.b2',
          'docs.help.receiptCreate.s1.b3',
          'docs.help.receiptCreate.s1.b4',
          'docs.help.receiptCreate.s1.b5',
        ],
        bullets: [
          'İşlem tipini seçin: ALIŞ (biz alıyoruz) veya SATIŞ (biz satıyoruz).',
          'Müşteriyi seçin veya "Hızlı Müşteri" ile misafir cari açın.',
          'Alınan/Verilen para birimini ve tutarı girin.',
          'Karşılığında verilen/alınan para birimi otomatik hesaplanır (kur tablosundan).',
          'Kuru gerekirse "Elle Kur" ile override edin ve sapma nedeni zorunlu olarak açılır.',
          'Açıklama ve fiş tipini seçip "Fiş Oluştur"a basın.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Müşteriden 1000 USD alıp 32.150 TRY verme',
          titleKey: 'docs.help.receiptCreate.s2.exTitle',
          bodyKey: 'docs.help.receiptCreate.s2.exBody',
          body:
            'ALIŞ seç → Müşteri: Ali Yılmaz → Aldığımız: USD 1000 → Verdiğimiz: TRY. Kur otomatik olarak 32.15 gelir. Kaydet → Kasa TRY hesabı +32.150, USD kasası -1000, müşteri cari USD -1000 olarak işlenir, muhasebede 646 (Gelir) hesabına kâr yazılır.',
        },
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.receiptCreate.s3.b0',
          'docs.help.receiptCreate.s3.b1',
          'docs.help.receiptCreate.s3.b2',
        ],
        bullets: [
          'Kur değiştirirseniz mutlaka "Sapma Nedeni" girin — bu zorunludur ve denetim loguna yazılır.',
          'Çoklu para birimli fişler için birden fazla satır eklenebilir.',
          'İptal/Düzeltme için fişi listeden açıp "Düzelt" demeniz gerekir; silme yoktur (mevzuat).',
        ],
      },
    ],
  },
  {
    id: 'receipt-list',
    path: '/vezne/receipts',
    group: 'vezne',
    icon: List,
    titleKey: 'docs.receiptList.title',
    summaryKey: 'docs.receiptList.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.receiptList.s0.body',
        body:
          'Tüm vezne fişlerini (ALIŞ, SATIŞ, DÜZELTME, İPTAL) tarih, müşteri, kullanıcı ve tutara göre filtreleyip inceleyebileceğiniz sayfadır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.receiptList.s1.b0',
          'docs.help.receiptList.s1.b1',
          'docs.help.receiptList.s1.b2',
          'docs.help.receiptList.s1.b3',
        ],
        bullets: [
          'Üstteki tarih aralığını seçin (varsayılan bugün).',
          'Filtre çubuğundan müşteri, kullanıcı, işlem tipi veya para birimi filtreleyin.',
          'Bir satıra tıklayın → fiş detayı açılır (kalemler, kur, muhasebe yansıması).',
          '"Dışa Aktar" ile Excel / CSV / Yazdır seçeneklerinden birini kullanın.',
        ],
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.receiptList.s2.b0',
          'docs.help.receiptList.s2.b1',
        ],
        bullets: [
          'Düzeltilmiş veya iptal edilmiş fişler sarı/kırmızı rozetle gösterilir.',
          'Gelişmiş filtre: "Sadece kur sapması olanlar" gibi özel sorgular.',
        ],
      },
    ],
  },
  {
    id: 'transfer-create',
    path: '/vezne/transfer',
    group: 'vezne',
    icon: ArrowRightLeft,
    titleKey: 'docs.transferCreate.title',
    summaryKey: 'docs.transferCreate.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.transferCreate.s0.body',
        body:
          'Aynı para biriminde iki şube veya iki kasa arasında para transfer etmek için kullanılır. Muhasebe yansıması otomatiktir.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.transferCreate.s1.b0',
          'docs.help.transferCreate.s1.b1',
          'docs.help.transferCreate.s1.b2',
          'docs.help.transferCreate.s1.b3',
        ],
        bullets: [
          'Kaynak şube/kasa seçin.',
          'Hedef şube/kasa seçin.',
          'Tutar ve para birimi girin.',
          'Açıklama yazıp "Transfer" butonuna basın.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Bağdat Caddesi kasasından Maslak kasasına 50.000 TRY transferi',
          titleKey: 'docs.help.transferCreate.s2.exTitle',
          bodyKey: 'docs.help.transferCreate.s2.exBody',
          body:
            'Kaynak: Bağdat Caddesi / TRY Kasa → Hedef: Maslak / TRY Kasa → Tutar: 50.000 TRY → "Transfer". Her iki kasada atomik güncellenir, muhasebede 102 banka hesapları arası virman işlenir.',
        },
      },
    ],
  },
  {
    id: 'vezne-monitor',
    path: '/vezne/monitor',
    group: 'vezne',
    icon: Activity,
    titleKey: 'docs.vezneMonitor.title',
    summaryKey: 'docs.vezneMonitor.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.vezneMonitor.s0.body',
        body:
          'Tüm vezne gişelerinin anlık durumunu (açık/kapalı, son işlem, bekleyen fiş sayısı) gösteren izleme ekranıdır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.vezneMonitor.s1.b0',
          'docs.help.vezneMonitor.s1.b1',
          'docs.help.vezneMonitor.s1.b2',
        ],
        bullets: [
          'Şube seçin (yönetici iseniz tüm şubeleri görürsünüz).',
          'Gişe durumunu canlı izleyin — 10 saniyede bir yenilenir.',
          'Bir giyşeye tıklayın → son 20 işlem listelenir.',
        ],
      },
    ],
  },
  {
    id: 'banknote-count',
    path: '/vezne/banknote',
    group: 'vezne',
    icon: Coins,
    titleKey: 'docs.banknoteCount.title',
    summaryKey: 'docs.banknoteCount.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.banknoteCount.s0.body',
        body:
          'Gün sonu veya vardiya değişiminde kasadaki banknotları kupür bazında saymak için kullanılır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.banknoteCount.s1.b0',
          'docs.help.banknoteCount.s1.b1',
          'docs.help.banknoteCount.s1.b2',
          'docs.help.banknoteCount.s1.b3',
        ],
        bullets: [
          'Para birimini seçin (USD, EUR, TRY vb.).',
          'Her kupür için adet girin; toplam otomatik hesaplanır.',
          'Gerçek kasa ile sistem arasındaki fark varsa "Sayım Farkı" nedeniyle düzeltme fişi önerilir.',
          '"Sayımı Kaydet" → sonuç muhasebeye sayım farkı olarak yansır.',
        ],
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.banknoteCount.s2.b0',
          'docs.help.banknoteCount.s2.b1',
        ],
        bullets: [
          'Hasarlı veya sahte banknotlar için ayrı bir "Hurda" bölümü vardır.',
          'Sayım tutanağını yazdırabilirsiniz.',
        ],
      },
    ],
  },
  {
    id: 'balance-report',
    path: '/vezne/balance',
    group: 'vezne',
    icon: Calculator,
    titleKey: 'docs.balanceReport.title',
    summaryKey: 'docs.balanceReport.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.balanceReport.s0.body',
        body:
          'Kasa bakiyelerini para birimi bazında gösterir. Alınan masraf, kur kârı ve toplam kâr aynı ekranda yer alır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.balanceReport.s1.b0',
          'docs.help.balanceReport.s1.b1',
          'docs.help.balanceReport.s1.b2',
          'docs.help.balanceReport.s1.b3',
        ],
        bullets: [
          'Tarih seçin.',
          'Şube filtresini kullanın.',
          'Para birimi bazında açılış, giriş, çıkış ve kapanış bakiyelerini görün.',
          'Excel\'e aktarın veya yazdırın.',
        ],
      },
    ],
  },

  // ─── KUR ──────────────────────────────────────────────────────────────────
  {
    id: 'rate-daily-input',
    path: '/rate/daily-input',
    group: 'rate',
    icon: Pencil,
    titleKey: 'docs.rateDailyInput.title',
    summaryKey: 'docs.rateDailyInput.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.rateDailyInput.s0.body',
        body:
          'Serbest piyasa için günlük döviz kurlarını hızlıca girmek ya da mevcut kurları yüzde bazında artırıp azaltmak için kullanılır.',
      },
      {
        title: 'Adımlar (Manuel)',
        titleKey: 'docs.sectionManual',
        bulletKeys: [
          'docs.help.rateDailyInput.s1.b0',
          'docs.help.rateDailyInput.s1.b1',
          'docs.help.rateDailyInput.s1.b2',
        ],
        bullets: [
          'Şube ve kur tipi seçin (Serbest / Ham Serbest / Eski / Kapanış).',
          'Tablodaki her satırda alış/satış fiyatlarını girin.',
          '"Toplu Kaydet" ile tüm satırları tek seferde güncelleyin.',
        ],
      },
      {
        title: 'Adımlar (Yüzde Güncelleme)',
        titleKey: 'docs.sectionPercent',
        bulletKeys: [
          'docs.help.rateDailyInput.s2.b0',
          'docs.help.rateDailyInput.s2.b1',
          'docs.help.rateDailyInput.s2.b2',
        ],
        bullets: [
          'Mevcut kurları getir butonuna tıklayın.',
          '"+% veya -%" alanına oranı yazın (örn: +0.5%).',
          '"Uygula" → tüm kurlar oran kadar güncellenir ve onay istenir.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'USD/TRY serbest kuru +%0.3 artırma',
          titleKey: 'docs.help.rateDailyInput.s3.exTitle',
          bodyKey: 'docs.help.rateDailyInput.s3.exBody',
          body:
            'Bugün USD alış 32.15, satış 32.20. Yüzde alanına +0.3 yazıp uygula → alış 32.2464, satış 32.2966 olur. Sapma kaydı otomatik oluşturulur.',
        },
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.rateDailyInput.s4.b0',
          'docs.help.rateDailyInput.s4.b1',
        ],
        bullets: [
          'Yüzde güncellemesi sadece alış veya sadece satışa da uygulanabilir.',
          'TCMB veya TradingEconomics entegrasyonu (opsiyonel) için ayarlardan API anahtarı girin.',
        ],
      },
    ],
  },
  {
    id: 'rate-free',
    path: '/rate/free',
    group: 'rate',
    icon: TrendingUp,
    titleKey: 'docs.rateFree.title',
    summaryKey: 'docs.rateFree.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.rateFree.s0.body',
        body:
          'Anlık serbest piyasa kurlarını izleyebileceğiniz tablodur. Satır rengi son değişime göre yeşil (artış) veya kırmızı (düşüş) olur.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.rateFree.s1.b0',
          'docs.help.rateFree.s1.b1',
          'docs.help.rateFree.s1.b2',
        ],
        bullets: [
          'Şube seçin.',
          'Para birimi filtreleyin veya arayın.',
          'Bir satıra tıklayın → son 30 günlük kur grafiği açılır.',
        ],
      },
    ],
  },
  {
    id: 'rate-definition',
    path: '/rate/definition',
    group: 'rate',
    icon: SettingsIcon,
    titleKey: 'docs.rateDefinition.title',
    summaryKey: 'docs.rateDefinition.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.rateDefinition.s0.body',
        body:
          'Sistemde tanımlı para birimlerini (USD, EUR, IQD, GBP vb.) yönetebileceğiniz sayfadır. Yeni para birimi ekleme, devre dışı bırakma veya kalıcı silme işlemleri buradan yapılır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.rateDefinition.s1.b0',
          'docs.help.rateDefinition.s1.b1',
          'docs.help.rateDefinition.s1.b2',
          'docs.help.rateDefinition.s1.b3',
        ],
        bullets: [
          'Yeni eklemek için "Yeni Para Birimi" butonuna tıklayın → kod, isim, ülke, ondalık bilgisi girin.',
          'Mevcut bir para birimini geçici kapatmak için ⚡ simgesine basın → soft delete (fişlerde kullanılamaz ama tarihçe korunur).',
          'Tekrar açmak için ✓ simgesine basın.',
          'Kalıcı silmek için 🗑 simgesine basın → sadece hiç kullanılmamış para birimleri silinebilir, kullanım varsa sistem uyarır.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Yeni bir kripto para birimi eklemek',
          titleKey: 'docs.help.rateDefinition.s2.exTitle',
          bodyKey: 'docs.help.rateDefinition.s2.exBody',
          body:
            '"Yeni Para Birimi" → Kod: BTC, İsim: Bitcoin, Ülke: GLOBAL, Ondalık: 8 → Kaydet. Kur tanımları sayfasında otomatik listelenir.',
        },
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.rateDefinition.s3.b0',
          'docs.help.rateDefinition.s3.b1',
        ],
        bullets: [
          'BDDK ve CBK mevzuatına göre silme işlemi denetim loguna düşer — sebep yazılması zorunludur.',
          'Varsayılan para birimleri (TRY, USD) silinemez.',
        ],
      },
    ],
  },
  {
    id: 'rate-deviation',
    path: '/rate/deviation',
    group: 'rate',
    icon: LineChart,
    titleKey: 'docs.rateDeviation.title',
    summaryKey: 'docs.rateDeviation.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.rateDeviation.s0.body',
        body:
          'Merkez bankası veya referans kur ile sizin serbest piyasa kurunuz arasındaki sapmayı izler. BDDK denetimi için kritik rapordur.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.rateDeviation.s1.b0',
          'docs.help.rateDeviation.s1.b1',
          'docs.help.rateDeviation.s1.b2',
        ],
        bullets: [
          'Tarih aralığı seçin.',
          'Sapma eşiği girin (varsayılan %2).',
          'Listede sapma eşiğini aşan kurlar kırmızı ile vurgulanır.',
        ],
      },
    ],
  },

  // ─── RAPORLAR ─────────────────────────────────────────────────────────────
  {
    id: 'report-receipts',
    path: '/reports/receipt-list',
    group: 'raporlar',
    icon: ClipboardList,
    titleKey: 'docs.reportReceipts.title',
    summaryKey: 'docs.reportReceipts.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.reportReceipts.s0.body',
        body:
          'Detaylı fiş raporu — tüm vezne fişlerini tarih, müşteri, kullanıcı, kur, tutar bazında listeler.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.reportReceipts.s1.b0',
          'docs.help.reportReceipts.s1.b1',
          'docs.help.reportReceipts.s1.b2',
        ],
        bullets: [
          'Tarih aralığı, şube ve müşteri filtresi seçin.',
          '"Raporla"ya basın.',
          'Excel / CSV / Yazdır / PDF seçeneklerinden birini kullanın.',
        ],
      },
    ],
  },
  {
    id: 'report-daily',
    path: '/reports/daily-detail',
    group: 'raporlar',
    icon: FileText,
    titleKey: 'docs.reportDaily.title',
    summaryKey: 'docs.reportDaily.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.reportDaily.s0.body',
        body:
          'Günlük kapanış özeti — toplam alış, toplam satış, brüt kâr, komisyon, sayım farkları.',
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Gün sonu raporu',
          titleKey: 'docs.help.reportDaily.s1.exTitle',
          bodyKey: 'docs.help.reportDaily.s1.exBody',
          body:
            'Tarih: Bugün, Şube: Bağdat Caddesi → Alış: 145.000 USD, Satış: 132.000 USD, Brüt Kâr: 1.245 USD, Komisyon: 320 USD. Yazdır → imza için kağıt çıktısı.',
        },
      },
    ],
  },
  {
    id: 'report-profit',
    path: '/reports/profitability',
    group: 'raporlar',
    icon: BarChart3,
    titleKey: 'docs.reportProfit.title',
    summaryKey: 'docs.reportProfit.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.reportProfit.s0.body',
        body:
          'Şube bazında veya konsolide kârlılık analizi — kur farkı kâr/zararı + komisyon gelirleri.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.reportProfit.s1.b0',
          'docs.help.reportProfit.s1.b1',
          'docs.help.reportProfit.s1.b2',
        ],
        bullets: [
          'Tarih aralığı seçin.',
          'Şube veya "Tümü" seçin.',
          'Grafik veya tablo görünümü arasında geçiş yapın.',
        ],
      },
    ],
  },
  {
    id: 'report-employee',
    path: '/reports/personnel',
    group: 'raporlar',
    icon: Users,
    titleKey: 'docs.reportEmployee.title',
    summaryKey: 'docs.reportEmployee.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.reportEmployee.s0.body',
        body:
          'Personel bazlı performans — kaç fiş, toplam hacim, gerçekleşen kâr payı.',
      },
    ],
  },
  {
    id: 'report-cashbook',
    path: '/reports/cash-ledger',
    group: 'raporlar',
    icon: BookOpen,
    titleKey: 'docs.reportCashbook.title',
    summaryKey: 'docs.reportCashbook.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.reportCashbook.s0.body',
        body:
          'Kasa defteri raporu — her kasa hesabının açılış, giriş, çıkış, kapanış hareketleri.',
      },
    ],
  },
  {
    id: 'report-changes',
    path: '/reports/changes',
    group: 'raporlar',
    icon: ScrollText,
    titleKey: 'docs.reportChanges.title',
    summaryKey: 'docs.reportChanges.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.reportChanges.s0.body',
        body:
          'Sistemdeki tüm değişikliklerin (düzeltme, iptal, kur override, kullanıcı silme vb.) denetim izi.',
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.reportChanges.s1.b0',
          'docs.help.reportChanges.s1.b1',
        ],
        bullets: [
          'BDDK/CBK denetiminde ilk istenen rapordur.',
          'Filtreler: kullanıcı, varlık tipi, tarih, eylem tipi.',
        ],
      },
    ],
  },

  // ─── KASA ─────────────────────────────────────────────────────────────────
  {
    id: 'cash-accounts',
    path: '/cash/accounts',
    group: 'kasa',
    icon: Wallet,
    titleKey: 'docs.cashAccounts.title',
    summaryKey: 'docs.cashAccounts.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.cashAccounts.s0.body',
        body:
          'Şubeye/kiracıya ait tüm kasa hesaplarını listeler (TRY Ana Kasa, USD Kasa, EUR Kasa, vb.).',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.cashAccounts.s1.b0',
          'docs.help.cashAccounts.s1.b1',
        ],
        bullets: [
          'Yeni kasa açmak için "Yeni Kasa" butonuna basın.',
          'Mevcut kasaya tıklayın → hareketler ve bakiye detayı.',
        ],
      },
    ],
  },
  {
    id: 'cash-movements',
    path: '/cash/movements',
    group: 'kasa',
    icon: ArrowLeftRight,
    titleKey: 'docs.cashMovements.title',
    summaryKey: 'docs.cashMovements.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.cashMovements.s0.body',
        body:
          'Vezne fişleri kasayı otomatik günceller. Elle nakit koymak için Para Girişi, kasadan nakit almak için Para Çıkışı kullanılır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bullets: [
          'Para Girişi: kasa hesabını seçin, tutarı ve açıklamayı yazın, kaydedin.',
          'Para Çıkışı: aynı şekilde yapılır; bakiye yetmezse işlem durur.',
          'IQD giriş ve çıkışı muhasebede 100 Kasa ile 500 Sermaye arasında işlenir; kâr yazılmaz.',
        ],
      },
    ],
  },
  {
    id: 'cash-balances',
    path: '/cash/balances',
    group: 'kasa',
    icon: Calculator,
    titleKey: 'docs.cashBalances.title',
    summaryKey: 'docs.cashBalances.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.cashBalances.s0.body',
        body:
          'Anlık kasa bakiyelerini ana para karşılığıyla birlikte gösterir.',
      },
    ],
  },

  // ─── CARİ (MÜŞTERİ) ──────────────────────────────────────────────────────
  {
    id: 'customer-list',
    path: '/cari/customers',
    group: 'cari',
    icon: Users,
    titleKey: 'docs.customerList.title',
    summaryKey: 'docs.customerList.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.customerList.s0.body',
        body:
          'Müşteri (cari) kartlarını yönetin — yeni müşteri, düzenleme, kara liste, cari hesap ekstresi.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.customerList.s1.b0',
          'docs.help.customerList.s1.b1',
          'docs.help.customerList.s1.b2',
        ],
        bullets: [
          '"Yeni Müşteri" ile bireysel veya tüzel müşteri açın.',
          'TCKN/VKN, pasaport no, telefon, adres zorunlu alanlardır.',
          'Listedeki bir müşteriye tıklayın → detay + bakiye + hareketler.',
        ],
      },
    ],
  },
  {
    id: 'customer-movements',
    path: '/cari/movements',
    group: 'cari',
    icon: ArrowLeftRight,
    titleKey: 'docs.customerMovements.title',
    summaryKey: 'docs.customerMovements.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.customerMovements.s0.body',
        body:
          'Tüm müşteri cari hareketlerini (borç, alacak, kur farkı) listeler.',
      },
    ],
  },
  {
    id: 'customer-balances',
    path: '/cari/balances',
    group: 'cari',
    icon: Calculator,
    titleKey: 'docs.customerBalances.title',
    summaryKey: 'docs.customerBalances.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.customerBalances.s0.body',
        body:
          'Müşterilerin para birimi bazında güncel bakiyelerini ve ana para karşılığını gösterir.',
      },
    ],
  },
  {
    id: 'customer-emanet',
    path: '/cari/emanet',
    group: 'cari',
    icon: ShieldCheck,
    titleKey: 'docs.customerEmanet.title',
    summaryKey: 'docs.customerEmanet.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.customerEmanet.s0.body',
        body:
          'Müşterilerin emanete bıraktığı nakit veya değerli maden (altın, gümüş) kayıtlarını yönetir.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.customerEmanet.s1.b0',
          'docs.help.customerEmanet.s1.b1',
          'docs.help.customerEmanet.s1.b2',
        ],
        bullets: [
          '"Yeni Emanet" ile müşteri, tutar, para birimi, son iade tarihi girin.',
          'Emanet detayında "İade Et" veya "Düzelt" yapabilirsiniz.',
          'Tüm emanet hareketleri denetim loguna düşer.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Müşterinin 500 USD emanet bırakması',
          titleKey: 'docs.help.customerEmanet.s2.exTitle',
          bodyKey: 'docs.help.customerEmanet.s2.exBody',
          body:
            'Yeni Emanet → Müşteri: Ayşe K. → Tutar: 500 USD → Tür: Nakit → Son İade: 30 gün → Kaydet. Müşteri bakiyesinde emanet altında görünür, 30 gün sonra vade uyarısı çıkar.',
        },
      },
    ],
  },

  // ─── MUHASEBE ─────────────────────────────────────────────────────────────
  {
    id: 'account-plan',
    path: '/accounting/accounts',
    group: 'muhasebe',
    icon: List,
    titleKey: 'docs.accountPlan.title',
    summaryKey: 'docs.accountPlan.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.accountPlan.s0.body',
        body:
          'Tek düzen hesap planı ağacını görüntüler (1XX Varlık, 2XX Kaynak, 3XX Brüt Satış, 6XX Gider, 7XX Gelir vb.).',
      },
    ],
  },
  {
    id: 'vouchers',
    path: '/accounting/vouchers',
    group: 'muhasebe',
    icon: ScrollText,
    titleKey: 'docs.vouchers.title',
    summaryKey: 'docs.vouchers.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.vouchers.s0.body',
        body:
          'Muhasebe fişlerini (yevmiye kayıtları) tarih, hesap ve tutara göre listeler.',
      },
    ],
  },
  {
    id: 'fiscal-years',
    path: '/accounting/fiscal-years',
    group: 'muhasebe',
    icon: Clock,
    titleKey: 'docs.fiscalYears.title',
    summaryKey: 'docs.fiscalYears.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.fiscalYears.s0.body',
        body:
          'Mali yıl açma/kapatma, devir işlemleri ve dönem sonu kayıtları.',
      },
    ],
  },
  {
    id: 'day-end',
    path: '/accounting/day-end',
    group: 'muhasebe',
    icon: Clock,
    titleKey: 'docs.dayEnd.title',
    summaryKey: 'docs.dayEnd.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.dayEnd.s0.body',
        body:
          'Gün sonu kapanışı — tüm fişleri kilitler, muhasebe devrini yapar, günlük özeti oluşturur.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.dayEnd.s1.b0',
          'docs.help.dayEnd.s1.b1',
          'docs.help.dayEnd.s1.b2',
        ],
        bullets: [
          'Tüm gişeler "Günü Kapat" demeli.',
          'Yönetici "Gün Sonu" butonuna basar → sistem günü kapatır.',
          'Kapatılan gün artık fiş düzeltmesine kapalıdır; sadece yönetici "Günü Aç" ile açabilir (denetim kaydı düşer).',
        ],
      },
    ],
  },

  // ─── SIRA / MÜŞTERİ EKRANI ────────────────────────────────────────────────
  {
    id: 'queue-take',
    path: '/queue',
    group: 'sira',
    icon: BellRing,
    titleKey: 'docs.queueTake.title',
    summaryKey: 'docs.queueTake.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.queueTake.s0.body',
        body:
          'Müşterilerin kiosk üzerinden sıra numarası aldığı dokunmatik ekran.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.queueTake.s1.b0',
          'docs.help.queueTake.s1.b1',
          'docs.help.queueTake.s1.b2',
        ],
        bullets: [
          'Müşteri "Sıra Al" butonuna basar.',
          'Sistem otomatik numara üretir ve fiş yazdırır (opsiyonel).',
          'Sıra numarası Müşteri Ekranı\'nda görünür.',
        ],
      },
    ],
  },
  {
    id: 'counter-call',
    path: '/counter',
    group: 'sira',
    icon: BellRing,
    titleKey: 'docs.counterCall.title',
    summaryKey: 'docs.counterCall.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.counterCall.s0.body',
        body:
          'Gişe personelinin "Sonraki müşteriyi çağır" butonu ile sıradaki müşteriyi gişeye yönlendirdiği ekran.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.counterCall.s1.b0',
          'docs.help.counterCall.s1.b1',
          'docs.help.counterCall.s1.b2',
        ],
        bullets: [
          'Gişe personeli kendi şubesini seçer.',
          '"Sonraki Müşteri"ye basar → sıradaki müşteri çağrılır.',
          'Müşteri Ekranı\'nda numara yanıp söner, opsiyonel sesli anons yapılır.',
        ],
      },
    ],
  },
  {
    id: 'customer-display',
    path: '/display',
    group: 'sira',
    icon: Tv,
    titleKey: 'docs.customerDisplay.title',
    summaryKey: 'docs.customerDisplay.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.customerDisplay.s0.body',
        body:
          'Bekleme salonundaki TV ekranı için optimize edilmiş, anlık kur tablosu gösteren ekran.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.customerDisplay.s1.b0',
          'docs.help.customerDisplay.s1.b1',
          'docs.help.customerDisplay.s1.b2',
        ],
        bullets: [
          'Şube seçin (yönetici iseniz tüm şubeler).',
          '"Tam Ekran" butonu ile TV moduna geçin (F11).',
          'Kurlar 30 saniyede otomatik yenilenir.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Hatwan tarzı TV ekranı',
          titleKey: 'docs.help.customerDisplay.s2.exTitle',
          bodyKey: 'docs.help.customerDisplay.s2.exBody',
          body:
            'Sol panelde sabit başlık "EXCHANGE", sağ panelde büyük fontla USD/TRY, EUR/TRY, IQD/USD vb. tüm kurlar yan yana gösterilir. Alt kısımda tarih/saat.',
        },
      },
    ],
  },

  // ─── TEKNİK ───────────────────────────────────────────────────────────────
  {
    id: 'technical',
    path: '/teknik',
    group: 'teknik',
    icon: ServerCog,
    titleKey: 'docs.technical.title',
    summaryKey: 'docs.technical.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.technical.s0.body',
        body:
          'Teknik operasyonlar — veritabanı yedekleme, log inceleme, sistem sağlık kontrolü.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.technical.s1.b0',
          'docs.help.technical.s1.b1',
          'docs.help.technical.s1.b2',
        ],
        bullets: [
          'Sistem durumu: API, DB, cache, queue hepsi yeşil mi kontrol edin.',
          'Yedekleme: Manuel yedek alabilir, geçmiş yedekleri listeleyebilirsiniz.',
          'Loglar: Son 100 hata kaydını görüntüleyin.',
        ],
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.technical.s2.b0',
          'docs.help.technical.s2.b1',
        ],
        bullets: [
          'Yedekleme gece 03:00\'te otomatik alınır; manuel almak için "Yedek Al" butonu.',
          'Sistem sağlık uyarıları üst notification\'da görünür.',
        ],
      },
    ],
  },

  // ─── YÖNETİM ──────────────────────────────────────────────────────────────
  {
    id: 'users',
    path: '/admin/users',
    group: 'yonetim',
    icon: Users,
    titleKey: 'docs.users.title',
    summaryKey: 'docs.users.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.users.s0.body',
        body:
          'Sistem kullanıcılarını yönetin — yeni kullanıcı, rol atama, şube erişim izni, şifre sıfırlama.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.users.s1.b0',
          'docs.help.users.s1.b1',
          'docs.help.users.s1.b2',
          'docs.help.users.s1.b3',
        ],
        bullets: [
          '"Yeni Kullanıcı" ile kullanıcı açın.',
          'Kullanıcıya rol atayın (Admin, Vezne, Yönetici, Denetmen).',
          'Şube erişiminden hangi şubelerde çalışabileceğini seçin.',
          'Kullanıcıyı geçici kilitlemek için "Pasif Yap" butonunu kullanın.',
        ],
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.users.s2.b0',
          'docs.help.users.s2.b1',
        ],
        bullets: [
          'Sistemden silinen kullanıcılar soft delete edilir (geçmiş hareketleri korunur).',
          'Şifre sıfırlama sadece admin tarafından yapılabilir.',
        ],
      },
    ],
  },
  {
    id: 'roles',
    path: '/admin/roles',
    group: 'yonetim',
    icon: KeyRound,
    titleKey: 'docs.roles.title',
    summaryKey: 'docs.roles.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.roles.s0.body',
        body:
          'Rol ve izin yönetimi. Her rol için hangi sayfalara erişim, hangi işlemleri yapabilir tanımlayın.',
      },
    ],
  },
  {
    id: 'branches',
    path: '/admin/branches',
    group: 'yonetim',
    icon: Building2,
    titleKey: 'docs.branches.title',
    summaryKey: 'docs.branches.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.branches.s0.body',
        body:
          'Şube tanımları — yeni şube açma, kapatma, adres ve vergi bilgileri.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.branches.s1.b0',
          'docs.help.branches.s1.b1',
          'docs.help.branches.s1.b2',
        ],
        bullets: [
          '"Yeni Şube" ile şube açın → ad, kod, ülke, vergi dairesi, adres.',
          'Her şubenin kendi vergi profili (BDDK veya CBK) vardır — Ayarlar\'dan seçilir.',
          'Şubeyi kapatmak için "Pasif Yap" → fiş kesilemez ama geçmiş korunur.',
        ],
      },
    ],
  },

  // ─── AUTH ─────────────────────────────────────────────────────────────────
  {
    id: 'login',
    path: '/login',
    group: 'auth',
    icon: KeyRound,
    titleKey: 'docs.login.title',
    summaryKey: 'docs.login.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.login.s0.body',
        body:
          'Kullanıcı adı, şifre ve Server Bağlantı Kodu ile sisteme giriş yapılır. JWT tabanlı oturum açılır.',
      },
      {
        title: 'Demo Girişler',
        titleKey: 'docs.sectionDemo',
        bulletKeys: [
          'docs.help.login.s1.b0',
          'docs.help.login.s1.b1',
          'docs.help.login.s1.b2',
        ],
        bullets: [
          '🇹🇷 Admin (TR) → username: admin / password: admin123',
          '🇮🇶 Admin (IQ) → username: admin_iq / password: admin123',
          '🇹🇷 Vezne (TR) → username: vezne_tr / password: vezne123',
        ],
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.login.s2.b0',
          'docs.help.login.s2.b1',
          'docs.help.login.s2.b2',
        ],
        bullets: [
          'Server Bağlantı Kodu varsayılan: expay',
          '"Şifreyi Göster" ile şifrenizi görebilirsiniz.',
          '5 farklı dilde arayüz kullanılabilir: TR, EN, AR, KU, FA.',
        ],
      },
    ],
  },
  {
    id: 'transfer-list',
    path: '/transfer',
    group: 'transfer',
    icon: SendHorizontal,
    titleKey: 'docs.transferList.title',
    summaryKey: 'docs.transferList.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.transferList.s0.body',
        body:
          'Müşterilerin yaptığı tüm para gönderimlerini (CASH_PICKUP, BANK_ACCOUNT, WALLET) izleyebileceğiniz, filtreleyebileceğiniz ve yönetebileceğiniz sayfadır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.transferList.s1.b0',
          'docs.help.transferList.s1.b1',
          'docs.help.transferList.s1.b2',
          'docs.help.transferList.s1.b3',
          'docs.help.transferList.s1.b4',
          'docs.help.transferList.s1.b5',
        ],
        bullets: [
          'Üstteki tarih aralığını seçin (varsayılan son 30 gün).',
          'Kanal filtresiyle CASH_PICKUP / BANK_ACCOUNT / WALLET gönderimlerini ayırın.',
          'Durum filtresiyle taslak, gönderilmiş, ödenmiş veya iptal edilmiş olanları listeleyin.',
          'Arama kutusuna transferNo veya alıcı adı yazın.',
          'Bir satıra tıklayın → detay sayfası açılır.',
          '"Yeni Gönderim" butonu → wizard başlatır.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Bugünkü tüm gönderimleri listeleme',
          titleKey: 'docs.help.transferList.s2.exTitle',
          bodyKey: 'docs.help.transferList.s2.exBody',
          body:
            'Tarih: Bugün, Kanal: Tümü, Durum: POSTED → listede 8 gönderim görünür. Toplam tutar 12.450 USD, toplam komisyon 218 USD. "Excel\'e Aktar" ile dış rapor alınabilir.',
        },
      },
    ],
  },
  {
    id: 'transfer-new',
    path: '/transfer/new',
    group: 'transfer',
    icon: SendHorizontal,
    titleKey: 'docs.transferNew.title',
    summaryKey: 'docs.transferNew.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.transferNew.s0.body',
        body:
          '6 adımlı wizard ile müşteriden para alıp, farklı kanal/banka/cüzdan üzerinden alıcıya gönderim kaydı oluşturursunuz. Her adım doğrulanır, son adımda önizleme ve onay vardır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.transferNew.s1.b0',
          'docs.help.transferNew.s1.b1',
          'docs.help.transferNew.s1.b2',
          'docs.help.transferNew.s1.b3',
          'docs.help.transferNew.s1.b4',
          'docs.help.transferNew.s1.b5',
        ],
        bullets: [
          'Adım 1: Gönderici müşteriyi seçin veya yeni oluşturun (ad, telefon, ülke).',
          'Adım 2: Alıcı bilgileri — ad, telefon, ülke, şehir, adres. Kanala göre banka/IBAN/walletId/pickupCode.',
          'Adım 3: Gönderim tutarı + para birimi + komisyon hesaplama (canlı).',
          'Adım 4: "Masraf içinden mi?" toggle. İçinden seçilirse alıcıya az gider; dışından seçilirse müşteri amount+fee öder.',
          'Adım 5: KYC (opsiyonel) — kimlik tipi + numarası + taratılmış görsel (base64, max 2MB).',
          'Adım 6: Önizleme → "Onayla ve Gönder" → sistem POST eder.',
        ],
      },
      {
        title: 'Komisyon Hesaplama',
        titleKey: 'docs.sectionFee',
        bulletKeys: [
          'docs.help.transferNew.s2.b0',
          'docs.help.transferNew.s2.b1',
          'docs.help.transferNew.s2.b2',
          'docs.help.transferNew.s2.b3',
        ],
        bullets: [
          'feeTotal = feeFixed + (amount × feePercent / 100)',
          'feeIncluded=true → payoutAmount = amount - feeTotal',
          'feeIncluded=false → payoutAmount = amount',
          'Her (currency, channel) için TransferFeeRule tablosundan kural çekilir. Kural yoksa komisyon 0.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: '1000 USD gönderimi, %1.5 komisyon, masraf içinden',
          titleKey: 'docs.help.transferNew.s3.exTitle',
          bodyKey: 'docs.help.transferNew.s3.exBody',
          body:
            'Tutar: 1000 USD, feePercent: 1.5 → feeTotal = 15 USD. feeIncluded=true → payoutAmount = 985 USD. Alıcıya 985 USD gider, müşteriden 1000 USD alınır, kasaya 15 USD komisyon olarak yazılır.',
        },
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.transferNew.s4.b0',
          'docs.help.transferNew.s4.b1',
          'docs.help.transferNew.s4.b2',
        ],
        bullets: [
          'Kimlik görseli JPG/PNG olabilir, max 2MB.',
          'Masraf seçenekleri müşteriye göre değişir; her zaman öncesinde hesaplatın.',
          'Aynı müşteri için 5 dakika içinde 3+ gönderim varsa uyarı gösterilir (opsiyonel).',
        ],
      },
    ],
  },
  {
    id: 'transfer-detail',
    path: '/transfer/:id',
    group: 'transfer',
    icon: SendHorizontal,
    titleKey: 'docs.transferDetail.title',
    summaryKey: 'docs.transferDetail.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.transferDetail.s0.body',
        body:
          'Tek bir para gönderiminin tüm detaylarını görebileceğiniz, durumunu değiştirebileceğiniz (post/payout/cancel) ve bağlı muhasebe/kasa/cari hareketlerini takip edebileceğiniz sayfadır.',
      },
      {
        title: 'Bölümler',
        titleKey: 'docs.sectionParts',
        bulletKeys: [
          'docs.help.transferDetail.s1.b0',
          'docs.help.transferDetail.s1.b1',
          'docs.help.transferDetail.s1.b2',
          'docs.help.transferDetail.s1.b3',
          'docs.help.transferDetail.s1.b4',
          'docs.help.transferDetail.s1.b5',
          'docs.help.transferDetail.s1.b6',
        ],
        bullets: [
          'Genel: transferNo, durum (badge), tarih, şube, kullanıcı.',
          'Gönderici: müşteri adı, telefon.',
          'Alıcı: ad, telefon, ülke, şehir, adres, kanal-özel alanlar.',
          'Tutar: amount, feeFixed, feePercent, feeTotal, feeIncluded, payoutAmount, appliedRate.',
          'KYC: kimlik tipi, numara, base64 önizleme (varsa).',
          'Muhasebe: voucher satırları (varsa).',
          'Bağlı Hareketler: cashTxn, customerTxn, voucher.',
        ],
      },
      {
        title: 'Aksiyonlar (duruma göre)',
        titleKey: 'docs.sectionActions',
        bulletKeys: [
          'docs.help.transferDetail.s2.b0',
          'docs.help.transferDetail.s2.b1',
          'docs.help.transferDetail.s2.b2',
        ],
        bullets: [
          'DRAFT → "Postala" (POST /:id/post) veya "İptal".',
          'POSTED → CASH_PICKUP ise "Alıcıya Öde" (POST /:id/pay-out) veya "İptal".',
          'CANCELLED veya PAID_OUT → sadece görüntüleme.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'POSTED bir gönderimi alıcıya ödeme',
          titleKey: 'docs.help.transferDetail.s3.exTitle',
          bodyKey: 'docs.help.transferDetail.s3.exBody',
          body:
            'Transfer #MT-202609-00007, durum: POSTED, kanal: CASH_PICKUP. "Alıcıya Öde" butonuna bas → pickupCode gösterilir (örn: PK-7842). Alıcı bu kodla herhangi bir şubeden nakit alır. Sistem PAID_OUT yapar, paidOutAt set edilir.',
        },
      },
    ],
  },
  {
    id: 'emanet-exit',
    path: '/cari/emanet/:id',
    group: 'cari',
    icon: ShieldCheck,
    titleKey: 'docs.emanetExit.title',
    summaryKey: 'docs.emanetExit.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.emanetExit.s0.body',
        body:
          'Müşterinin emanete bıraktığı nakit veya değerli madeni geri vermek için kullanılır. Çıkış ya müşterinin cari hesabına aktarılarak ya da nakit olarak kasa üzerinden yapılır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.emanetExit.s1.b0',
          'docs.help.emanetExit.s1.b1',
          'docs.help.emanetExit.s1.b2',
          'docs.help.emanetExit.s1.b3',
          'docs.help.emanetExit.s1.b4',
          'docs.help.emanetExit.s1.b5',
        ],
        bullets: [
          'Emanet detay sayfasında "Çıkış Yap" butonuna tıklayın.',
          'Çıkış yöntemini seçin: Müşteri Cari Hesabına Aktar / Nakit Olarak Ver.',
          'Cari seçildiyse → hangi para birimine aktarılacağını seçin (USD/IQD/EUR).',
          'Nakit seçildiyse → hangi kasadan düşüleceğini seçin.',
          'Çıkış tutarını girin (max = emanet.currentAmount).',
          'Açıklama ekleyin ve "Onayla".',
        ],
      },
      {
        title: 'Muhasebe Etkisi',
        titleKey: 'docs.sectionAccounting',
        bulletKeys: [
          'docs.help.emanetExit.s2.b0',
          'docs.help.emanetExit.s2.b1',
          'docs.help.emanetExit.s2.b2',
          'docs.help.emanetExit.s2.b3',
        ],
        bullets: [
          'Cari hesaba: CustomerMovement oluşturulur (borç/alacak), müşterinin carisi güncellenir.',
          'Nakit: CashTransaction oluşturulur, kasa bakiyesi düşer.',
          'AccountingVoucher yansıması otomatik.',
          'Emanet.currentAmount düşer; 0 olursa emanet "kapalı" statüsüne geçer.',
        ],
      },
      {
        title: 'Örnek',
        titleKey: 'docs.section.rnek',
        example: {
          title: 'Müşteriye 500 USD emanet iadesi (cari hesaba)',
          titleKey: 'docs.help.emanetExit.s3.exTitle',
          bodyKey: 'docs.help.emanetExit.s3.exBody',
          body:
            'Müşteri Ayşe K. emanetinden 500 USD çıkışı. Çıkış yöntemi: Cari Hesaba Aktar → Para birimi: USD. Onayla → müşterinin cari USD bakiyesi +500, emanet.currentAmount 500 azalır. Ayşe K. artık döviz bürosundan alacağı olarak bu 500 USD\'yi kullanabilir.',
        },
      },
      {
        title: 'İpuçları',
        titleKey: 'docs.section.puclar',
        bulletKeys: [
          'docs.help.emanetExit.s4.b0',
          'docs.help.emanetExit.s4.b1',
          'docs.help.emanetExit.s4.b2',
        ],
        bullets: [
          'Kısmi çıkış yapılabilir (tüm emanet tek seferde kapatılmak zorunda değil).',
          'Çıkış tutarı negatif olamaz, emanet bakiyesinden büyük olamaz (sistem kontrol eder).',
          'Tüm çıkışlar denetim loguna yazılır.',
        ],
      },
    ],
  },
  {
    id: 'markets',
    path: '/markets',
    group: 'genel',
    icon: TrendingUp,
    titleKey: 'docs.markets.title',
    summaryKey: 'docs.markets.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.markets.s0.body',
        body: 'Canlı döviz, altın ve parite fiyatlarını izlemek, çevirici ile tutar hesaplamak ve fiyat alarmı kurmak için kullanılır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.markets.s1.b0', 'docs.help.markets.s1.b1', 'docs.help.markets.s1.b2'],
        bullets: [
          'Piyasa sekmesinde alış/satış fiyatlarını ve değişimi izleyin.',
          'Çevirici sekmesinde tutar, yön ve varlık seçerek karşılığı hesaplayın.',
          'Bir varlığa dokunup hedef fiyat girerek alarm ekleyin.',
        ],
      },
    ],
  },
  {
    id: 'arbitrage',
    path: '/vezne/arbitrage',
    group: 'vezne',
    icon: ArrowLeftRight,
    titleKey: 'docs.arbitrage.title',
    summaryKey: 'docs.arbitrage.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.arbitrage.s0.body',
        body: 'Müşteriden bir dövizi alıp başka bir döviz vermek için kullanılır. IQD karşılığı vezne fişi ile kayda geçer.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.arbitrage.s1.b0',
          'docs.help.arbitrage.s1.b1',
          'docs.help.arbitrage.s1.b2',
          'docs.help.arbitrage.s1.b3',
        ],
        bullets: [
          'Alınan ve verilen dövizi seçin; aynı cins seçilemez.',
          'Alınan tutarı girin; karşı tutar ve IQD karşılığı otomatik hesaplanır.',
          'Gerekirse müşteri adı ile kimlik tarayın veya kimlik bilgisi yazın.',
          'Arbitrajı kaydedin; işlem son işlemler listesinde görünür.',
        ],
      },
    ],
  },
  {
    id: 'gold-counter',
    path: '/vezne/gold',
    group: 'altin',
    icon: Coins,
    titleKey: 'docs.goldCounter.title',
    summaryKey: 'docs.goldCounter.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.goldCounter.s0.body',
        body: 'Kuyumcu tezgâhıdır: soldan açılan ürün menüsünden arayıp seçerek satış, ayrıca alış, hurda, ayar, işçilik ve fire. Yeni ürün ve toptancı alışı alış faturasından yürür. Tutar şube para biriminde (IQD veya TRY) gösterilir.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.goldCounter.s1.b0', 'docs.help.goldCounter.s1.b1', 'docs.help.goldCounter.s1.b2'],
        bullets: [
          'Soldan açılan menüde ürün arayıp seçerek satışı başlatın veya alış, satış, hurda girin.',
          'Has gram ve nakit tutarı (IQD veya TRY) kontrol edip işlemi kaydedin.',
          'Yeni ürün veya toptancı alışı için menüden alış faturası açın.',
        ],
      },
    ],
  },
  {
    id: 'gold-stock',
    path: '/vezne/gold-stock',
    group: 'altin',
    icon: Package,
    titleKey: 'docs.goldStock.title',
    summaryKey: 'docs.goldStock.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.goldStock.s0.body',
        body: 'Kuyumcu ürün kartlarını, görselleri ve satılabilir stoğu izler. Toptancıdan mal girişi alış faturası iledir; bu sayfada stok düzeltmesi kalır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.goldStock.s1.b0',
          'docs.help.goldStock.s1.b1',
          'docs.help.goldStock.s1.b2',
        ],
        bullets: [
          'Ürün kartını bu sayfada veya tezgâh menüsünden alış faturasında açın.',
          'Toptancı alışı için alış faturasına gidin; stok fatura ile artar.',
          'Sayım farkında stoğu hedef miktara düzeltin; satış tezgâhtan yapılır.',
        ],
      },
    ],
  },
  {
    id: 'gold-purchase',
    path: '/vezne/gold-purchase',
    group: 'altin',
    icon: Receipt,
    titleKey: 'docs.goldPurchase.title',
    summaryKey: 'docs.goldPurchase.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.goldPurchase.s0.body',
        body: 'Toptancıdan ürün alış faturasıdır. Cari toptancı, ürün satırları, maliyet, IQD veya TRY, ödenen ve açık borç burada işlenir; stok artar.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.goldPurchase.s1.b0', 'docs.help.goldPurchase.s1.b1', 'docs.help.goldPurchase.s1.b2'],
        bullets: [
          'Toptancı cari kartını seçin veya yeni toptancı ekleyin.',
          'Mevcut ürünü seçin veya yeni ürün kartı, adet/gram ve maliyeti girin.',
          'Ödenen tutarı yazın; kalan borç toptancı carisine işlenir. Sonra ödeme yapılabilir.',
        ],
      },
    ],
  },
  {
    id: 'gold-debts',
    path: '/vezne/gold-debts',
    group: 'altin',
    icon: Scale,
    titleKey: 'docs.goldDebts.title',
    summaryKey: 'docs.goldDebts.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.goldDebts.s0.body',
        body: 'Toptancı cari bakiyesini, açık alış faturalarını ve IQD/TRY borcunu gösterir.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.goldDebts.s1.b0', 'docs.help.goldDebts.s1.b1'],
        bullets: [
          'Toptancı adına göre arayın.',
          'Açık fatura borcunu görün; ödemeyi alış faturası listesinden yapın.',
        ],
      },
    ],
  },
  {
    id: 'gold-workshop',
    path: '/vezne/gold-workshop',
    group: 'altin',
    icon: Wrench,
    titleKey: 'docs.goldWorkshop.title',
    summaryKey: 'docs.goldWorkshop.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.goldWorkshop.s0.body',
        body: 'Tamir veya atölye iş emri açılır. Giriş gramı, ayar, usta, işçilik ve teslim tarihi tutulur. Durum alındı, işlemde, hazır, teslim olarak ilerler.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.goldWorkshop.s1.b0', 'docs.help.goldWorkshop.s1.b1', 'docs.help.goldWorkshop.s1.b2'],
        bullets: [
          'İş türünü tamir veya atölye seçin.',
          'Ürün adı, gram ve işçiliği girip kaydedin.',
          'Çıkış gramını yazıp durumu ilerletin; fire otomatik hesaplanır.',
        ],
      },
    ],
  },
  {
    id: 'gold-count',
    path: '/vezne/gold-count',
    group: 'altin',
    icon: ClipboardList,
    titleKey: 'docs.goldCount.title',
    summaryKey: 'docs.goldCount.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.goldCount.s0.body',
        body: 'Açık sayım fişi vitrin stoğunu dondurur. Sayılan adet veya gram girilir; kapanışta stok hedefe çekilir.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.goldCount.s1.b0', 'docs.help.goldCount.s1.b1', 'docs.help.goldCount.s1.b2'],
        bullets: [
          'Sayım fişi açın. Aynı anda tek açık fiş olur.',
          'Her satıra sayılan miktarı yazıp kaydedin.',
          'Sayımı kapatın; farklar stok düzeltmesi olarak işlenir.',
        ],
      },
    ],
  },
  {
    id: 'gold-reports',
    path: '/vezne/gold-reports',
    group: 'altin',
    icon: BarChart3,
    titleKey: 'docs.goldReports.title',
    summaryKey: 'docs.goldReports.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.goldReports.s0.body',
        body: 'Şube vitrininin has gramını, seçilen tarihteki tezgâh alış-satışını, açık işleri ve son sayım farkını özetler.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.goldReports.s1.b0', 'docs.help.goldReports.s1.b1', 'docs.help.goldReports.s1.b2'],
        bullets: [
          'Tarih aralığını seçin.',
          'Has stok ve dönem tutarlarını kontrol edin.',
          'Ürün satırında barkod, milyem ve has gramı görün.',
        ],
      },
    ],
  },
  {
    id: 'rate-raw-free',
    path: '/rate/raw-free',
    group: 'rate',
    icon: Zap,
    titleKey: 'docs.rateRawFree.title',
    summaryKey: 'docs.rateRawFree.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.rateRawFree.s0.body',
        body: 'Ham serbest piyasa kurlarını şube bazında girip güncellemek için kullanılır. Bu kurlar vezne fiyatlamasının kaynağıdır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.rateRawFree.s1.b0', 'docs.help.rateRawFree.s1.b1', 'docs.help.rateRawFree.s1.b2'],
        bullets: [
          'Şube ve para birimini seçin.',
          'Alış ve satış ham kurunu girin.',
          'Kaydedin; güncel tablo anında yenilenir.',
        ],
      },
    ],
  },
  {
    id: 'rate-old',
    path: '/rate/old',
    group: 'rate',
    icon: History,
    titleKey: 'docs.rateOld.title',
    summaryKey: 'docs.rateOld.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.rateOld.s0.body',
        body: 'Geçmiş kur kayıtlarını tarih ve tür (ham, serbest, kapanış) bazında incelemek için kullanılır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.rateOld.s1.b0', 'docs.help.rateOld.s1.b1'],
        bullets: [
          'Tarih aralığı ve kur türünü seçin.',
          'Tablodan eski alış/satış değerlerini karşılaştırın.',
        ],
      },
    ],
  },
  {
    id: 'rate-closing',
    path: '/rate/closing',
    group: 'rate',
    icon: BookOpen,
    titleKey: 'docs.rateClosing.title',
    summaryKey: 'docs.rateClosing.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.rateClosing.s0.body',
        body: 'Gün sonu kapanış kurlarını kaydetmek ve önceki kapanışları görmek için kullanılır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.rateClosing.s1.b0', 'docs.help.rateClosing.s1.b1'],
        bullets: [
          'Kapanış kurlarını para birimi bazında girin veya mevcut değerleri kontrol edin.',
          'Kaydederek gün sonu raporlarının kapanış kurunu kullanmasını sağlayın.',
        ],
      },
    ],
  },
  {
    id: 'report-commission',
    path: '/reports/commission-income',
    group: 'raporlar',
    icon: CircleDollarSign,
    titleKey: 'docs.reportCommission.title',
    summaryKey: 'docs.reportCommission.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.reportCommission.s0.body',
        body: 'Havale ve diğer işlemlerden doğan komisyon gelirlerini tarih ve şube bazında listeler.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.reportCommission.s1.b0', 'docs.help.reportCommission.s1.b1'],
        bullets: [
          'Tarih aralığı ve şube filtresini seçin.',
          'Toplam komisyonu ve satır detayını inceleyin; gerekirse dışa aktarın.',
        ],
      },
    ],
  },
  {
    id: 'fifo-profit',
    path: '/reports/fifo-profit',
    group: 'raporlar',
    icon: TrendingUp,
    titleKey: 'docs.fifoProfit.title',
    summaryKey: 'docs.fifoProfit.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.fifoProfit.s0.body',
        body: 'Satışları en eski alış lotlarından düşerek gerçekleşen kârı hesaplar. Maliyet, gerçekleşen kâr ve kalan miktar birlikte görünür.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.fifoProfit.s1.b0', 'docs.help.fifoProfit.s1.b1'],
        bullets: [
          'Tarih ve şube filtresini uygulayın.',
          'Lot bazında maliyet ve gerçekleşen kâr satırlarını kontrol edin.',
        ],
      },
    ],
  },
  {
    id: 'exchange-xml',
    path: '/reports/exchange-xml',
    group: 'raporlar',
    icon: FileCode,
    titleKey: 'docs.exchangeXml.title',
    summaryKey: 'docs.exchangeXml.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.exchangeXml.s0.body',
        body: 'Günlük büro döviz belgesini XML olarak indirmek için kullanılır. Canlı GİB gönderimi yoktur.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.exchangeXml.s1.b0', 'docs.help.exchangeXml.s1.b1'],
        bullets: [
          'Tarih ve şubeyi seçin.',
          'XML indir ile dosyayı kaydedin.',
        ],
      },
    ],
  },
  {
    id: 'emanet-new',
    path: '/cari/emanet/new',
    group: 'cari',
    icon: Landmark,
    titleKey: 'docs.emanetNew.title',
    summaryKey: 'docs.emanetNew.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.emanetNew.s0.body',
        body: 'Müşterinin nakit veya kıymetli madenini emanete almak için yeni kayıt oluşturur.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.emanetNew.s1.b0', 'docs.help.emanetNew.s1.b1', 'docs.help.emanetNew.s1.b2'],
        bullets: [
          'Müşteriyi seçin.',
          'Cins, tutar/gram ve açıklama girin.',
          'Kaydedince emanet listesine düşer; kasa bakiyesi buna göre güncellenir.',
        ],
      },
    ],
  },
  {
    id: 'incoming-remittance',
    path: '/transfer/incoming',
    group: 'transfer',
    icon: Inbox,
    titleKey: 'docs.incomingRemittance.title',
    summaryKey: 'docs.incomingRemittance.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.incomingRemittance.s0.body',
        body: 'Muhabir üzerinden gelen havaleyi kabul etmek, teslim kodu üretmek ve lehtara ödemek için kullanılır.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: [
          'docs.help.incomingRemittance.s1.b0',
          'docs.help.incomingRemittance.s1.b1',
          'docs.help.incomingRemittance.s1.b2',
        ],
        bullets: [
          'Gerekirse muhabir kaydı ekleyin.',
          'Gönderen, lehtar ve tutarı girip havaleyi kaydedin; teslim kodunu not alın.',
          'Lehtar gelince teslim kodu ile ödemeyi yapın veya kaydı iptal edin.',
        ],
      },
    ],
  },
  {
    id: 'watchlist',
    path: '/admin/watchlist',
    group: 'yonetim',
    icon: ShieldAlert,
    titleKey: 'docs.watchlist.title',
    summaryKey: 'docs.watchlist.summary',
    sections: [
      {
        title: 'Amaç',
        titleKey: 'docs.section.amac',
        bodyKey: 'docs.help.watchlist.s0.body',
        body: 'Büronun kendi izleme listesini tutar, isim taraması yapar ve kimlik eşiğini yönetir. Dış liste kopyalanmaz.',
      },
      {
        title: 'Adımlar',
        titleKey: 'docs.section.admlar',
        bulletKeys: ['docs.help.watchlist.s1.b0', 'docs.help.watchlist.s1.b1', 'docs.help.watchlist.s1.b2'],
        bullets: [
          'Kimlik eşiğini IQD olarak kaydedin.',
          'İsim tarayarak eşleşme olup olmadığını görün.',
          'Gerekirse kişiyi listeye ekleyin veya kaydı pasife alın.',
        ],
      },
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// YARDIMCI FONKSİYONLAR
// ─────────────────────────────────────────────────────────────────────────────

function normalizeDocPath(path: string): string {
  if (!path) return '/';
  const trimmed = path.split('?')[0]?.split('#')[0] ?? path;
  if (trimmed.length > 1 && trimmed.endsWith('/')) return trimmed.slice(0, -1);
  return trimmed || '/';
}

function paramPathToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .split('/')
    .map((seg) => (seg.startsWith(':') ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
  return new RegExp(`^${escaped}$`);
}

export function findDocByPath(path: string): DocEntry | undefined {
  const normalized = normalizeDocPath(path);

  const exact = DOC_ENTRIES.find((d) => d.path === normalized);
  if (exact) return exact;

  const parameterized = DOC_ENTRIES.find((d) => d.path.includes(':') && paramPathToRegExp(d.path).test(normalized));
  if (parameterized) return parameterized;

  // En uzun prefix (örn: /cari/emanet/xyz → /cari/emanet/:id zaten parametre ile yakalanır)
  const prefixMatches = DOC_ENTRIES.filter(
    (d) => d.path !== '/' && !d.path.includes(':') && normalized.startsWith(d.path + '/'),
  ).sort((a, b) => b.path.length - a.path.length);

  return prefixMatches[0];
}

export function findDocById(id: string): DocEntry | undefined {
  return DOC_ENTRIES.find((d) => d.id === id);
}

export function getDocsByGroup(): Array<{ group: DocGroup; entries: DocEntry[] }> {
  return DOC_GROUPS.map((g) => ({
    group: g,
    entries: DOC_ENTRIES.filter((d) => d.group === g.id),
  })).filter((g) => g.entries.length > 0);
}

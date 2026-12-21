// EXPAY Exchange — Merkezi Dokümantasyon Sayfası
// Tüm ekranların listesi + arama + kategori filtresi + her sayfa için tam rehber

import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, BookOpen, X, ChevronRight } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageDocModal } from '@/components/shared/PageInfoButton';
import { DOC_ENTRIES, DOC_GROUPS, findDocById, resolveDocSection, type DocEntry } from '@/lib/docs-registry';
import { cn } from '@/lib/cn';

function EntryCard({ entry, onOpen }: { entry: DocEntry; onOpen: (e: DocEntry) => void }) {
  const { t } = useTranslation();
  const title = t(entry.titleKey);
  const summary = t(entry.summaryKey);

  return (
    <button
      type="button"
      onClick={() => onOpen(entry)}
      className="group flex w-full flex-col gap-2 rounded-xl border border-gray-200 bg-white p-4 text-left shadow-sm transition-all hover:border-blue-300 hover:shadow-md dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600 transition-colors group-hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 dark:group-hover:bg-blue-950/60">
            <entry.icon className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-slate-50">{title}</h3>
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-gray-500 dark:text-slate-500">{entry.path}</div>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 flex-shrink-0 text-gray-400 transition-colors group-hover:text-blue-600 dark:text-slate-500" />
      </div>
      {summary && summary !== entry.summaryKey && (
        <p className="line-clamp-2 text-xs leading-relaxed text-gray-600 dark:text-slate-400">{summary}</p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {entry.sections.slice(0, 3).map((s, i) => (
          <span
            key={i}
            className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600 dark:bg-slate-800 dark:text-slate-400"
          >
            {resolveDocSection(s, t).title}
          </span>
        ))}
      </div>
    </button>
  );
}

export function DocsPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [modalEntry, setModalEntry] = useState<DocEntry | null>(null);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return DOC_ENTRIES.filter((e) => {
      if (activeGroup !== 'all' && e.group !== activeGroup) return false;
      if (!q) return true;
      const title = t(e.titleKey).toLocaleLowerCase();
      const summary = t(e.summaryKey).toLocaleLowerCase();
      const path = e.path.toLocaleLowerCase();
      const sectionText = e.sections
        .map((s) => {
          const resolved = resolveDocSection(s, t);
          return [resolved.title, resolved.body, ...(resolved.bullets ?? []), resolved.example?.title, resolved.example?.body]
            .filter(Boolean)
            .join(' ');
        })
        .join(' ')
        .toLocaleLowerCase();
      return title.includes(q) || summary.includes(q) || path.includes(q) || sectionText.includes(q);
    });
  }, [query, activeGroup, t]);

  const groupedResults = useMemo(() => {
    const map = new Map<string, DocEntry[]>();
    for (const e of filteredEntries) {
      const list = map.get(e.group) ?? [];
      list.push(e);
      map.set(e.group, list);
    }
    return map;
  }, [filteredEntries]);

  // ?page=xxx → modal aç
  useEffect(() => {
    const pageId = searchParams.get('page');
    if (pageId) {
      const entry = findDocById(pageId);
      if (entry) setModalEntry(entry);
    }
  }, [searchParams]);

  const openEntry = (entry: DocEntry) => {
    setModalEntry(entry);
    setSearchParams({ page: entry.id });
  };

  const closeModal = () => {
    setModalEntry(null);
    searchParams.delete('page');
    setSearchParams(searchParams);
  };

  const stats = {
    total: DOC_ENTRIES.length,
    groups: DOC_GROUPS.length,
    showing: filteredEntries.length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('docs.page.title')}
        description={t('docs.page.description')}
        icon={BookOpen}
      />

      {/* Arama + İstatistik */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('docs.searchPlaceholder')}
            className="h-10 w-full pl-10 pr-10"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-slate-400">
          <span>
            <span className="font-semibold text-blue-600 dark:text-blue-400">{stats.showing}</span> / {stats.total} {t('docs.entriesCount')}
          </span>
          <span className="hidden sm:inline">•</span>
          <span className="hidden sm:inline">{stats.groups} {t('docs.groupCount')}</span>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        {/* Sol sidebar — kategori filtresi */}
        <aside className="mobile-no-scrollbar flex gap-1 overflow-x-auto pb-1 lg:sticky lg:top-4 lg:block lg:space-y-1 lg:self-start lg:overflow-visible lg:pb-0">
          <button
            type="button"
            onClick={() => setActiveGroup('all')}
            className={cn(
              'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors lg:w-full',
              activeGroup === 'all'
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                : 'text-gray-700 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-slate-800',
            )}
          >
            <BookOpen className="h-4 w-4" />
            {t('docs.allGroups')}
            <span className="ml-auto text-xs text-gray-400">{DOC_ENTRIES.length}</span>
          </button>
          {DOC_GROUPS.map((g) => {
            const count = DOC_ENTRIES.filter((e) => e.group === g.id).length;
            if (count === 0) return null;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setActiveGroup(g.id)}
                className={cn(
                  'flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors lg:w-full',
                  activeGroup === g.id
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                    : 'text-gray-700 hover:bg-gray-100 dark:text-slate-300 dark:hover:bg-slate-800',
                )}
              >
                <g.icon className="h-4 w-4" />
                {t(g.titleKey)}
                <span className="ml-auto text-xs text-gray-400">{count}</span>
              </button>
            );
          })}
        </aside>

        {/* Sağ içerik — sayfa kartları */}
        <main className="space-y-6">
          {filteredEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50/50 p-12 text-center dark:border-slate-700 dark:bg-slate-900/40">
              <Search className="mb-3 h-10 w-10 text-gray-300 dark:text-slate-600" />
              <p className="text-sm font-medium text-gray-700 dark:text-slate-300">{t('docs.noResults')}</p>
              <p className="mt-1 text-xs text-gray-500 dark:text-slate-500">{t('docs.noResultsHint')}</p>
            </div>
          ) : activeGroup === 'all' ? (
            Array.from(groupedResults.entries()).map(([groupId, entries]) => {
              const group = DOC_GROUPS.find((g) => g.id === groupId);
              if (!group) return null;
              return (
                <section key={groupId}>
                  <div className="mb-3 flex items-center gap-2">
                    <group.icon className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    <h2 className="text-base font-semibold text-gray-900 dark:text-slate-50">
                      {t(group.titleKey)}
                    </h2>
                    <span className="text-xs text-gray-500 dark:text-slate-500">({entries.length})</span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {entries.map((e) => (
                      <EntryCard key={e.id} entry={e} onOpen={openEntry} />
                    ))}
                  </div>
                </section>
              );
            })
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredEntries.map((e) => (
                <EntryCard key={e.id} entry={e} onOpen={openEntry} />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Footer notu */}
      <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4 dark:border-blue-900/30 dark:bg-blue-950/30">
        <div className="flex items-start gap-3">
          <BookOpen className="h-5 w-5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
          <div>
            <p className="text-sm font-medium text-blue-900 dark:text-blue-200">{t('docs.footer.title')}</p>
            <p className="mt-1 text-xs leading-relaxed text-blue-800/80 dark:text-blue-300/80">
              {t('docs.footer.body')}
            </p>
            <Link
              to="/"
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900 dark:text-blue-300 dark:hover:text-blue-100"
            >
              {t('docs.footer.backToDashboard')} →
            </Link>
          </div>
        </div>
      </div>

      {modalEntry && <PageDocModal entry={modalEntry} onClose={closeModal} />}
    </div>
  );
}

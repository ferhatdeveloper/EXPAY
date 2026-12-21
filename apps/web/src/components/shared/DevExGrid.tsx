import { ReactNode, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from 'lucide-react';

export type DevExAlign = 'left' | 'center' | 'right';

export interface DevExColumn<T> {
  key: string;
  caption: ReactNode;
  dataField?: string;
  render?: (row: T) => ReactNode;
  calculateCellValue?: (row: T) => string | number | boolean | Date | null | undefined;
  alignment?: DevExAlign;
  width?: number | string;
  minWidth?: number;
  allowFiltering?: boolean;
  allowSorting?: boolean;
  allowHiding?: boolean;
  fixed?: boolean;
  cssClass?: string;
}

function rawValue<T extends object>(row: T, column: DevExColumn<T>) {
  if (column.calculateCellValue) return column.calculateCellValue(row);
  const field = column.dataField ?? column.key;
  return (row as Record<string, unknown>)[field];
}

function textValue<T extends object>(row: T, column: DevExColumn<T>) {
  const value = rawValue(row, column);
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function compareValues(a: unknown, b: unknown) {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  const na = typeof a === 'number' ? a : Number(a);
  const nb = typeof b === 'number' ? b : Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && String(a).trim() !== '' && String(b).trim() !== '') {
    return na - nb;
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

function alignClass(align?: DevExAlign) {
  if (align === 'right') return 'text-end';
  if (align === 'center') return 'text-center';
  return 'text-start';
}

export function DevExGrid<T extends object>({
  data,
  columns,
  keyExpr,
  rowKey,
  noDataText,
  onRowClick,
  rowClassName,
  loading = false,
  pageSize = 25,
  paging = true,
  search = true,
  filterRow = true,
  className,
}: {
  data: T[];
  columns: DevExColumn<T>[];
  keyExpr?: string;
  rowKey?: (row: T) => string;
  noDataText?: string;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T) => string | undefined;
  loading?: boolean;
  pageSize?: number;
  paging?: boolean;
  search?: boolean;
  filterRow?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(pageSize);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [chooserOpen, setChooserOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const visibleColumns = columns.filter((column) => !hidden[column.key]);

  const resolveKey = (row: T, index: number) => {
    if (rowKey) return rowKey(row);
    if (keyExpr) return String((row as Record<string, unknown>)[keyExpr] ?? index);
    return String(index);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.filter((row) => {
      if (q) {
        const hit = columns.some((column) => textValue(row, column).toLowerCase().includes(q));
        if (!hit) return false;
      }
      return columns.every((column) => {
        const needle = filters[column.key]?.trim().toLowerCase();
        if (!needle) return true;
        return textValue(row, column).toLowerCase().includes(needle);
      });
    });
  }, [data, columns, query, filters]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const column = columns.find((item) => item.key === sortKey);
    if (!column) return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const result = compareValues(rawValue(a, column), rawValue(b, column));
      return sortDir === 'asc' ? result : -result;
    });
    return copy;
  }, [filtered, columns, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / size));
  const currentPage = Math.min(page, pageCount);
  const paged = paging ? sorted.slice((currentPage - 1) * size, currentPage * size) : sorted;

  useEffect(() => {
    setPage(1);
  }, [query, filters, sortKey, sortDir, size, data]);

  const toggleSort = (column: DevExColumn<T>) => {
    const sortable = column.allowSorting ?? (column.allowFiltering ?? column.key !== 'actions');
    if (!sortable) return;
    if (sortKey !== column.key) {
      setSortKey(column.key);
      setSortDir('asc');
      return;
    }
    if (sortDir === 'asc') {
      setSortDir('desc');
      return;
    }
    setSortKey(null);
  };

  const emptyText = loading ? t('common.loading') : (noDataText ?? t('common.noRecords'));

  return (
    <div className={className ?? 'expay-table'}>
      <div className="mb-2 grid grid-cols-2 gap-2 lg:flex lg:flex-wrap lg:items-center">
        {search ? (
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('common.searchPlaceholder')}
            className="col-span-2 h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-base outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 lg:min-w-[12rem] lg:flex-1 lg:text-sm"
          />
        ) : null}
        <div className="col-span-2 flex items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setChooserOpen((v) => !v)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Columns3 className="h-3.5 w-3.5" />
            {t('common.columns')}
          </button>
          {chooserOpen ? (
            <div className="absolute end-0 z-20 mt-1 w-52 rounded-lg border border-gray-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {columns
                .filter((column) => column.allowHiding ?? column.key !== 'actions')
                .map((column) => (
                  <label key={column.key} className="flex items-center gap-2 rounded px-2 py-1.5 text-xs text-gray-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={!hidden[column.key]}
                      onChange={() => setHidden((prev) => ({ ...prev, [column.key]: !prev[column.key] }))}
                    />
                    <span>{typeof column.caption === 'string' ? column.caption : column.key}</span>
                  </label>
                ))}
            </div>
          ) : null}
        </div>
        {filterRow ? (
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="inline-flex h-10 items-center rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 lg:hidden"
          >
            {t('common.columnFilters')}
          </button>
        ) : null}
        <span className="text-xs text-gray-500 dark:text-slate-400">{t('common.recordCount', { count: sorted.length })}</span>
        </div>
      </div>

      <div className="hidden overflow-x-auto rounded-lg border border-gray-200 dark:border-slate-800 lg:block">
        <table className="min-w-full border-collapse text-sm">
          <thead className="bg-gray-50 dark:bg-slate-900">
            <tr>
              {visibleColumns.map((column) => {
                const sortable = column.allowSorting ?? (column.allowFiltering ?? column.key !== 'actions');
                const active = sortKey === column.key;
                return (
                  <th
                    key={column.key}
                    style={{ width: column.width, minWidth: column.minWidth }}
                    className={`border-b border-gray-200 px-3 py-2 font-semibold text-gray-600 dark:border-slate-800 dark:text-slate-300 ${alignClass(column.alignment)} ${column.cssClass ?? ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSort(column)}
                      className={`inline-flex items-center gap-1 ${sortable ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <span>{column.caption}</span>
                      {sortable ? (
                        active ? (
                          sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-40" />
                        )
                      ) : null}
                    </button>
                  </th>
                );
              })}
            </tr>
            {filterRow ? (
              <tr>
                {visibleColumns.map((column) => {
                  const filterable = column.allowFiltering ?? column.key !== 'actions';
                  return (
                    <th key={`${column.key}-filter`} className="border-b border-gray-200 px-2 py-1.5 dark:border-slate-800">
                      {filterable ? (
                        <input
                          value={filters[column.key] ?? ''}
                          onChange={(e) => setFilters((prev) => ({ ...prev, [column.key]: e.target.value }))}
                          className="h-8 w-full rounded border border-gray-200 bg-white px-2 text-xs outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      ) : null}
                    </th>
                  );
                })}
              </tr>
            ) : null}
          </thead>
          <tbody>
            {paged.map((row, index) => (
              <tr
                key={resolveKey(row, index)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`border-b border-gray-100 odd:bg-white even:bg-gray-50/70 hover:bg-blue-50/60 dark:border-slate-800 dark:odd:bg-slate-950 dark:even:bg-slate-900/60 dark:hover:bg-slate-800 ${
                  onRowClick ? 'cursor-pointer' : ''
                } ${rowClassName?.(row) ?? ''}`}
              >
                {visibleColumns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-3 py-2 align-middle text-gray-800 dark:text-slate-100 ${alignClass(column.alignment)} ${column.cssClass ?? ''}`}
                  >
                    {column.render ? column.render(row) : textValue(row, column) || '—'}
                  </td>
                ))}
              </tr>
            ))}
            {!paged.length ? (
              <tr>
                <td colSpan={Math.max(visibleColumns.length, 1)} className="px-3 py-8 text-center text-sm text-gray-500 dark:text-slate-400">
                  {emptyText}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {filterRow && mobileFiltersOpen ? (
        <div className="mb-2 grid grid-cols-2 gap-2 lg:hidden">
          {visibleColumns
            .filter((column) => column.allowFiltering ?? column.key !== 'actions')
            .map((column) => (
              <label key={`${column.key}-mobile-filter`} className="space-y-1">
                <span className="text-xs font-semibold text-gray-500 dark:text-slate-400">
                  {typeof column.caption === 'string' ? column.caption : column.key}
                </span>
                <input
                  value={filters[column.key] ?? ''}
                  onChange={(e) => setFilters((prev) => ({ ...prev, [column.key]: e.target.value }))}
                  placeholder={typeof column.caption === 'string' ? column.caption : column.key}
                  className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-base outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            ))}
          <button
            type="button"
            onClick={() => setFilters({})}
            className="h-10 rounded-lg border border-gray-200 px-3 text-sm font-semibold text-gray-700 dark:border-slate-700 dark:text-slate-200"
          >
            {t('common.clearFilters')}
          </button>
        </div>
      ) : null}

      <div className="space-y-2 lg:hidden">
        {paged.map((row, index) => (
          <div
            key={resolveKey(row, index)}
            role={onRowClick ? 'button' : undefined}
            tabIndex={onRowClick ? 0 : undefined}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            onKeyDown={
              onRowClick
                ? (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onRowClick(row);
                    }
                  }
                : undefined
            }
            className={`w-full rounded-xl border border-gray-200 bg-white p-3 text-start dark:border-slate-800 dark:bg-slate-900 ${
              onRowClick ? 'cursor-pointer' : ''
            } ${rowClassName?.(row) ?? ''}`}
          >
            {visibleColumns.map((column) => (
              <div key={column.key} className="flex items-start justify-between gap-3 border-b border-gray-100 py-1.5 last:border-0 dark:border-slate-800">
                <span className="shrink-0 text-[11px] font-semibold text-gray-500 dark:text-slate-400">
                  {typeof column.caption === 'string' ? column.caption : column.key}
                </span>
                <span className="min-w-0 text-end text-sm text-gray-900 dark:text-slate-100">
                  {column.render ? column.render(row) : textValue(row, column) || '—'}
                </span>
              </div>
            ))}
          </div>
        ))}
        {!paged.length ? (
          <div className="rounded-xl border border-gray-200 px-3 py-8 text-center text-sm text-gray-500 dark:border-slate-800 dark:text-slate-400">
            {emptyText}
          </div>
        ) : null}
      </div>

      {paging ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 dark:text-slate-400">
          <select
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            className="h-10 rounded-lg border border-gray-200 bg-white px-3 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 lg:h-9 lg:px-2"
          >
            {[10, 25, 50, 100].map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-10 rounded-lg border border-gray-200 px-3 disabled:opacity-40 dark:border-slate-700 lg:h-9"
            >
              {t('common.previous')}
            </button>
            <span>
              {currentPage} / {pageCount}
            </span>
            <button
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              className="h-10 rounded-lg border border-gray-200 px-3 disabled:opacity-40 dark:border-slate-700 lg:h-9"
            >
              {t('common.next')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

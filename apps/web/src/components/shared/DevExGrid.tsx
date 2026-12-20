import { ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import DataGrid, {
  Column,
  ColumnChooser,
  FilterRow,
  HeaderFilter,
  Pager,
  Paging,
  Scrolling,
  SearchPanel,
  Sorting,
} from 'devextreme-react/data-grid';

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

  const rows = useMemo(() => {
    if (keyExpr && !rowKey) return data;
    return data.map((row, index) => ({
      ...row,
      _dxKey: rowKey ? rowKey(row) : String(index),
    }));
  }, [data, keyExpr, rowKey]);

  const resolvedKey = keyExpr && !rowKey ? keyExpr : '_dxKey';

  return (
    <div className={className ?? 'expay-dx-grid'}>
      <DataGrid
        dataSource={rows}
        keyExpr={resolvedKey}
        showBorders
        showColumnLines
        showRowLines
        rowAlternationEnabled
        hoverStateEnabled
        columnAutoWidth
        allowColumnResizing
        columnResizingMode="widget"
        allowColumnReordering
        wordWrapEnabled={false}
        noDataText={loading ? t('common.loading') : (noDataText ?? t('common.noRecords'))}
        onRowClick={
          onRowClick
            ? (event) => {
                if (event.rowType === 'data' && event.data) onRowClick(event.data as T);
              }
            : undefined
        }
        onRowPrepared={
          rowClassName
            ? (event) => {
                if (event.rowType !== 'data' || !event.data || !event.rowElement) return;
                const extra = rowClassName(event.data as T);
                if (extra) event.rowElement.classList.add(...extra.split(/\s+/).filter(Boolean));
              }
            : undefined
        }
      >
        <Sorting mode="multiple" />
        <Scrolling mode="standard" showScrollbar="always" useNative />
        <SearchPanel visible={search} width={240} placeholder={t('common.searchPlaceholder')} />
        <FilterRow visible={filterRow} />
        <HeaderFilter visible />
        <ColumnChooser enabled mode="select" />
        <Paging enabled={paging} defaultPageSize={pageSize} />
        <Pager
          visible={paging}
          showInfo
          showPageSizeSelector
          allowedPageSizes={[10, 25, 50, 100]}
          showNavigationButtons
        />
        {columns.map((column) => {
          const caption = typeof column.caption === 'string' ? column.caption : column.key;
          const filterable = column.allowFiltering ?? column.key !== 'actions';
          return (
            <Column
              key={column.key}
              dataField={column.dataField ?? column.key}
              caption={caption}
              alignment={column.alignment}
              width={column.width}
              minWidth={column.minWidth}
              allowFiltering={filterable}
              allowSorting={column.allowSorting ?? filterable}
              allowHiding={column.allowHiding ?? true}
              allowHeaderFiltering={filterable}
              fixed={column.fixed}
              cssClass={column.cssClass}
              calculateCellValue={
                column.calculateCellValue
                  ? (row: T) => column.calculateCellValue?.(row)
                  : undefined
              }
              headerCellRender={
                typeof column.caption === 'string'
                  ? undefined
                  : () => <span>{column.caption}</span>
              }
              cellRender={
                column.render
                  ? (cell) => column.render?.(cell.data as T)
                  : undefined
              }
            />
          );
        })}
      </DataGrid>
    </div>
  );
}

import { ReactNode } from 'react';
import { DevExColumn, DevExGrid } from '@/components/shared/DevExGrid';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  width?: string;
  className?: string;
}

export function DataTable<T extends object>({
  columns,
  data,
  emptyMessage,
  rowKey,
  onRowClick,
}: {
  columns: Column<T>[];
  data: T[];
  emptyMessage?: string;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
}) {
  const dxColumns: DevExColumn<T>[] = columns.map((column) => ({
    key: column.key,
    caption: column.header,
    render: column.render,
    width: column.width,
    alignment: column.className?.includes('text-right')
      ? 'right'
      : column.className?.includes('text-center')
        ? 'center'
        : undefined,
    allowFiltering: Boolean(column.header) && column.key !== 'actions',
    allowSorting: Boolean(column.header) && column.key !== 'actions',
    allowHiding: column.key !== 'actions',
  }));

  return (
    <DevExGrid
      data={data}
      columns={dxColumns}
      rowKey={rowKey}
      noDataText={emptyMessage}
      onRowClick={onRowClick}
    />
  );
}

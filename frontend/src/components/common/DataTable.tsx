import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'

export interface Column<T> {
  key: string
  header: string
  sortKey?: string
  className?: string
  render: (row: T) => ReactNode
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[]
  keyExtractor: (row: T) => string
  ordering?: string
  onSortChange?: (nextOrdering: string) => void
  onRowClick?: (row: T) => void
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  ordering = '',
  onSortChange,
  onRowClick,
}: DataTableProps<T>) {
  const handleSort = (sortKey: string) => {
    if (!onSortChange) return
    if (ordering === sortKey) {
      onSortChange(`-${sortKey}`)
    } else {
      onSortChange(sortKey)
    }
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium uppercase tracking-wider text-slate-500">
            {columns.map((col) => {
              const isAsc = col.sortKey && ordering === col.sortKey
              const isDesc = col.sortKey && ordering === `-${col.sortKey}`
              return (
                <th key={col.key} className={`px-4 py-3 font-semibold ${col.className ?? ''}`}>
                  {col.sortKey && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => handleSort(col.sortKey!)}
                      className="inline-flex items-center gap-1 hover:text-slate-800"
                    >
                      <span>{col.header}</span>
                      {isAsc ? (
                        <ArrowUp className="h-3 w-3" />
                      ) : isDesc ? (
                        <ArrowDown className="h-3 w-3" />
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {data.map((row) => (
            <tr
              key={keyExtractor(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={
                onRowClick
                  ? 'cursor-pointer transition-colors hover:bg-slate-50/90'
                  : 'transition-colors hover:bg-slate-50/60'
              }
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-4 py-3 align-middle text-slate-700 ${col.className ?? ''}`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

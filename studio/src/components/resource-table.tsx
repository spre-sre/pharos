import { cn } from "@/lib/utils";

export type Column<T> = {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
};

type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  selectedKey?: string;
  onSelect?: (row: T) => void;
  emptyMessage?: string;
  loading?: boolean;
};

export function ResourceTable<T>({
  columns,
  rows,
  rowKey,
  selectedKey,
  onSelect,
  emptyMessage = "No resources",
  loading,
}: Props<T>) {
  if (loading) {
    return (
      <div className="rounded-md border border-[var(--color-border)] p-8 text-center text-sm text-[var(--color-muted-foreground)]">
        Loading…
      </div>
    );
  }
  if (!rows.length) {
    return (
      <div className="rounded-md border border-[var(--color-border)] p-8 text-center text-sm text-[var(--color-muted-foreground)]">
        {emptyMessage}
      </div>
    );
  }
  return (
    <div className="overflow-auto rounded-md border border-[var(--color-border)]">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead className="bg-[var(--color-muted)] text-xs uppercase tracking-wide text-[var(--color-muted-foreground)]">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={cn("px-3 py-2 font-medium", c.className)}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const key = rowKey(row);
            const selected = key === selectedKey;
            return (
              <tr
                key={key}
                className={cn(
                  "border-t border-[var(--color-border)]",
                  onSelect && "cursor-pointer hover:bg-[var(--color-accent)]",
                  selected && "bg-[var(--color-accent)]",
                )}
                onClick={() => onSelect?.(row)}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-3 py-2 align-top", c.className)}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
import { JsonView } from "@/components/json-view";
import { asArray } from "@/lib/mcp-result";

function isRecord(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function textBlock(body: string) {
  return <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap text-xs">{body}</pre>;
}

/** Readable default view for MCP tool payloads (Developer view remains raw JSON). */
export function StructuredMcpResult({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <p className="text-sm text-[var(--color-muted-foreground)]">No data</p>;
  }

  if (typeof value === "string") {
    return textBlock(value);
  }

  if (Array.isArray(value)) {
    const rows = value.filter(isRecord);
    if (rows.length === 0) {
      return <JsonView value={value} />;
    }
    const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].slice(0, 8);
    return (
      <div className="overflow-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--color-border)]">
              {keys.map((k) => (
                <th key={k} className="px-2 py-1 font-medium">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 100).map((row, i) => (
              <tr key={i} className="border-b border-[var(--color-border)]/60">
                {keys.map((k) => (
                  <td key={k} className="max-w-[14rem] truncate px-2 py-1 font-mono">
                    {formatCell(row[k])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 100 ? (
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
            Showing 100 of {rows.length} rows — use Developer view for full JSON.
          </p>
        ) : null}
      </div>
    );
  }

  if (isRecord(value)) {
    if (typeof value.text === "string") {
      return textBlock(value.text);
    }
    if (value.error !== undefined) {
      return (
        <div className="space-y-2 text-sm">
          <p className="font-medium text-[var(--color-destructive)]">Tool reported an error</p>
          <p>{String(value.error)}</p>
          {value.message ? <p className="text-[var(--color-muted-foreground)]">{String(value.message)}</p> : null}
          {value.hint ? <p className="text-xs">{String(value.hint)}</p> : null}
        </div>
      );
    }
  }

  const arr = asArray(value);
  if (arr.length > 1) {
    return <StructuredMcpResult value={arr} />;
  }

  return <JsonView value={value} />;
}

function formatCell(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}
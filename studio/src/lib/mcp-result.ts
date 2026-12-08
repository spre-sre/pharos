/** Extract rows from heterogeneous Pharos tool payloads. */
export function asArray<T = Record<string, unknown>>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    if (Array.isArray(o.items)) return o.items as T[];
    if (Array.isArray(o.results)) return o.results as T[];
    if (o.error) return [{ error: o.error } as T];
  }
  return [];
}

export function hasErrorRow(rows: unknown[]): boolean {
  return rows.some((r) => r && typeof r === "object" && "error" in (r as object));
}

export function pipelineStatusBucket(
  status: string | undefined,
): "running" | "succeeded" | "failed" | "unknown" {
  const s = (status ?? "").toLowerCase();
  if (s.includes("fail") || s === "false") return "failed";
  if (s.includes("success") || s === "true" || s === "succeeded") return "succeeded";
  if (s.includes("run") || s.includes("pending") || s.includes("progress")) return "running";
  return "unknown";
}
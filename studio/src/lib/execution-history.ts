export type ExecutionRecord = {
  id: string;
  toolName: string;
  arguments: Record<string, unknown>;
  result?: unknown;
  error?: string;
  durationMs: number;
  at: string;
};

const KEY = "pharos-studio-exec-v1";
const MAX = 100;

const SENSITIVE_KEYS = /token|password|secret|credential|authorization|kubeconfig/i;

export function redactValue(key: string, value: unknown): unknown {
  if (SENSITIVE_KEYS.test(key)) return "[redacted]";
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = redactValue(k, v);
    }
    return out;
  }
  return value;
}

export function loadHistory(): ExecutionRecord[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return [];
    return JSON.parse(raw) as ExecutionRecord[];
  } catch {
    return [];
  }
}

export function appendHistory(entry: Omit<ExecutionRecord, "id" | "at">): ExecutionRecord {
  const record: ExecutionRecord = {
    ...entry,
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    arguments: redactValue("arguments", entry.arguments) as Record<string, unknown>,
  };
  const next = [record, ...loadHistory()].slice(0, MAX);
  sessionStorage.setItem(KEY, JSON.stringify(next));
  return record;
}

export function clearHistory(): void {
  sessionStorage.removeItem(KEY);
}
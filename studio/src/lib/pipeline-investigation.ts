import { pipelineStatusBucket } from "./mcp-result";

export type TaskRunRow = {
  name?: string;
  status?: string;
  task?: string;
  pipeline_run?: string;
  started_at?: string;
  duration?: string;
};

export type TaskRunSummary = {
  total: number;
  succeeded: number;
  failed: number;
  running: number;
  cancelled: number;
  skipped: number;
  unknown: number;
};

export function summarizeTaskRuns(rows: TaskRunRow[]): TaskRunSummary {
  const s: TaskRunSummary = {
    total: rows.length,
    succeeded: 0,
    failed: 0,
    running: 0,
    cancelled: 0,
    skipped: 0,
    unknown: 0,
  };
  for (const r of rows) {
    const st = (r.status ?? "").toLowerCase();
    if (st.includes("cancel")) s.cancelled++;
    else if (st.includes("skip")) s.skipped++;
    else {
      const b = pipelineStatusBucket(r.status);
      if (b === "failed") s.failed++;
      else if (b === "succeeded") s.succeeded++;
      else if (b === "running") s.running++;
      else s.unknown++;
    }
  }
  return s;
}

/** Extract Tekton-friendly fields from get_kubernetes_resource pipelinerun payload. */
export function pipelineStatusFromResource(raw: unknown): {
  reason?: string;
  message?: string;
  startTime?: string;
  completionTime?: string;
  conditions?: Array<{ type?: string; status?: string; reason?: string; message?: string }>;
} {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const inner =
    (o.resource as Record<string, unknown> | undefined) ??
    (o.data as Record<string, unknown> | undefined) ??
    o;
  const status = (inner.status ?? o.status) as Record<string, unknown> | undefined;
  if (!status || typeof status !== "object") return {};
  const conditions = Array.isArray(status.conditions)
    ? (status.conditions as Array<Record<string, unknown>>).map((c) => ({
        type: c.type as string | undefined,
        status: c.status as string | undefined,
        reason: c.reason as string | undefined,
        message: c.message as string | undefined,
      }))
    : undefined;
  const primary = conditions?.[0];
  return {
    reason: primary?.reason,
    message: primary?.message,
    startTime: status.startTime as string | undefined,
    completionTime: status.completionTime as string | undefined,
    conditions,
  };
}

export type PipelineLogsViewModel = {
  pods: Array<{ name: string; phase: "text" | "error" | "info"; content: string }>;
  metadata?: Record<string, unknown>;
  emptyMessage?: string;
};

export function buildPipelineLogsView(raw: unknown): PipelineLogsViewModel {
  if (raw == null) return { pods: [], emptyMessage: "No logs loaded" };
  if (typeof raw === "string") {
    return { pods: [{ name: "log", phase: "text", content: raw }] };
  }
  if (typeof raw !== "object") return { pods: [], emptyMessage: String(raw) };
  const o = raw as Record<string, unknown>;
  if (typeof o.error === "string") {
    return {
      pods: [{ name: "error", phase: "error", content: o.error }],
      emptyMessage: typeof o.note === "string" ? o.note : undefined,
    };
  }
  if (typeof o.info === "string") {
    return { pods: [{ name: "info", phase: "info", content: o.info }] };
  }

  const metadata =
    o._metadata && typeof o._metadata === "object"
      ? (o._metadata as Record<string, unknown>)
      : undefined;

  const pods: PipelineLogsViewModel["pods"] = [];
  for (const [key, val] of Object.entries(o)) {
    if (key.startsWith("_")) continue;
    if (typeof val === "string") {
      pods.push({ name: key, phase: "text", content: val });
    } else if (Array.isArray(val)) {
      pods.push({ name: key, phase: "text", content: val.map(String).join("\n") });
    } else if (val && typeof val === "object") {
      pods.push({ name: key, phase: "text", content: JSON.stringify(val, null, 2) });
    }
  }
  return {
    pods,
    metadata,
    emptyMessage: pods.length === 0 ? "No pod logs in response" : undefined,
  };
}
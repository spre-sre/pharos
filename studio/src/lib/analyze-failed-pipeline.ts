/** Types and pure parsing for Pharos `analyze_failed_pipeline` (no invented fields). */

export type RcaFailedStep = {
  step_name?: string;
  exit_code?: number;
  reason?: string;
};

export type RcaFailedTask = {
  task_name?: string;
  task_run?: string;
  status?: string;
  message?: string;
  error_patterns?: string[];
  error_categories?: Record<string, number>;
  pod?: string;
  failed_steps?: RcaFailedStep[];
  logs_unavailable?: boolean;
  logs_unavailable_reason?: string;
};

export type AnalyzeFailedPipelinePayload = {
  pipeline_name?: string;
  pipeline_status?: string;
  overall_message?: string;
  failed_task_count?: number;
  failed_tasks?: RcaFailedTask[];
  probable_root_cause?: string;
  recommended_actions?: string[];
  error?: string;
  status?: string;
  message?: string;
  suggestions?: string[];
  namespace?: string;
  pipeline_run?: string;
};

export type FindingBucket = "confirmed" | "potential" | "missing_evidence" | "undetermined";

export type RcaFinding = {
  bucket: FindingBucket;
  title: string;
  detail?: string;
  items?: string[];
};

export type RcaInvestigationReport = {
  raw: AnalyzeFailedPipelinePayload | { error: string };
  error?: string;
  notFound?: boolean;
  pipelineName?: string;
  pipelineStatus?: string;
  overallMessage?: string;
  failedTaskCount?: number;
  taskCountsFromMessage?: {
    completed?: number;
    failed?: number;
    cancelled?: number;
    skipped?: number;
  };
  failedTaskRuns: RcaFailedTask[];
  probableRootCause?: string;
  recommendedActions: string[];
  limitations: string[];
  logAvailability: Array<{
    taskRun?: string;
    pod?: string;
    available: boolean;
    reason?: string;
  }>;
  timeoutSignals: string[];
  findings: RcaFinding[];
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

export function unwrapAnalyzeFailedPipeline(raw: unknown): AnalyzeFailedPipelinePayload | { error: string } {
  if (!isRecord(raw)) return { error: "Empty or invalid RCA response" };
  if (typeof raw.error === "string") return { error: raw.error };
  return raw as AnalyzeFailedPipelinePayload;
}

function parseTaskCountsFromMessage(msg?: string): RcaInvestigationReport["taskCountsFromMessage"] {
  if (!msg) return undefined;
  const completed = msg.match(/Tasks Completed:\s*(\d+)/i)?.[1];
  const failed = msg.match(/Failed[:\s]*(\d+)/i)?.[1];
  const cancelled = msg.match(/Cancelled[:\s]*(\d+)/i)?.[1];
  const skipped = msg.match(/Skipped[:\s]*(\d+)/i)?.[1];
  if (!completed && !failed) return undefined;
  return {
    completed: completed ? Number(completed) : undefined,
    failed: failed ? Number(failed) : undefined,
    cancelled: cancelled ? Number(cancelled) : undefined,
    skipped: skipped ? Number(skipped) : undefined,
  };
}

function isUndeterminedCause(text: string): boolean {
  return /^(unknown|indeterminate)/i.test(text.trim());
}

function dedupePatterns(patterns: string[], limit = 8): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of patterns) {
    const key = p.replace(/\d{4}-\d{2}-\d{2}[^\s]*/g, "<TS>").slice(0, 200);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
    if (out.length >= limit) break;
  }
  return out;
}

function collectTimeoutSignals(payload: AnalyzeFailedPipelinePayload): string[] {
  const signals: string[] = [];
  const root = payload.probable_root_cause ?? "";
  if (/timeout/i.test(root)) signals.push(root);

  for (const task of payload.failed_tasks ?? []) {
    if (task.message && /timeout|deadline|exceeded/i.test(task.message)) {
      signals.push(`${task.task_run ?? task.task_name}: ${task.message}`);
    }
    for (const step of task.failed_steps ?? []) {
      if (step.reason && /timeout|deadline/i.test(step.reason)) {
        signals.push(`Step ${step.step_name}: ${step.reason}`);
      }
    }
    for (const pat of task.error_patterns ?? []) {
      if (/timeout|deadline|exceeded/i.test(pat)) {
        signals.push(pat.slice(0, 200));
      }
    }
  }
  return [...new Set(signals)].slice(0, 10);
}

export function buildRcaInvestigationReport(raw: unknown): RcaInvestigationReport {
  const unwrapped = unwrapAnalyzeFailedPipeline(raw);
  if ("error" in unwrapped && !("pipeline_status" in unwrapped)) {
    return {
      raw: unwrapped,
      error: unwrapped.error,
      failedTaskRuns: [],
      recommendedActions: [],
      limitations: [],
      logAvailability: [],
      timeoutSignals: [],
      findings: [{ bucket: "undetermined", title: "Analysis failed", detail: unwrapped.error }],
    };
  }

  const payload = unwrapped as AnalyzeFailedPipelinePayload;

  if (payload.status === "not_found") {
    return {
      raw: payload,
      notFound: true,
      error: payload.message,
      failedTaskRuns: [],
      recommendedActions: payload.suggestions ?? [],
      limitations: payload.suggestions ?? [],
      logAvailability: [],
      timeoutSignals: [],
      findings: [
        {
          bucket: "missing_evidence",
          title: "PipelineRun not found",
          detail: payload.message,
        },
      ],
    };
  }

  const failedTaskRuns = payload.failed_tasks ?? [];
  const logAvailability = failedTaskRuns.map((t) => ({
    taskRun: t.task_run,
    pod: t.pod,
    available: !t.logs_unavailable,
    reason: t.logs_unavailable_reason,
  }));

  const limitations: string[] = [];
  for (const t of failedTaskRuns) {
    if (t.logs_unavailable && t.logs_unavailable_reason) {
      limitations.push(`${t.task_run ?? t.task_name}: ${t.logs_unavailable_reason}`);
    }
  }

  const findings: RcaFinding[] = [];

  if (payload.pipeline_status || payload.overall_message) {
    findings.push({
      bucket: "confirmed",
      title: "Pipeline execution summary",
      detail: [payload.pipeline_status, payload.overall_message].filter(Boolean).join(" — "),
    });
  }

  for (const task of failedTaskRuns) {
    const label = task.task_run ?? task.task_name ?? "TaskRun";
    if (task.status || task.message) {
      findings.push({
        bucket: "confirmed",
        title: `Failed TaskRun: ${label}`,
        detail: [task.status, task.message].filter(Boolean).join(" — "),
      });
    }
    for (const step of task.failed_steps ?? []) {
      findings.push({
        bucket: "confirmed",
        title: `Failed step: ${step.step_name ?? "?"}`,
        detail: `Exit code ${step.exit_code ?? "?"}${step.reason ? ` (${step.reason})` : ""}`,
      });
    }
    const patterns = dedupePatterns(task.error_patterns ?? []);
    if (patterns.length > 0) {
      findings.push({
        bucket: "confirmed",
        title: `Log / error signals: ${label}`,
        items: patterns,
      });
    } else if (task.logs_unavailable) {
      findings.push({
        bucket: "missing_evidence",
        title: `No log analysis: ${label}`,
        detail: task.logs_unavailable_reason ?? "Logs were not available for this task.",
      });
    }
  }

  const cause = payload.probable_root_cause?.trim();
  if (cause) {
    findings.push({
      bucket: isUndeterminedCause(cause) ? "undetermined" : "potential",
      title: isUndeterminedCause(cause) ? "Root cause undetermined" : "Probable root cause (Pharos)",
      detail: cause,
    });
  }

  if ((payload.recommended_actions ?? []).length > 0) {
    findings.push({
      bucket: "potential",
      title: "Recommended actions (Pharos)",
      items: payload.recommended_actions,
    });
  }

  return {
    raw: payload,
    pipelineName: payload.pipeline_name,
    pipelineStatus: payload.pipeline_status,
    overallMessage: payload.overall_message,
    failedTaskCount: payload.failed_task_count,
    taskCountsFromMessage: parseTaskCountsFromMessage(payload.overall_message),
    failedTaskRuns,
    probableRootCause: cause,
    recommendedActions: payload.recommended_actions ?? [],
    limitations,
    logAvailability,
    timeoutSignals: collectTimeoutSignals(payload),
    findings,
  };
}
import { pipelineStatusFromResource } from "@/lib/pipeline-investigation";
import type { TaskRunRow, TaskRunSummary } from "@/lib/pipeline-investigation";

export function PipelineStatusPanel({
  statusDetail,
  taskSummary,
  pipelineRunName,
}: {
  statusDetail: unknown;
  taskSummary: TaskRunSummary;
  pipelineRunName?: string | null;
}) {
  const tekton = pipelineStatusFromResource(statusDetail);

  return (
    <div className="space-y-3 text-sm">
      {pipelineRunName ? (
        <p>
          <span className="text-[var(--color-muted-foreground)]">PipelineRun </span>
          <span className="font-mono">{pipelineRunName}</span>
        </p>
      ) : null}
      <dl className="grid gap-2 sm:grid-cols-2">
        <div>
          <dt className="text-xs text-[var(--color-muted-foreground)]">Condition reason</dt>
          <dd>{tekton.reason ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-muted-foreground)]">Message</dt>
          <dd className="text-xs">{tekton.message ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-muted-foreground)]">Started</dt>
          <dd className="font-mono text-xs">{tekton.startTime ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--color-muted-foreground)]">Completed</dt>
          <dd className="font-mono text-xs">{tekton.completionTime ?? "—"}</dd>
        </div>
      </dl>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted-foreground)]">
          TaskRuns in this pipeline
        </p>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          <li>Total {taskSummary.total}</li>
          <li className="text-emerald-700 dark:text-emerald-400">Succeeded {taskSummary.succeeded}</li>
          <li className="text-red-700 dark:text-red-400">Failed {taskSummary.failed}</li>
          <li>Running {taskSummary.running}</li>
          <li>Cancelled {taskSummary.cancelled}</li>
          <li>Skipped {taskSummary.skipped}</li>
          {taskSummary.unknown > 0 ? <li>Other {taskSummary.unknown}</li> : null}
        </ul>
      </div>
    </div>
  );
}

export type { TaskRunRow };
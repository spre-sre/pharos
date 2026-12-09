import { useMemo } from "react";
import { buildRcaInvestigationReport } from "@/lib/analyze-failed-pipeline";
import { FindingList } from "@/components/investigation-report";

export function RcaInvestigationReport({ data }: { data: unknown }) {
  const report = useMemo(() => buildRcaInvestigationReport(data), [data]);

  if (report.error && !report.pipelineStatus) {
    return (
      <div className="space-y-2 text-sm">
        <p className="text-[var(--color-destructive)]">{report.error}</p>
        <FindingList findings={report.findings} />
      </div>
    );
  }

  const counts = report.taskCountsFromMessage;

  return (
    <div className="space-y-4 text-sm">
      <section>
        <h4 className="font-semibold">Pipeline status</h4>
        <dl className="mt-2 grid gap-1 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-[var(--color-muted-foreground)]">Pipeline</dt>
            <dd className="font-mono">{report.pipelineName ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--color-muted-foreground)]">Status</dt>
            <dd>{report.pipelineStatus ?? "—"}</dd>
          </div>
          {report.overallMessage ? (
            <div className="sm:col-span-2">
              <dt className="text-xs text-[var(--color-muted-foreground)]">Summary</dt>
              <dd>{report.overallMessage}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      {counts || report.failedTaskCount != null ? (
        <section>
          <h4 className="font-semibold">Task execution</h4>
          <ul className="mt-2 flex flex-wrap gap-3 text-xs">
            {counts?.completed != null ? (
              <li>
                <span className="text-[var(--color-muted-foreground)]">Completed </span>
                {counts.completed}
              </li>
            ) : null}
            <li>
              <span className="text-[var(--color-muted-foreground)]">Failed (RCA) </span>
              {report.failedTaskCount ?? report.failedTaskRuns.length}
            </li>
            {counts?.cancelled != null ? (
              <li>
                <span className="text-[var(--color-muted-foreground)]">Cancelled </span>
                {counts.cancelled}
              </li>
            ) : null}
            {counts?.skipped != null ? (
              <li>
                <span className="text-[var(--color-muted-foreground)]">Skipped </span>
                {counts.skipped}
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      {report.timeoutSignals.length > 0 ? (
        <section>
          <h4 className="font-semibold">Timeout signals</h4>
          <ul className="mt-1 list-disc pl-4 font-mono text-xs">
            {report.timeoutSignals.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {report.logAvailability.length > 0 ? (
        <section>
          <h4 className="font-semibold">Log availability</h4>
          <ul className="mt-2 space-y-1 text-xs">
            {report.logAvailability.map((l) => (
              <li key={l.taskRun ?? l.pod}>
                <span className="font-mono">{l.taskRun ?? l.pod}</span>
                {" — "}
                {l.available ? (
                  <span className="text-emerald-700 dark:text-emerald-400">available</span>
                ) : (
                  <span className="text-amber-800 dark:text-amber-200">
                    unavailable{l.reason ? `: ${l.reason}` : ""}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {report.limitations.length > 0 ? (
        <section>
          <h4 className="font-semibold">Investigation limitations</h4>
          <ul className="mt-1 list-disc pl-4 text-xs text-[var(--color-muted-foreground)]">
            {report.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section>
        <h4 className="font-semibold">Findings</h4>
        <div className="mt-2">
          <FindingList findings={report.findings} />
        </div>
      </section>
    </div>
  );
}
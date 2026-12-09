import { useMemo } from "react";
import { buildPipelineLogsView } from "@/lib/pipeline-investigation";

export function PipelineLogsPanel({ logs }: { logs: unknown }) {
  const model = useMemo(() => buildPipelineLogsView(logs), [logs]);

  return (
    <div className="space-y-3 text-sm">
      {model.emptyMessage ? (
        <p className="text-[var(--color-muted-foreground)]">{model.emptyMessage}</p>
      ) : null}
      {model.metadata ? (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          Log metadata:{" "}
          {typeof model.metadata.token_estimate === "number"
            ? `~${model.metadata.token_estimate} tokens`
            : "see Raw JSON"}
          {model.metadata.truncated ? " · truncated to budget" : ""}
        </p>
      ) : null}
      {model.pods.map((pod) => (
        <div key={pod.name}>
          <p className="font-mono text-xs text-[var(--color-muted-foreground)]">{pod.name}</p>
          <pre
            className={`mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded border border-[var(--color-border)] p-2 text-xs ${
              pod.phase === "error" ? "border-red-500/40 bg-red-500/5" : "bg-[var(--color-muted)]/40"
            }`}
          >
            {pod.content}
          </pre>
        </div>
      ))}
    </div>
  );
}
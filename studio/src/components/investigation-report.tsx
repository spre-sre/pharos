import type { RcaFinding } from "@/lib/analyze-failed-pipeline";
import { cn } from "@/lib/utils";

const BUCKET_META: Record<
  RcaFinding["bucket"],
  { label: string; className: string }
> = {
  confirmed: {
    label: "Confirmed finding",
    className: "border-l-emerald-500 bg-emerald-500/5",
  },
  potential: {
    label: "Potential root cause / recommendation",
    className: "border-l-amber-500 bg-amber-500/5",
  },
  missing_evidence: {
    label: "Missing evidence",
    className: "border-l-slate-400 bg-slate-500/5",
  },
  undetermined: {
    label: "Undetermined",
    className: "border-l-violet-500 bg-violet-500/5",
  },
};

export function FindingList({ findings }: { findings: RcaFinding[] }) {
  if (findings.length === 0) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">No structured findings in this response.</p>
    );
  }
  return (
    <ul className="space-y-3">
      {findings.map((f, i) => {
        const meta = BUCKET_META[f.bucket];
        return (
          <li
            key={`${f.bucket}-${f.title}-${i}`}
            className={cn("rounded-md border border-[var(--color-border)] border-l-4 px-3 py-2", meta.className)}
          >
            <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted-foreground)]">
              {meta.label}
            </p>
            <p className="mt-0.5 text-sm font-medium">{f.title}</p>
            {f.detail ? (
              <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{f.detail}</p>
            ) : null}
            {f.items?.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">
                {f.items.map((item, j) => (
                  <li key={j} className="font-mono text-xs leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
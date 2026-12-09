import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { InvestigationGuide } from "@/lib/investigation-guides";

export function InvestigationGuideCard({ guide }: { guide: InvestigationGuide }) {
  const [open, setOpen] = useState(true);

  return (
    <Card className="border-[var(--color-border)]">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">{guide.title}</CardTitle>
            <CardDescription className="mt-1">{guide.problem}</CardDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setOpen((o) => !o)}>
            {open ? "Hide guide" : "Show guide"}
            {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </Button>
        </div>
      </CardHeader>
      {open ? (
        <CardContent className="grid gap-4 text-sm md:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
              What you need
            </p>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              {guide.inputs.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
              Pharos tools used
            </p>
            <p className="mt-1 font-mono text-xs leading-relaxed">
              {guide.tools.join(" · ")}
            </p>
          </div>
          <div className="md:col-span-2">
            <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
              Reading results
            </p>
            <p className="mt-1">{guide.results}</p>
          </div>
          {guide.limitations.length ? (
            <div className="md:col-span-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2">
              <p className="text-xs font-medium text-amber-900 dark:text-amber-100">Limitations</p>
              <ul className="mt-1 list-inside list-disc text-xs text-amber-900 dark:text-amber-200">
                {guide.limitations.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}
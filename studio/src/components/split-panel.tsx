import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JsonView } from "@/components/json-view";

export function SplitPanel({
  title,
  structured,
  raw,
}: {
  title: string;
  structured: React.ReactNode;
  raw: unknown;
}) {
  const [showRaw, setShowRaw] = useState(false);
  return (
    <div className="flex h-full min-h-0 flex-col rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] px-3 py-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Button variant="ghost" size="sm" onClick={() => setShowRaw((s) => !s)}>
          {showRaw ? "Readable view" : "Developer view"}
          {showRaw ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {showRaw ? <JsonView value={raw ?? null} /> : structured}
      </div>
    </div>
  );
}
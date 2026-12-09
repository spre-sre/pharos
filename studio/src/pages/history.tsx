import { useState } from "react";
import { JsonView } from "@/components/json-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { clearHistory, loadHistory, type ExecutionRecord } from "@/lib/execution-history";

export function HistoryPage() {
  const [items, setItems] = useState<ExecutionRecord[]>(() => loadHistory());

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Execution History</h1>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Session tab only; sensitive fields redacted.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            clearHistory();
            setItems([]);
          }}
        >
          Clear
        </Button>
      </div>
      {items.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Empty</CardTitle>
            <CardDescription>
              Run tools from MCP Playground or guided investigations to populate history. Use entries
              to reproduce Pharos issues in Developer view.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        items.map((item) => (
          <Card key={item.id}>
            <CardHeader>
              <CardTitle className="text-sm font-mono">{item.toolName}</CardTitle>
              <CardDescription>
                {item.at} · {item.durationMs} ms
                {item.error ? ` · error` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <JsonView
                value={{
                  arguments: item.arguments,
                  result: item.result,
                  error: item.error,
                }}
              />
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
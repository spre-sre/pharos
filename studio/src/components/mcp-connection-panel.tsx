import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  fetchStatus,
  testMcpConnection,
  type McpConnectionTestResult,
  type StudioStatus,
} from "@/lib/api";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onClose: () => void;
  onUpdated?: () => void;
};

function Row({
  label,
  ok,
  detail,
  error,
  latencyMs,
}: {
  label: string;
  ok: boolean;
  detail?: string;
  error?: string;
  latencyMs?: number;
}) {
  return (
    <div className="flex gap-3 border-b border-[var(--color-border)] py-2 text-sm last:border-0">
      <span
        className={cn(
          "mt-1 h-2 w-2 shrink-0 rounded-full",
          ok ? "bg-emerald-500" : "bg-red-500",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{label}</p>
        {detail ? (
          <p className="text-xs text-[var(--color-muted-foreground)] break-all">{detail}</p>
        ) : null}
        {error ? <p className="text-xs text-[var(--color-destructive)]">{error}</p> : null}
      </div>
      {latencyMs !== undefined ? (
        <span className="shrink-0 text-xs text-[var(--color-muted-foreground)]">{latencyMs} ms</span>
      ) : null}
    </div>
  );
}

export function McpConnectionPanel({ open, onClose, onUpdated }: Props) {
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [testResult, setTestResult] = useState<McpConnectionTestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setStatus(await fetchStatus());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void refresh();
    setTestResult(null);
  }, [open, refresh]);

  const runTest = async (resetSession: boolean) => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testMcpConnection({ resetSession });
      setTestResult(result);
      await refresh();
      onUpdated?.();
    } catch (e) {
      setTestResult({
        ok: false,
        testedAt: new Date().toISOString(),
        config: {
          mcpUrl: status?.pharos.mcpUrl ?? "",
          healthUrl: status?.pharos.healthUrl ?? "",
          authConfigured: status?.pharos.authConfigured ?? false,
          transport: "streamable-http",
          configSource: status?.pharos.configSource ?? "environment",
        },
        steps: [],
        serverInfo: null,
        protocolVersion: null,
        toolCount: null,
        profile: null,
        extensions: null,
        listSourcesSummary: null,
        lastError: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setTesting(false);
    }
  };

  if (!open) return null;

  const c = status?.connectivity;
  const mcp = status?.mcp;
  const mcpReady = Boolean(mcp?.ready ?? mcp?.connected);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <Card className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden">
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle>MCP connection</CardTitle>
            <CardDescription>
              Live status from the Studio API — not cached in the browser. Health alone does not mean
              MCP tools work.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </CardHeader>
        <CardContent className="min-h-0 flex-1 space-y-4 overflow-y-auto">
          <div className="rounded border border-[var(--color-border)] px-3">
            {loading && !status ? (
              <p className="py-4 text-sm text-[var(--color-muted-foreground)]">Loading…</p>
            ) : c ? (
              <>
                <Row {...c.studioApi} label={c.studioApi.label} />
                <Row {...c.pharosHealth} label={c.pharosHealth.label} />
                <Row {...c.mcpReachable} label={c.mcpReachable.label} />
                <Row
                  ok={c.mcpAuth.ok}
                  label={c.mcpAuth.label}
                  detail={c.mcpAuth.detail}
                  error={c.mcpAuth.error}
                  latencyMs={c.mcpAuth.latencyMs}
                />
                <Row
                  ok={c.mcpSession.ok}
                  label={c.mcpSession.label}
                  detail={c.mcpSession.detail}
                  error={c.mcpSession.error}
                  latencyMs={c.mcpSession.latencyMs}
                />
                <Row {...c.mcpTools} label={c.mcpTools.label} />
              </>
            ) : (
              <p className="py-2 text-sm text-[var(--color-muted-foreground)]">No connectivity data.</p>
            )}
          </div>

          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
                Server
              </p>
              <p>{mcp?.serverInfo?.name ?? "—"}</p>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                v{mcp?.serverInfo?.version ?? "?"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
                Endpoint
              </p>
              <p className="break-all font-mono text-xs">{status?.pharos.mcpUrl}</p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
                Transport / protocol
              </p>
              <p>
                {status?.pharos.transport ?? "streamable-http"}
                {mcp?.session?.protocolVersion ? ` · MCP ${mcp.session.protocolVersion}` : ""}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
                Tools / profile
              </p>
              <p>
                {mcp?.toolCount ?? "—"} tools
                {status?.mcp.sources?.profile ? ` · ${status.mcp.sources.profile}` : ""}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
                Auth
              </p>
              <p>
                {status?.pharos.authConfigured ? "Bearer configured" : "No token in API env"}
                {mcpReady ? " · accepted" : ""}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
                Last MCP success
              </p>
              <p className="text-xs">
                {mcp?.lastSuccess
                  ? `${mcp.lastSuccess.operation} · ${mcp.lastSuccess.latencyMs} ms · ${new Date(mcp.lastSuccess.at).toLocaleString()}`
                  : "—"}
              </p>
            </div>
          </div>

          {status?.mcp.sources?.extensions?.length ? (
            <div>
              <p className="mb-1 text-xs font-medium uppercase text-[var(--color-muted-foreground)]">
                Extensions
              </p>
              <ul className="flex flex-wrap gap-2 text-xs">
                {status.mcp.sources.extensions.map((ext) => (
                  <li
                    key={ext.name}
                    className="rounded border border-[var(--color-border)] px-2 py-0.5"
                  >
                    {ext.name}: {ext.state}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {mcp?.error && !mcpReady ? (
            <p className="rounded border border-red-500/40 bg-red-500/10 px-2 py-1.5 text-sm text-red-800 dark:text-red-100">
              {mcp.error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={testing} onClick={() => void runTest(false)}>
              {testing ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
              Test MCP connection
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={testing}
              onClick={() => void runTest(true)}
            >
              Test (reset session)
            </Button>
            <Button size="sm" variant="ghost" disabled={loading} onClick={() => void refresh()}>
              Refresh
            </Button>
          </div>

          {testResult ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">
                Test run {testResult.ok ? "passed" : "failed"}
                {testResult.failedLayer ? ` at layer ${testResult.failedLayer}` : ""}
              </p>
              <ul className="rounded border border-[var(--color-border)] divide-y text-xs">
                {testResult.steps.map((s) => (
                  <li key={s.id} className="flex gap-2 px-2 py-1.5">
                    <span className={s.ok ? "text-emerald-600" : "text-red-600"}>
                      {s.ok ? "✓" : "✗"}
                    </span>
                    <span className="flex-1">
                      {s.label}
                      {s.detail ? ` — ${s.detail}` : ""}
                      {s.error ? ` — ${s.error}` : ""}
                    </span>
                    <span className="text-[var(--color-muted-foreground)]">{s.durationMs} ms</span>
                  </li>
                ))}
              </ul>
              {testResult.lastError ? (
                <p className="text-xs text-[var(--color-destructive)]">{testResult.lastError}</p>
              ) : null}
            </div>
          ) : null}

          <p className="text-xs text-[var(--color-muted-foreground)]">
            Kubernetes cluster authentication is separate — use Connect cluster and the Clusters page.
            Pharos may list many discovered kubeconfig sources; only probed clusters count as
            authenticated for investigation.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { JsonView } from "@/components/json-view";
import { McpConnectionPanel } from "@/components/mcp-connection-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  fetchMcpConfig,
  fetchStatus,
  reconnectMcp,
  resetMcpSession,
  testMcpConnection,
  updateMcpConfig,
  type McpConfigPayload,
  type McpConnectionTestResult,
  type StudioStatus,
} from "@/lib/api";
import { useCluster } from "@/context/cluster-context";

export function SettingsPage() {
  const { refreshAll } = useCluster();
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [mcpConfig, setMcpConfig] = useState<McpConfigPayload | null>(null);
  const [mcpUrl, setMcpUrl] = useState("");
  const [healthUrl, setHealthUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<McpConnectionTestResult | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setSaveMessage(null);
    try {
      const [st, cfg] = await Promise.all([fetchStatus(), fetchMcpConfig()]);
      setStatus(st);
      setMcpConfig(cfg);
      setMcpUrl(cfg.mcpUrl);
      setHealthUrl(cfg.healthUrl);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveMcpTargets = async () => {
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await updateMcpConfig({ mcpUrl, healthUrl });
      setSaveMessage(res.ok ? (res.message ?? "Saved") : (res.error ?? "Save failed"));
      await refresh();
      await refreshAll();
    } finally {
      setSaving(false);
    }
  };

  const runTest = async (resetSession: boolean) => {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await testMcpConnection({ resetSession }));
      await refresh();
      await refreshAll();
    } finally {
      setTesting(false);
    }
  };

  const mcpReady = Boolean(status?.mcp.ready ?? status?.mcp.connected);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            MCP targets are applied on the Studio API (127.0.0.1). Bearer tokens stay in environment
            files only — never in the browser.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setPanelOpen(true)}>
          MCP connection details
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>MCP server configuration</CardTitle>
          <CardDescription>
            Override Pharos MCP URL and health URL for this Studio session (saved to{" "}
            <code className="text-xs">studio/.mcp-runtime.json</code>, gitignored). Environment
            variables still supply the bearer token.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="block text-sm">
            MCP endpoint URL
            <input
              className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent px-2 py-1.5 font-mono text-xs"
              value={mcpUrl}
              onChange={(e) => setMcpUrl(e.target.value)}
              placeholder="http://127.0.0.1:8000/mcp"
            />
          </label>
          <label className="block text-sm">
            Health URL
            <input
              className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent px-2 py-1.5 font-mono text-xs"
              value={healthUrl}
              onChange={(e) => setHealthUrl(e.target.value)}
              placeholder="http://127.0.0.1:8000/health"
            />
          </label>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Source: {mcpConfig?.configSource ?? "—"} · Transport: streamable-http · Auth:{" "}
            {mcpConfig?.authConfigured ? "token configured" : "no token"}
          </p>
          <p className="text-xs text-[var(--color-muted-foreground)]">{mcpConfig?.tokenHint}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={saving} onClick={() => void saveMcpTargets()}>
              {saving ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null}
              Save MCP targets
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={testing}
              onClick={() => void runTest(false)}
            >
              Test MCP connection
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={testing}
              onClick={async () => {
                setTesting(true);
                try {
                  setTestResult(await reconnectMcp());
                  await refresh();
                  await refreshAll();
                } finally {
                  setTesting(false);
                }
              }}
            >
              Reconnect
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await resetMcpSession();
                await refresh();
              }}
            >
              Reset cached session
            </Button>
          </div>
          {saveMessage ? <p className="text-sm">{saveMessage}</p> : null}
          <p className="text-sm">
            Status:{" "}
            <span className={mcpReady ? "text-emerald-600" : "text-amber-600"}>
              {mcpReady
                ? `MCP ready (${status?.mcp.toolCount ?? 0} tools)`
                : status?.mcp.error ?? "MCP not ready"}
            </span>
          </p>
        </CardContent>
      </Card>

      {testResult ? (
        <Card>
          <CardHeader>
            <CardTitle>Last connection test</CardTitle>
            <CardDescription>
              {testResult.ok ? "All steps passed" : `Failed at ${testResult.failedLayer ?? "unknown"}`}
              {" · "}
              {new Date(testResult.testedAt).toLocaleString()}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <JsonView value={testResult} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Environment (reference)</CardTitle>
          <CardDescription>
            Prefer <code className="text-xs">./scripts/run-pharos-studio.sh</code> — writes{" "}
            <code className="text-xs">studio/.env.local</code> with a matching token.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm font-mono">
          <p>
            <span className="text-[var(--color-muted-foreground)]">PHAROS_MCP_URL</span> — env default
          </p>
          <p>
            <span className="text-[var(--color-muted-foreground)]">PHAROS_HTTP_TOKEN</span> /{" "}
            <span className="text-[var(--color-muted-foreground)]">LUMINO_HTTP_TOKEN</span>
          </p>
          <p>
            <span className="text-[var(--color-muted-foreground)]">STUDIO_API_PORT</span> — default
            3001
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Raw status</CardTitle>
            <CardDescription>Live `/api/status` payload.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
            Refresh
          </Button>
        </CardHeader>
        <CardContent>
          {status ? <JsonView value={status} /> : <p className="text-sm">Loading…</p>}
        </CardContent>
      </Card>

      <McpConnectionPanel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        onUpdated={() => void refreshAll()}
      />
    </div>
  );
}
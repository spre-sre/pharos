import { useCallback, useEffect, useState } from "react";
import { JsonView } from "@/components/json-view";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { fetchStatus, resetMcpSession, type StudioStatus } from "@/lib/api";
import { useCluster } from "@/context/cluster-context";

export function SettingsPage() {
  const { refreshAll } = useCluster();
  const [status, setStatus] = useState<StudioStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    await refreshAll();
    setLoading(true);
    try {
      setStatus(await fetchStatus());
    } finally {
      setLoading(false);
    }
  }, [refreshAll]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-[var(--color-muted-foreground)]">
          Connection targets are configured on the Studio API process (environment variables).
          Tokens are never stored in the browser.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Environment</CardTitle>
          <CardDescription>
            Prefer <code className="text-xs">./scripts/run-pharos-studio.sh</code> — writes{" "}
            <code className="text-xs">studio/.env.local</code> with a matching token.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm font-mono">
          <p>
            <span className="text-[var(--color-muted-foreground)]">PHAROS_MCP_URL</span> — default{" "}
            http://127.0.0.1:8000/mcp
          </p>
          <p>
            <span className="text-[var(--color-muted-foreground)]">PHAROS_HTTP_TOKEN</span> or{" "}
            <span className="text-[var(--color-muted-foreground)]">LUMINO_HTTP_TOKEN</span> — must
            match Pharos when serve_authed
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
            <CardTitle>Connection test</CardTitle>
            <CardDescription>Probes /health and MCP auth from the API server.</CardDescription>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                await resetMcpSession();
                await refresh();
              }}
            >
              Reset MCP session
            </Button>
            <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading}>
              Test
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {status ? <JsonView value={status} /> : <p className="text-sm">Loading…</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Start Pharos (HTTP)</CardTitle>
        </CardHeader>
        <CardContent className="font-mono text-xs leading-relaxed text-[var(--color-muted-foreground)]">
          <pre className="whitespace-pre-wrap">
{`cd /path/to/pharos
export KUBECONFIG=$HOME/.kube/config
export LUMINO_TRANSPORT=streamable-http
export LUMINO_HTTP_TOKEN='<secret>'
.venv/bin/python main.py`}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
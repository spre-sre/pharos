import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCluster } from "@/context/cluster-context";
import { connectClusterApi, fetchClusterInventory, fetchConnectPreflight } from "@/lib/api";

type Props = { open: boolean; onClose: () => void };

export function ConnectClusterDialog({ open, onClose }: Props) {
  const { refreshAll, selectCluster, loadNamespaces } = useCluster();
  const [tab, setTab] = useState<"oc" | "manual">("oc");
  const [displayName, setDisplayName] = useState("");
  const [ocCommand, setOcCommand] = useState("");
  const [server, setServer] = useState("");
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [pharosConfigWarning, setPharosConfigWarning] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void fetchConnectPreflight().then((p) => {
      if (cancelled) return;
      if (p.ok) setPharosConfigWarning(null);
      else setPharosConfigWarning(p.restartHint ?? "Restart Pharos via ./scripts/run-pharos-studio.sh --replace");
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const submit = async () => {
    setLoading(true);
    setError(null);
    setProgress("Validating API credentials…");
    try {
      const body =
        tab === "oc"
          ? { displayName, ocLoginCommand: ocCommand }
          : { displayName, server, token };
      setProgress("Registering cluster with Pharos connect_cluster…");
      const result = await connectClusterApi(body);
      if (!result.ok) {
        setError([result.error, result.hint].filter(Boolean).join(" "));
        setProgress(null);
        return;
      }
      setProgress("Refreshing sources and validating cluster auth…");
      await refreshAll();
      if (result.name) {
        const inv = await fetchClusterInventory();
        const cluster = inv.clusters.find(
          (c) =>
            c.routingSource === result.name ||
            c.contexts.some((ctx) => ctx.pharosSource === result.name),
        );
        if (cluster) {
          selectCluster(cluster.id);
          await loadNamespaces();
        }
      }
      setProgress(null);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setProgress(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <Card className="max-h-[90vh] w-full max-w-lg overflow-auto">
        <CardHeader>
          <CardTitle>Connect cluster</CardTitle>
          <CardDescription>
            Paste your <code className="text-xs">oc login</code> command or enter server + token.
            Credentials stay on the Studio API server only.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Button size="sm" variant={tab === "oc" ? "default" : "outline"} onClick={() => setTab("oc")}>
              oc login
            </Button>
            <Button
              size="sm"
              variant={tab === "manual" ? "default" : "outline"}
              onClick={() => setTab("manual")}
            >
              Server + token
            </Button>
          </div>
          <label className="block text-sm">
            Friendly name
            <input
              className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent px-2 py-1.5 text-sm"
              placeholder="prod-hub"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </label>
          {tab === "oc" ? (
            <label className="block text-sm">
              oc login command
              <textarea
                autoComplete="off"
                className="mt-1 min-h-[100px] w-full rounded border border-[var(--color-border)] bg-transparent px-2 py-1.5 font-mono text-xs"
                placeholder="oc login --token=sha256~... --server=https://api....:6443"
                value={ocCommand}
                onChange={(e) => setOcCommand(e.target.value)}
              />
            </label>
          ) : (
            <>
              <label className="block text-sm">
                API server URL
                <input
                  className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent px-2 py-1.5 text-sm"
                  value={server}
                  onChange={(e) => setServer(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                Bearer token
                <input
                  type="password"
                  autoComplete="off"
                  className="mt-1 w-full rounded border border-[var(--color-border)] bg-transparent px-2 py-1.5 text-sm"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </label>
            </>
          )}
          {pharosConfigWarning ? (
            <p className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-sm text-amber-900 dark:text-amber-100">
              Pharos is not configured for Connect cluster. {pharosConfigWarning}
            </p>
          ) : null}
          {progress ? (
            <p className="flex items-center gap-2 text-sm text-[var(--color-muted-foreground)]">
              <Loader2 className="h-4 w-4 animate-spin" /> {progress}
            </p>
          ) : null}
          {error ? <p className="text-sm text-[var(--color-destructive)]">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={() => void submit()} disabled={loading || !displayName.trim()}>
              Connect
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
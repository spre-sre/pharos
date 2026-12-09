# Pharos Studio (V01 MVP)

Interactive web UI for the Pharos MCP server. The browser talks to a **local Studio API** (port 3001) that holds MCP credentials and proxies JSON-RPC to Pharos streamable HTTP.

**Do not open `http://127.0.0.1:8000` in the browser** — that port is the MCP API (`/mcp`, `/health`), not this dashboard.

## Prerequisites

- Node.js 20+
- Pharos running with HTTP transport (see below)
- Valid kubeconfig on the Pharos process if you need cluster tools

## Quick start (one command)

From the repo root:

```bash
./scripts/run-pharos-studio.sh
```

This starts Pharos + Studio and opens http://127.0.0.1:5173. `Ctrl+C` stops both.

## Quick start (manual)

### 1. Start Pharos (terminal A)

```bash
cd /path/to/pharos
export KUBECONFIG="$HOME/.kube/config"
export LUMINO_TRANSPORT=streamable-http
export LUMINO_HTTP_TOKEN='choose-a-secret'
.venv/bin/python main.py
```

### 2. Start Studio (terminal B)

Use the one-command script (recommended) or ensure **the same token** reaches the Studio API process:

```bash
cd studio
npm install
export PHAROS_HTTP_TOKEN="$LUMINO_HTTP_TOKEN"   # must match Pharos
npm run dev
```

If Overview shows `authConfigured: false`, the API on port 3001 did not load a token — restart via `./scripts/run-pharos-studio.sh`.

Open **http://127.0.0.1:5173** (Vite). Overview and Settings should show MCP connected and tool count.

## Architecture

```text
Browser (5173)  →  Vite /api proxy  →  Studio API (3001)  →  Pharos (8000/mcp)
                                         Bearer token in env only
```

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PHAROS_MCP_URL` | `http://127.0.0.1:8000/mcp` | Pharos MCP endpoint |
| `PHAROS_HEALTH_URL` | derived from MCP origin + `/health` | Health probe |
| `PHAROS_HTTP_TOKEN` / `LUMINO_HTTP_TOKEN` | unset | Bearer token for `serve_authed` |
| `STUDIO_API_PORT` | `3001` | Studio API bind port |

## Cluster and project selectors

The top bar uses searchable comboboxes (not native `<select>`) for **Cluster** and **Project**.

- After namespaces load, **All Projects** is selected by default (`list_namespaces` via MCP).
- **All Projects** uses cross-namespace Pharos tools where supported (`search_resources_by_labels`, `list_recent_pipeline_runs`). Namespace-scoped tools prompt you to pick a single project — Studio never sends the sentinel value as a namespace to MCP.
- Switching clusters clears the project list and reloads namespaces for that cluster only.

## MCP connectivity and diagnostics

- Click **MCP ready / degraded / unreachable** in the top bar for a live connection panel (endpoint, transport, auth, session, tools, extensions).
- **Settings → MCP server configuration** — override MCP/health URLs (saved to `studio/.mcp-runtime.json`), run **Test MCP connection**, or **Reconnect**.
- Status is computed on each `/api/status` request on the Studio API (health → reachability → auth → session → `tools/list`). A green `/health` alone does not imply MCP tools work.
- Bearer tokens are configured only via env / `.env.local`, never via the browser.

## Validation

See [docs/VALIDATION.md](./docs/VALIDATION.md) for OpenShift live testing notes (MCP auth, TLS, oc comparison).

## Navigation

- **Workspace** — Overview, Clusters, Resource Explorer (live MCP lists for the selected project).
- **Investigations** — Guided workflows (pipelines, logs, events, health, predict, certificates) with readable results and Developer view for raw JSON.
- **Developer Tools** — MCP Playground, Execution History, Diagnostics (MCP layer tests), Settings.

Each investigation page documents required inputs, Pharos tools used, how to read results, and limitations.

## Known limitations (V01)

- Execution metrics on Overview are **session-only** (honest aggregates, not server telemetry).
- `connect_cluster` credential files live on the **Pharos host**; the browser never stores kubeconfig or tokens.
- Multi-cluster UX depends on Pharos `list_sources` / `connect_cluster`; stale kubeconfig contexts appear as `unconnected` until probed.
- When KubeArchive is disabled, historical pipeline logs may be missing; RCA may be incomplete (Studio shows Pharos payloads as-is).
- No embedded AI chat agent in V01.

See [docs/SCOPE.md](./docs/SCOPE.md) and [docs/VALIDATION.md](./docs/VALIDATION.md) for architecture boundaries and live validation notes.

## Honesty

Tool responses and logs are untrusted content. Partial or error payloads from Pharos are shown as returned.
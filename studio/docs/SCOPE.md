# Pharos Studio — scope alignment

Pharos Studio is a **visual, interactive layer** on top of the existing Pharos MCP server. It is not OpenShift Console, Grafana, or a separate infrastructure management platform.

## Purpose (unchanged from Pharos)

- Intelligent observability, troubleshooting, RCA, and MCP-based investigation
- **Read-only** cluster access; Honesty Contract for partial or missing data
- Pharos MCP is the **engine and single source of truth** for all investigation results

Studio adds: discovery, context selection, tool execution, presentation of Pharos outputs, execution history, and raw JSON for debugging/reproduction.

## Core objectives → Studio responsibility

| Objective | Studio | Pharos MCP |
|-----------|--------|------------|
| Connect OpenShift cluster(s) | UI to invoke `list_sources`, `connect_cluster`, `refresh_capabilities`; show connection state | Dial, credentials, extension detection |
| Discover projects/namespaces | Display `list_namespaces` results; warn on empty/ambiguous | API calls, RBAC, TLS |
| Cluster/project/resource context | Persistent selectors; inject `source` / `namespace` into tool calls | Tool parameters |
| Explore & execute MCP tools | Playground + contextual shortcuts | `tools/list`, `tools/call` |
| Investigate failed PipelineRuns | Investigation workspace calling Tekton/RCA tools | `list_pipelineruns`, `list_taskruns`, logs, `analyze_failed_pipeline`, etc. |
| Visualize analysis, evidence, logs, events | Render structured + raw views; distinguish confirmed vs incomplete | Tool payloads |
| Raw MCP inspect / reproduce | History, copy, rerun; optional request metadata | Protocol |
| Improve Pharos | Document gaps in `docs/VALIDATION.md` / issues | — |

## Non-goals

- Replacing OpenShift Console (no full resource graph, operator UI, or cluster admin)
- Replacing Grafana (no custom metrics dashboards unless via existing `prometheus_query` tools)
- Duplicate Kubernetes clients or analysis logic in TypeScript
- Mutating cluster resources
- Mandatory KubeArchive (detect via `list_sources`; disable archive UX when absent)
- Embedded AI chat agent (V01 scope)

## Architectural principles

1. **All cluster data** flows through MCP tools on the Studio API proxy (Bearer token server-side only).
2. **Presentation only** in React: tables, filters, split panels, status chips — inspired by console layout, not feature parity.
3. **Missing Pharos capability** → document as Pharos improvement; do not reimplement in Studio.
4. **Security**: no tokens in browser storage/logs; `connect_cluster` uses **credential references on the Pharos host**, never pasted kubeconfig in the UI.

## Immediate priorities (ordered)

### 1. MCP connectivity

- **Done (partial):** `studio/.env.local` sync via `run-pharos-studio.sh`; `loadStudioEnv()`; clear errors when `authConfigured: false`.
- **User action:** run `./scripts/run-pharos-studio.sh` so Pharos and Studio share one token.
- **Pharos-side (not Studio):** TLS/kubeconfig trust causing empty `list_namespaces` while `oc` works — see `VALIDATION.md`.

### 2. Secure manual cluster connection (UI)

- **V04:** Connect cluster dialog + `/clusters` page:
  - Parses `oc login --token --server` (no shell execution)
  - Manual server + token form
  - Server-side kubeconfig under `studio/.cluster-credentials/` → Pharos `connect_cluster`
  - Requires `LUMINO_CONFIG` from `run-pharos-studio.sh` (`credential_ref_roots`)
- **Previously planned:** Settings / Connection page:
  - Show discovered contexts from `list_sources`
  - Form: `name` + `credential_ref` (`kubeconfig:<host-path>#<context>`) submitted via proxy `tools/call` → `connect_cluster`
  - Never send raw tokens/kubeconfig bodies; refs must match Pharos allowlists on the server host
  - After connect: `refresh_capabilities`; refresh tool list

### 3. Dynamic project discovery

- **Done (partial):** namespace selector driven by `list_namespaces`
- **Next:** surface explicit errors when result is `[]` (RBAC vs TLS vs truly empty); optional filter/search

### 4. Contextual tool execution

- **Done (partial):** Playground injects `source` / `namespace`; Explorer/Pipelines call tools with context
- **Next:** tool-specific shortcuts (e.g. pipeline RCA) without hardcoding tool inventory

### 5. Pipeline investigation on real failures

- **Done (partial):** namespace-scoped filters; TaskRuns; logs; RCA report + Raw JSON
- **Next:** validate counts against `oc` once cluster API trust is fixed; timeline from tool payloads only

### 6. Clear interactive presentation

- **Done (partial):** full-width layout, top bar, split JSON, tables
- **Next:** RCA evidence sections mapped from Pharos response fields (no invented severity)

## OpenShift Console as inspiration only

Use console-like patterns where they help investigation:

- Namespace + resource context bar
- PipelineRun → TaskRun hierarchy
- Status badges and failure emphasis

Do **not** implement console-only surfaces (Deployments editor, Routes, OperatorHub, etc.) unless exposed through an existing Pharos tool.

## Capability gaps to track in Pharos (examples)

| Gap | Notes |
|-----|--------|
| TLS errors → empty lists | `list_namespaces` / Tekton tools should return structured errors, not `[]` |
| Cluster CA from kubeconfig | Python client should match `oc` trust for same `KUBECONFIG` |
| Single-PipelineRun status tool | Today: `get_kubernetes_resource` + Tekton tools; cluster-wide `get_tekton_pipeline_runs_status` is not per-run |
| List all deployments in namespace | No dedicated list tool; `search_resources_by_labels` is limited — document or add in Pharos |

---

**North star:** Make Pharos easier to understand, test, and adopt internally while keeping MCP as the only investigation engine.
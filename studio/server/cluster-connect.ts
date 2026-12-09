import path from "node:path";
import {
  CREDENTIALS_ROOT,
  credentialsDirFor,
  writeKubeconfigForToken,
} from "./cluster-credentials.js";
import { callMcpTool, getMcpClient, resolveConfig } from "./mcp.js";
import { parseOcLoginCommand, sanitizeClusterName } from "./oc-login.js";
import { resolveClusterTlsForConnect } from "./kubeconfig-tls.js";

export type ConnectInput = {
  displayName: string;
  ocLoginCommand?: string;
  server?: string;
  token?: string;
};

export async function validateClusterApi(server: string, token: string): Promise<{
  ok: boolean;
  status?: number;
  error?: string;
}> {
  const url = `${server.replace(/\/$/, "")}/apis`;
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: res.status,
        error:
          res.status === 401
            ? "Token rejected by API server (401)."
            : "Token valid but insufficient for /apis (403).",
      };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, error: `API returned HTTP ${res.status}` };
    }
    return { ok: true, status: res.status };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/certificate|SSL|TLS/i.test(msg)) {
      return {
        ok: false,
        error:
          "TLS verification failed. Pharos may need the cluster CA in kubeconfig — see studio/docs/VALIDATION.md.",
      };
    }
    return { ok: false, error: msg };
  }
}

export async function connectCluster(input: ConnectInput): Promise<{
  ok: boolean;
  name?: string;
  validation?: { ok: boolean; status?: number; error?: string };
  connect?: unknown;
  error?: string;
  hint?: string;
}> {
  const name = sanitizeClusterName(input.displayName);
  if (!name) {
    return { ok: false, error: "Enter a valid cluster name (letters, numbers, hyphens)." };
  }

  let server = input.server?.trim();
  let token = input.token?.trim();

  if (input.ocLoginCommand?.trim()) {
    const parsed = parseOcLoginCommand(input.ocLoginCommand);
    if ("error" in parsed) return { ok: false, error: parsed.error };
    server = parsed.server;
    token = parsed.token;
  }

  if (!server || !token) {
    return { ok: false, error: "Provide oc login command or server URL + token." };
  }

  const validation = await validateClusterApi(server, token);
  if (!validation.ok) {
    return { ok: false, validation, error: validation.error };
  }

  const tls = await resolveClusterTlsForConnect(server);
  if (!tls?.certificateAuthorityData && !tls?.insecureSkipTlsVerify) {
    return {
      ok: false,
      validation,
      error:
        "Could not obtain cluster TLS trust from kubeconfig or the API server handshake.",
      hint:
        "Check network access to the API URL and try again, or run oc login once to populate ~/.kube/config.",
    };
  }

  const { kubeconfigPath, contextName } = await writeKubeconfigForToken(name, server, token, {
    certificateAuthorityData: tls.certificateAuthorityData,
    insecureSkipTlsVerify: tls.insecureSkipTlsVerify,
  });
  const credentialRef = `kubeconfig:${kubeconfigPath}#${contextName}`;

  const c = await getMcpClient(resolveConfig());
  const connect = await callMcpTool(c, "connect_cluster", {
    name,
    credential_ref: credentialRef,
  });

  if (connect && typeof connect === "object" && "error" in (connect as object)) {
    const err = connect as { error?: string; code?: string; hint?: string };
    const errText = String(err.error ?? "");
    const tlsFailure = /SSL|CERTIFICATE|MaxRetry/i.test(errText);
    return {
      ok: false,
      validation,
      connect,
      error: tlsFailure
        ? "Pharos could not verify the cluster TLS certificate when dialing the API (self-signed or missing CA)."
        : err.error,
      hint:
        err.code === "ref_outside_allowlist"
          ? `Pharos was not started with Studio config (credential_ref_roots). From the repo root run: ./scripts/stop-pharos-studio.sh 2>/dev/null; ./scripts/run-pharos-studio.sh --replace`
          : err.code === "dial_failed" && tlsFailure
            ? "Ensure ~/.kube/config has certificate-authority-data for this API server (run oc login once), then Connect cluster again."
            : err.hint,
    };
  }

  const refreshed = await callMcpTool(c, "refresh_capabilities", {});
  const namespaces = await callMcpTool(c, "list_namespaces", { source: name });

  return {
    ok: true,
    name,
    validation,
    connect: { ...(connect as object), refresh: refreshed, namespaceCount: Array.isArray(namespaces) ? namespaces.length : null },
  };
}

export async function disconnectCluster(name: string): Promise<unknown> {
  const c = await getMcpClient(resolveConfig());
  return callMcpTool(c, "disconnect_cluster", { name });
}

export function credentialRefHint(): string {
  return `Credentials stored under ${credentialsDirFor("<name>")} (mode 0600). Tokens are not sent to the browser.`;
}

/** Probe whether Pharos connect_cluster allowlist includes the Studio credentials dir. */
export async function probeConnectClusterAllowlist(): Promise<{
  ok: boolean;
  credentialsRoot: string;
  code?: string;
  restartHint: string;
}> {
  const credentialsRoot =
    process.env.STUDIO_CREDENTIALS_ROOT?.trim() || CREDENTIALS_ROOT;
  const probePath = path.join(credentialsRoot, ".studio-allowlist-probe");
  const credentialRef = `kubeconfig:${probePath}#probe`;
  const restartHint =
    "From the pharos repo root: ./scripts/stop-pharos-studio.sh 2>/dev/null; ./scripts/run-pharos-studio.sh --replace";

  const c = await getMcpClient(resolveConfig());
  const result = await callMcpTool(c, "connect_cluster", {
    name: "__studio_allowlist_probe__",
    credential_ref: credentialRef,
  });

  if (result && typeof result === "object" && "code" in (result as object)) {
    const code = (result as { code?: string }).code;
    if (code === "ref_outside_allowlist") {
      return { ok: false, credentialsRoot, code, restartHint };
    }
    if (code === "duplicate_name") {
      return { ok: true, credentialsRoot, restartHint };
    }
    // context_not_found, dial_failed, etc. — allowlist passed
    if (code !== "raw_credential_rejected" && code !== "unknown_ref_scheme") {
      return { ok: true, credentialsRoot, restartHint };
    }
  }

  if (result && typeof result === "object" && "connected" in (result as object)) {
    return { ok: true, credentialsRoot, restartHint };
  }

  return { ok: false, credentialsRoot, restartHint };
}
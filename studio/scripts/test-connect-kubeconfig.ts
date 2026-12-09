/**
 * Smoke test: connect using token from kubeconfig (never prints token).
 * Usage:
 *   CLUSTER_TEST_SERVER=https://api.example.com:6443 npx tsx scripts/test-connect-kubeconfig.ts
 */
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { loadStudioEnv } from "../server/env.js";
import { connectCluster } from "../server/cluster-connect.js";

loadStudioEnv();

const SERVER = process.env.CLUSTER_TEST_SERVER;
if (!SERVER) {
  console.log("SKIP: set CLUSTER_TEST_SERVER to run kubeconfig connect smoke");
  process.exit(0);
}

async function tokenForServer(): Promise<string | null> {
  const kube = process.env.KUBECONFIG ?? path.join(homedir(), ".kube", "config");
  const doc = parseYaml(await readFile(kube, "utf8")) as {
    contexts?: Array<{ name: string; context: { cluster: string; user: string } }>;
    users?: Array<{ name: string; user: { token?: string } }>;
    clusters?: Array<{ name: string; cluster: { server?: string } }>;
  };
  const clusterNames = new Set<string>();
  const serverNorm = SERVER.replace(/\/$/, "");
  for (const c of doc.clusters ?? []) {
    const s = (c.cluster?.server ?? "").replace(/\/$/, "");
    if (s === serverNorm) clusterNames.add(c.name);
  }
  for (const ctx of doc.contexts ?? []) {
    if (!clusterNames.has(ctx.context.cluster)) continue;
    const user = (doc.users ?? []).find((u) => u.name === ctx.context.user);
    if (user?.user?.token) return user.user.token;
  }
  return null;
}

const token = await tokenForServer();
if (!token) {
  console.log("SKIP: no matching token in kubeconfig — use Connect Cluster in Studio UI");
  process.exit(0);
}

const result = await connectCluster({
  serverUrl: SERVER,
  bearerToken: token,
  label: "kubeconfig-smoke",
});
console.log(
  JSON.stringify(
    { ok: result.ok, status: result.connectionStatus, message: result.message },
    null,
    2,
  ),
);
import { chmod, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverDir = path.dirname(fileURLToPath(import.meta.url));
export const CREDENTIALS_ROOT = path.resolve(serverDir, "../.cluster-credentials");

export function credentialsDirFor(name: string): string {
  return path.join(CREDENTIALS_ROOT, name);
}

export type KubeClusterTls = {
  certificateAuthorityData?: string;
  insecureSkipTlsVerify?: boolean;
};

export async function writeKubeconfigForToken(
  clusterName: string,
  server: string,
  token: string,
  tls?: KubeClusterTls,
): Promise<{ kubeconfigPath: string; contextName: string }> {
  const dir = credentialsDirFor(clusterName);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const contextName = `${clusterName}-ctx`;
  const clusterBlock: Record<string, unknown> = { server };
  if (tls?.certificateAuthorityData) {
    clusterBlock["certificate-authority-data"] = tls.certificateAuthorityData;
  } else if (tls?.insecureSkipTlsVerify) {
    clusterBlock["insecure-skip-tls-verify"] = true;
  }
  const kubeconfig = {
    apiVersion: "v1",
    kind: "Config",
    clusters: [
      {
        name: clusterName,
        cluster: clusterBlock,
      },
    ],
    users: [
      {
        name: clusterName,
        user: { token },
      },
    ],
    contexts: [
      {
        name: contextName,
        context: { cluster: clusterName, user: clusterName },
      },
    ],
    "current-context": contextName,
  };
  const kubeconfigPath = path.join(dir, "config");
  await writeFile(kubeconfigPath, JSON.stringify(kubeconfig, null, 2), { mode: 0o600 });
  await writeFile(
    path.join(dir, "meta.json"),
    JSON.stringify(
      {
        displayName: clusterName,
        server,
        tlsFromKubeconfig: Boolean(tls?.certificateAuthorityData || tls?.insecureSkipTlsVerify),
        updatedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
  await chmod(dir, 0o700);
  return { kubeconfigPath, contextName };
}
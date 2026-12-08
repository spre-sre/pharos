import { readFile } from "node:fs/promises";
import tls from "node:tls";
import { URL } from "node:url";
import path from "node:path";
import { parse as parseYaml } from "yaml";
import { normalizeServerUrl } from "./cluster-groups.js";
import { kubeconfigPaths } from "./kubeconfig-load.js";

export type ClusterTlsMaterial = {
  certificateAuthorityData?: string;
  insecureSkipTlsVerify?: boolean;
  sourceKubeconfig?: string;
  /** How TLS trust was obtained */
  tlsSource?: "kubeconfig" | "tls-handshake";
};

type KubeconfigDoc = {
  clusters?: Array<{
    name?: string;
    cluster?: {
      server?: string;
      "certificate-authority-data"?: string;
      "certificate-authority"?: string;
      "insecure-skip-tls-verify"?: boolean;
    };
  }>;
};

async function loadKubeconfigDoc(filePath: string): Promise<KubeconfigDoc | null> {
  try {
    const text = await readFile(filePath, "utf8");
    const doc = parseYaml(text) as KubeconfigDoc;
    return doc?.clusters ? doc : null;
  } catch {
    return null;
  }
}

/** Find TLS trust material for an API server from the user's kubeconfig files. */
export async function findClusterTlsForServer(server: string): Promise<ClusterTlsMaterial | null> {
  const target = normalizeServerUrl(server);

  for (const kubePath of kubeconfigPaths()) {
    const doc = await loadKubeconfigDoc(kubePath);
    if (!doc?.clusters) continue;

    for (const entry of doc.clusters) {
      const srv = entry.cluster?.server;
      if (!srv || normalizeServerUrl(srv) !== target) continue;

      const cl = entry.cluster!;
      if (cl["certificate-authority-data"]) {
        return {
          certificateAuthorityData: cl["certificate-authority-data"],
          sourceKubeconfig: kubePath,
        };
      }
      if (cl["certificate-authority"]) {
        const rel = cl["certificate-authority"];
        const caFile = path.isAbsolute(rel)
          ? rel
          : path.resolve(path.dirname(kubePath), rel);
        try {
          const pem = await readFile(caFile, "utf8");
          return {
            certificateAuthorityData: Buffer.from(pem, "utf8").toString("base64"),
            sourceKubeconfig: kubePath,
          };
        } catch {
          /* try next cluster entry */
        }
      }
      if (cl["insecure-skip-tls-verify"]) {
        return { insecureSkipTlsVerify: true, sourceKubeconfig: kubePath };
      }
    }
  }

  return null;
}

function derToPem(der: Buffer): string {
  const b64 = der.toString("base64");
  const lines = b64.match(/.{1,64}/g)?.join("\n") ?? b64;
  return `-----BEGIN CERTIFICATE-----\n${lines}\n-----END CERTIFICATE-----\n`;
}

/** Fetch issuing CA PEM chain from API server TLS (after token /apis check succeeded). */
export function fetchCaBundleFromApiServer(server: string): Promise<string | null> {
  let host: string;
  let port: number;
  try {
    const u = new URL(server);
    host = u.hostname;
    port = u.port ? Number(u.port) : u.protocol === "http:" ? 80 : 443;
  } catch {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const socket = tls.connect(
      { host, port, servername: host, rejectUnauthorized: false },
      () => {
        const pemParts: string[] = [];
        const leaf = socket.getPeerCertificate(true);
        let cert: tls.PeerCertificate | null = leaf?.issuerCertificate ?? null;
        const seen = new Set<string>();
        while (cert && cert.raw && !seen.has(cert.fingerprint256 ?? "")) {
          seen.add(cert.fingerprint256 ?? derToPem(cert.raw));
          pemParts.push(derToPem(cert.raw));
          const next = cert.issuerCertificate;
          if (!next || next === cert) break;
          cert = next;
        }
        socket.end();
        if (pemParts.length === 0 && leaf?.raw) {
          pemParts.push(derToPem(leaf.raw));
        }
        resolve(pemParts.length ? pemParts.join("\n") : null);
      },
    );
    socket.setTimeout(15_000, () => {
      socket.destroy();
      resolve(null);
    });
    socket.on("error", () => resolve(null));
  });
}

/** Prefer kubeconfig CA; otherwise learn CA from API TLS handshake (OpenShift often omits CA in config). */
export async function resolveClusterTlsForConnect(
  server: string,
): Promise<ClusterTlsMaterial | null> {
  const fromKube = await findClusterTlsForServer(server);
  if (fromKube?.certificateAuthorityData || fromKube?.insecureSkipTlsVerify) {
    return { ...fromKube, tlsSource: "kubeconfig" };
  }

  const pem = await fetchCaBundleFromApiServer(server);
  if (pem) {
    return {
      certificateAuthorityData: Buffer.from(pem, "utf8").toString("base64"),
      tlsSource: "tls-handshake",
    };
  }

  return fromKube;
}
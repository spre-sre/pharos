import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { parse as parseYaml } from "yaml";

const execFileAsync = promisify(execFile);

export type KubeconfigView = {
  clusters: Array<{ name: string; cluster: { server: string } }>;
  contexts: Array<{
    name: string;
    context: { cluster: string; user: string; namespace?: string };
  }>;
  users: Array<{ name: string; user: Record<string, unknown> }>;
  "current-context"?: string;
  currentContext?: string;
};

export function kubeconfigPaths(): string[] {
  const raw = process.env.KUBECONFIG?.trim();
  if (raw) {
    return raw.split(path.delimiter).filter(Boolean);
  }
  return [path.join(homedir(), ".kube", "config")];
}

async function loadViaCli(
  kubePath: string,
  bin: string,
  args: string[],
): Promise<KubeconfigView | null> {
  try {
    const { stdout } = await execFileAsync(
      bin,
      [...args, "--kubeconfig", kubePath, "-o", "json"],
      { timeout: 12_000, env: process.env },
    );
    return JSON.parse(stdout) as KubeconfigView;
  } catch {
    return null;
  }
}

async function loadViaYamlFile(filePath: string): Promise<KubeconfigView | null> {
  try {
    const text = await readFile(filePath, "utf8");
    const doc = parseYaml(text) as Record<string, unknown>;
    if (!doc || typeof doc !== "object") return null;
    return {
      clusters: (doc.clusters as KubeconfigView["clusters"]) ?? [],
      contexts: (doc.contexts as KubeconfigView["contexts"]) ?? [],
      users: (doc.users as KubeconfigView["users"]) ?? [],
      "current-context": doc["current-context"] as string | undefined,
    };
  } catch {
    return null;
  }
}

/** Merge multiple kubeconfig files (later files override same named entries). */
export function mergeKubeconfigViews(views: KubeconfigView[]): KubeconfigView {
  const clusters = new Map<string, KubeconfigView["clusters"][0]>();
  const contexts = new Map<string, KubeconfigView["contexts"][0]>();
  const users = new Map<string, KubeconfigView["users"][0]>();
  let currentContext: string | undefined;

  for (const v of views) {
    for (const c of v.clusters ?? []) clusters.set(c.name, c);
    for (const c of v.contexts ?? []) contexts.set(c.name, c);
    for (const u of v.users ?? []) users.set(u.name, u);
    const cur = v.currentContext ?? v["current-context"];
    if (cur) currentContext = cur;
  }

  return {
    clusters: [...clusters.values()],
    contexts: [...contexts.values()],
    users: [...users.values()],
    currentContext,
  };
}

export async function loadKubeconfigView(): Promise<KubeconfigView> {
  const paths = kubeconfigPaths();
  const views: KubeconfigView[] = [];

  for (const p of paths) {
    let view =
      (await loadViaCli(p, "kubectl", ["config", "view"])) ??
      (await loadViaCli(p, "oc", ["config", "view"])) ??
      (await loadViaYamlFile(p));
    if (view) views.push(view);
  }

  if (views.length === 0) {
    return { clusters: [], contexts: [], users: [], currentContext: undefined };
  }
  return mergeKubeconfigViews(views);
}
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const studioRoot = path.resolve(serverDir, "..");
const repoRoot = path.resolve(studioRoot, "..");

/** Load key=value lines into process.env (does not log values). */
function loadEnvFile(filePath: string): void {
  if (!existsSync(filePath)) return;
  const text = readFileSync(filePath, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

export function loadStudioEnv(): void {
  const candidates = [
    process.env.STUDIO_ENV_FILE,
    path.join(studioRoot, ".env.local"),
    path.join(studioRoot, ".env"),
    path.join(repoRoot, ".pharos-studio.env"),
  ].filter((p): p is string => Boolean(p));

  for (const file of candidates) {
    loadEnvFile(file);
  }

  // Pharos child and Studio API should share the same bearer secret.
  if (!process.env.PHAROS_HTTP_TOKEN && process.env.LUMINO_HTTP_TOKEN) {
    process.env.PHAROS_HTTP_TOKEN = process.env.LUMINO_HTTP_TOKEN;
  }
}
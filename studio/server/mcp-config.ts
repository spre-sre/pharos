import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverDir = path.dirname(fileURLToPath(import.meta.url));
const studioRoot = path.resolve(serverDir, "..");
const RUNTIME_FILE = path.join(studioRoot, ".mcp-runtime.json");

export type McpRuntimeOverrides = {
  mcpUrl?: string;
  healthUrl?: string;
};

export function loadRuntimeOverrides(): McpRuntimeOverrides {
  if (!existsSync(RUNTIME_FILE)) return {};
  try {
    const raw = JSON.parse(readFileSync(RUNTIME_FILE, "utf8")) as McpRuntimeOverrides;
    return {
      mcpUrl: typeof raw.mcpUrl === "string" ? raw.mcpUrl.trim() : undefined,
      healthUrl: typeof raw.healthUrl === "string" ? raw.healthUrl.trim() : undefined,
    };
  } catch {
    return {};
  }
}

export function saveRuntimeOverrides(overrides: McpRuntimeOverrides): void {
  const next: McpRuntimeOverrides = {};
  if (overrides.mcpUrl?.trim()) next.mcpUrl = overrides.mcpUrl.trim();
  if (overrides.healthUrl?.trim()) next.healthUrl = overrides.healthUrl.trim();
  mkdirSync(studioRoot, { recursive: true });
  writeFileSync(RUNTIME_FILE, `${JSON.stringify(next, null, 2)}\n`, "utf8");
}

export function runtimeConfigPath(): string {
  return RUNTIME_FILE;
}
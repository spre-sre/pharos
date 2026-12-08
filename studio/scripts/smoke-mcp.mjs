#!/usr/bin/env node
/**
 * Smoke test Studio MCP stack (run while Pharos HTTP + matching token are up).
 * Usage:
 *   PHAROS_HTTP_TOKEN=... PHAROS_MCP_URL=http://127.0.0.1:8000/mcp node scripts/smoke-mcp.mjs
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const studioRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const proc = spawn(
  "npx",
  ["tsx", path.join(studioRoot, "scripts/smoke-mcp.ts")],
  {
    stdio: "inherit",
    env: process.env,
    cwd: studioRoot,
  },
);
proc.on("exit", (code) => process.exit(code ?? 1));
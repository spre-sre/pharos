import { loadStudioEnv } from "../server/env.js";
import { callMcpTool, getMcpClient, resolveConfig } from "../server/mcp.js";

async function main() {
  loadStudioEnv();
  const cfg = resolveConfig();
  if (!cfg.token) {
    console.error("FAIL: PHAROS_HTTP_TOKEN not set");
    process.exit(1);
  }
  const c = await getMcpClient(cfg);
  const tools = await c.listTools();
  console.log("tools:", tools.tools.length);
  const sources = await callMcpTool(c, "list_sources", {});
  console.log("list_sources:", JSON.stringify(sources).slice(0, 300));
  const ns = await callMcpTool(c, "list_namespaces", {});
  const names = Array.isArray(ns) ? ns : [];
  const testNs = process.env.SMOKE_NAMESPACE ?? "default";
  console.log("namespaces:", names.length, `has ${testNs}:`, names.includes(testNs));
  const pr = await callMcpTool(c, "list_pipelineruns", {
    namespace: testNs,
    limit: 10,
  });
  const runs = Array.isArray(pr) ? pr : [];
  console.log(`pipelineruns ${testNs}:`, runs.length);
  if (runs[0]) console.log("sample:", runs[0]);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
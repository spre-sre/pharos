/**
 * Pharos MCP `source` argument for the active cluster selection.
 * Never fall back to default when a named routing source is required.
 */
export function mcpSourceArg(
  clusterId: string | null,
  routingSource: string | null,
): Record<string, string> {
  if (!clusterId) return {};
  if (routingSource) return { source: routingSource };
  return {};
}
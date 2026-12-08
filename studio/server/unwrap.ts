/** Unwrap nested MCP / Pharos tool payloads (result wrappers, text JSON). */
export function unwrapPharosPayload(data: unknown): unknown {
  let v = data;
  for (let depth = 0; depth < 5; depth++) {
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if ("structuredContent" in o && o.structuredContent !== undefined) {
        v = o.structuredContent;
        continue;
      }
      if (
        "result" in o &&
        (Object.keys(o).length === 1 ||
          (Object.keys(o).length === 2 && "isError" in o))
      ) {
        v = o.result;
        continue;
      }
    }
    break;
  }
  return v;
}
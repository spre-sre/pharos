export type ParsedOcLogin = {
  server: string;
  token: string;
};

const TOKEN_RE = /--token(?:=|\s+)([^\s]+)/i;
const SERVER_RE = /--server(?:=|\s+)([^\s]+)/i;

/** Parse supported `oc login` flags only — does not execute shell. */
export function parseOcLoginCommand(input: string): ParsedOcLogin | { error: string } {
  const line = input
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l.includes("oc") && l.includes("login"));
  const text = (line ?? input).trim();

  if (!text.includes("login")) {
    return { error: "Paste an oc login command with --token and --server." };
  }
  if (/[;&|`$]/.test(text)) {
    return { error: "Unsupported characters in pasted command." };
  }

  const tokenMatch = text.match(TOKEN_RE);
  const serverMatch = text.match(SERVER_RE);
  if (!tokenMatch?.[1]) {
    return { error: "Missing --token in oc login command." };
  }
  if (!serverMatch?.[1]) {
    return { error: "Missing --server in oc login command." };
  }

  let server = serverMatch[1].replace(/^['"]|['"]$/g, "");
  const token = tokenMatch[1].replace(/^['"]|['"]$/g, "");

  if (!server.startsWith("https://")) {
    return { error: "Server must be an https:// API URL." };
  }

  try {
    const u = new URL(server);
    if (u.protocol !== "https:") {
      return { error: "Only https servers are allowed." };
    }
    server = u.origin;
  } catch {
    return { error: "Invalid --server URL." };
  }

  if (token.length < 8) {
    return { error: "Token looks too short." };
  }

  return { server, token };
}

export function sanitizeClusterName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
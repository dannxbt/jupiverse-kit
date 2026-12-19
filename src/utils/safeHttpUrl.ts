const LOCAL_HTTP_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function safeHttpUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
    if (parsed.protocol === "http:" && LOCAL_HTTP_HOSTS.has(parsed.hostname)) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function assertSafeRpcUrl(url: string): string {
  const safeUrl = safeHttpUrl(url);
  if (!safeUrl) {
    throw new Error("RPC URL must be https, or http on localhost");
  }
  return safeUrl;
}

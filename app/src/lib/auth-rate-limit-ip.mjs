import { isIP } from "node:net";

/**
 * Reads a single, syntactically valid client IP from the reverse-proxy header.
 * The deployment proxy must overwrite this header; this helper does not establish
 * that the sender is a trusted proxy.
 */
export function getRateLimitClientIp(request) {
  const value = request.headers.get("x-real-ip")?.trim();
  return value && isIP(value) ? value : null;
}

import { lookup } from "node:dns/promises";
import { isIP, type LookupFunction } from "node:net";

import { HttpError } from "./errors.js";

/** Returns true when the IP address can be reached on the public internet. */
export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split(".").map(Number);
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) || (a === 203 && b === 0)
    );
  }
  if (version === 6) {
    const v = address.toLowerCase();
    return !(
      v === "::" || v === "::1" || v.startsWith("fc") || v.startsWith("fd") ||
      v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") ||
      v.startsWith("feb") || v.startsWith("ff") || v.startsWith("::ffff:")
    );
  }
  return false;
}

export type ResolvedAddress = { url: URL; address: string; family: number };

/** Validates a URL is public HTTPS and resolves its address. */
export async function resolvePublicUrl(raw: string, errorCode: string, errorLabel: string): Promise<ResolvedAddress> {
  let url: URL;
  try { url = new URL(raw); } catch {
    throw new HttpError(422, errorCode, `Use a public HTTPS ${errorLabel} URL.`);
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, "");
  if (
    url.protocol !== "https:" || url.username || url.password || url.port ||
    !hostname || hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local")
  ) {
    throw new HttpError(422, errorCode, `Only public HTTPS ${errorLabel} URLs without credentials or custom ports are supported.`);
  }
  const records = isIP(hostname)
    ? [{ address: hostname, family: isIP(hostname) }]
    : await lookup(hostname, { all: true, verbatim: true }).catch(() => []);
  if (records.length === 0 || records.some((r) => !isPublicAddress(r.address))) {
    throw new HttpError(422, errorCode, `That ${errorLabel} address is not publicly reachable.`);
  }
  url.hash = "";
  return { url, address: records[0].address, family: records[0].family };
}

/** Pins DNS resolution to a pre-validated address so the connection goes to the same host. */
export function pinnedLookup(address: string, family: number): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
}

/** Returns a safe public HTTPS link, or empty string if invalid/private. */
export function safePublicLink(raw: string, base: URL): string {
  try {
    const link = new URL(raw, base);
    const host = link.hostname.toLowerCase().replace(/\.$/, "");
    if (
      link.protocol !== "https:" || link.username || link.password || link.port ||
      host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      (isIP(host) > 0 && !isPublicAddress(host))
    ) return "";
    link.hash = "";
    return link.toString();
  } catch {
    return "";
  }
}

/** Decodes common HTML entities and numeric character references. */
export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (_, code: string) => {
    if (code[0] === "#") {
      const n = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " })[code.toLowerCase()] ?? "";
  });
}

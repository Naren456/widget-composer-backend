import { createRemoteJWKSet, jwtVerify } from "jose";

import { randomToken, safeEqual, sign } from "../../lib/crypto.js";

const ISSUER = "https://appleid.apple.com";
const JWKS = createRemoteJWKSet(new URL(`${ISSUER}/auth/keys`));

export type AppleIdentity = {
  sub: string;
  email?: string;
  /** Present when the authorization request included a nonce. */
  nonce?: string;
};

/** Verifies an Apple identity token against Apple's rotating public keys. */
export async function verifyAppleIdToken(idToken: string, audience: string | string[]): Promise<AppleIdentity | null> {
  try {
    const { payload } = await jwtVerify(idToken, JWKS, { issuer: ISSUER, audience });
    if (typeof payload.sub !== "string" || !payload.sub) return null;
    return {
      sub: payload.sub,
      email: typeof payload.email === "string" ? payload.email : undefined,
      nonce: typeof payload.nonce === "string" ? payload.nonce : undefined,
    };
  } catch {
    return null;
  }
}

const STATE_TTL_MS = 10 * 60_000;

type StatePayload = { u?: string; n: string; exp: number };

/**
 * Signed, expiring state for the browser round-trip. It carries the anonymous account
 * being linked (if any) and the nonce Apple puts in the identity token, so the callback
 * cannot be forged or pointed at another account.
 */
export function createAppleState(secret: Buffer, currentUserId?: string): { state: string; nonce: string } {
  const nonce = randomToken(16);
  const payload: StatePayload = {
    ...(currentUserId ? { u: currentUserId } : {}),
    n: nonce,
    exp: Date.now() + STATE_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return { state: `${encoded}.${sign(secret, encoded)}`, nonce };
}

export function readAppleState(secret: Buffer, state: string): { userId?: string; nonce: string } | null {
  const [encoded, signature, extra] = state.split(".");
  if (!encoded || !signature || extra) return null;
  if (!safeEqual(sign(secret, encoded), signature)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString()) as StatePayload;
    if (typeof payload.n !== "string" || typeof payload.exp !== "number" || payload.exp <= Date.now()) return null;
    return { ...(typeof payload.u === "string" ? { userId: payload.u } : {}), nonce: payload.n };
  } catch {
    return null;
  }
}

/** Apple's hosted authorization page, returning an identity token via form_post. */
export function appleAuthorizeUrl(input: { serviceId: string; redirectUri: string; state: string; nonce: string }): string {
  const url = new URL(`${ISSUER}/auth/authorize`);
  url.searchParams.set("client_id", input.serviceId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code id_token");
  url.searchParams.set("response_mode", "form_post");
  url.searchParams.set("scope", "name email");
  url.searchParams.set("state", input.state);
  url.searchParams.set("nonce", input.nonce);
  return url.toString();
}

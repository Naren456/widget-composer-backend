import { Router, type Request } from "express";
import { z } from "zod";

import { type Deps } from "../deps.js";
import { HttpError, parse } from "../lib/errors.js";
import { rateLimit } from "../lib/rate-limit.js";
import { appleAuthorizeUrl, createAppleState, readAppleState } from "../modules/auth/apple.js";
import { createDeviceUser, refreshSession, signInWithApple, signInWithGoogle, verifyAccessToken } from "../modules/auth/auth.js";

/** An optional bearer identifies the anonymous account a provider should attach to. */
function optionalUserId(req: Request, secret: Buffer, provider: string): string | undefined {
  const authorization = req.get("authorization");
  if (!authorization) return undefined;
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const currentUserId = token ? verifyAccessToken(secret, token) ?? undefined : undefined;
  if (!currentUserId) {
    throw new HttpError(401, "UNAUTHENTICATED", `A valid access token is required to link ${provider} to this account.`);
  }
  return currentUserId;
}

function appleAudiences(deps: Deps): string[] {
  return [deps.config.APPLE_CLIENT_ID, deps.config.APPLE_SERVICE_ID].filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
}

/** The app deep link that finishes the Apple web flow; the session rides in the fragment. */
function appleRedirect(deps: Deps, params: Record<string, string>): string {
  const target = new URL(deps.config.APPLE_APP_REDIRECT_URL);
  target.hash = new URLSearchParams(params).toString();
  return target.toString();
}

/** Apple only returns the user's name and email the first time they authorize the app. */
function appleUser(raw?: string): { name?: string; email?: string } {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as { name?: { firstName?: string; lastName?: string }; email?: string };
    const name = [parsed.name?.firstName, parsed.name?.lastName].filter(Boolean).join(" ") || undefined;
    return { ...(name ? { name } : {}), ...(parsed.email ? { email: parsed.email } : {}) };
  } catch {
    return {};
  }
}

export function publicRoutes(deps: Deps): Router {
  const router = Router();
  const secret = deps.config.SESSION_SECRET;

  router.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "widgetcomposer-api" });
  });
  router.post(
    "/v1/auth/device",
    rateLimit({ name: "sign-up", limit: 20, windowMs: 60 * 60_000, key: (req) => `device:${req.ip}` }),
    async (_req, res) => {
      res.status(201).json(await createDeviceUser(deps.db, secret));
    },
  );
  router.post(
    "/v1/auth/google",
    rateLimit({ name: "Google sign-in", limit: 20, windowMs: 60 * 60_000, key: (req) => `google:${req.ip}` }),
    async (req, res) => {
      const clientId = deps.config.GOOGLE_CLIENT_ID;
      if (!clientId) {
        throw new HttpError(503, "GOOGLE_LOGIN_NOT_CONFIGURED", "Google sign-in is not configured.");
      }

      const body = parse(z.object({ idToken: z.string().min(20).max(10_000) }).strict(), req.body);
      let googleSub: string | null;
      try {
        googleSub = await deps.googleTokenVerifier(body.idToken, clientId);
      } catch {
        throw new HttpError(401, "INVALID_GOOGLE_TOKEN", "The Google sign-in token is invalid or expired.");
      }
      if (!googleSub) {
        throw new HttpError(401, "INVALID_GOOGLE_TOKEN", "The Google sign-in token is invalid or expired.");
      }

      const currentUserId = optionalUserId(req, secret, "Google");
      res.json(await signInWithGoogle(deps.db, secret, googleSub, currentUserId));
    },
  );
  router.post(
    "/v1/auth/apple",
    rateLimit({ name: "Apple sign-in", limit: 20, windowMs: 60 * 60_000, key: (req) => `apple:${req.ip}` }),
    async (req, res) => {
      const audiences = appleAudiences(deps);
      if (audiences.length === 0) {
        throw new HttpError(503, "APPLE_LOGIN_NOT_CONFIGURED", "Apple sign-in is not configured.");
      }

      const body = parse(z.object({ idToken: z.string().min(20).max(10_000) }).strict(), req.body);
      let identity;
      try {
        identity = await deps.appleTokenVerifier(body.idToken, audiences);
      } catch {
        throw new HttpError(401, "INVALID_APPLE_TOKEN", "The Apple sign-in token is invalid or expired.");
      }
      if (!identity) {
        throw new HttpError(401, "INVALID_APPLE_TOKEN", "The Apple sign-in token is invalid or expired.");
      }

      const currentUserId = optionalUserId(req, secret, "Apple");
      res.json(await signInWithApple(deps.db, secret, identity.sub, currentUserId));
    },
  );
  router.post(
    "/v1/auth/apple/start",
    rateLimit({ name: "Apple web sign-in", limit: 20, windowMs: 60 * 60_000, key: (req) => `apple-start:${req.ip}` }),
    async (req, res) => {
      const serviceId = deps.config.APPLE_SERVICE_ID;
      if (!serviceId) {
        throw new HttpError(503, "APPLE_WEB_LOGIN_NOT_CONFIGURED", "Apple web sign-in is not configured.");
      }

      const currentUserId = optionalUserId(req, secret, "Apple");
      const { state, nonce } = createAppleState(secret, currentUserId);
      const redirectUri = new URL("/v1/auth/apple/callback", deps.config.PUBLIC_API_URL).toString();
      res.json({ authorizeUrl: appleAuthorizeUrl({ serviceId, redirectUri, state, nonce }) });
    },
  );
  router.post(
    "/v1/auth/apple/callback",
    rateLimit({ name: "Apple web callback", limit: 60, windowMs: 60 * 60_000, key: (req) => `apple-callback:${req.ip}` }),
    async (req, res) => {
      const serviceId = deps.config.APPLE_SERVICE_ID;
      if (!serviceId) {
        return res.redirect(302, appleRedirect(deps, { error: "APPLE_WEB_LOGIN_NOT_CONFIGURED" }));
      }

      const body = z
        .object({ id_token: z.string().min(20), state: z.string().min(10), user: z.string().optional() })
        .safeParse(req.body);
      if (!body.success) {
        return res.redirect(302, appleRedirect(deps, { error: "INVALID_REQUEST" }));
      }

      const state = readAppleState(secret, body.data.state);
      if (!state) {
        return res.redirect(302, appleRedirect(deps, { error: "INVALID_STATE" }));
      }

      let identity;
      try {
        identity = await deps.appleTokenVerifier(body.data.id_token, [serviceId]);
      } catch {
        identity = null;
      }
      if (!identity || identity.nonce !== state.nonce) {
        return res.redirect(302, appleRedirect(deps, { error: "INVALID_APPLE_TOKEN" }));
      }

      const session = await signInWithApple(deps.db, secret, identity.sub, state.userId);
      const user = appleUser(body.data.user);
      const email = user.email ?? identity.email;
      res.redirect(
        302,
        appleRedirect(deps, {
          access_token: session.accessToken,
          refresh_token: session.refreshToken,
          expires_in: String(session.expiresIn),
          user_id: session.userId,
          ...(email ? { email } : {}),
          ...(user.name ? { name: user.name } : {}),
        }),
      );
    },
  );
  router.post(
    "/v1/auth/refresh",
    rateLimit({ name: "refresh", limit: 60, windowMs: 60 * 60_000, key: (req) => `refresh:${req.ip}` }),
    async (req, res) => {
      const body = parse(z.object({ refreshToken: z.string().min(20).max(200) }).strict(), req.body);
      res.json(await refreshSession(deps.db, secret, body.refreshToken));
    },
  );
  router.get("/v1/connectors/github/callback", (req, res) => {
    const url = new URL(deps.config.APP_REDIRECT_URL);
    url.searchParams.set("provider", "github");
    url.searchParams.set("status", req.query.status === "success" ? "connected" : "error");
    res.redirect(302, url.toString());
  });

  return router;
}

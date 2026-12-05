import assert from "node:assert/strict";
import { test } from "node:test";

import { sampleSpec, startServer, testConfig } from "./helpers.js";

test("Apple sign-in reports when it is not configured", async () => {
  const server = await startServer();
  try {
    const response = await server.request("/v1/auth/apple", {
      method: "POST",
      body: { idToken: "valid-apple-id-token-123" },
    });

    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, "APPLE_LOGIN_NOT_CONFIGURED");
  } finally {
    await server.close();
  }
});

test("Apple sign-in rejects an invalid ID token", async () => {
  const server = await startServer({
    config: testConfig({ APPLE_CLIENT_ID: "com.test.app" }),
    appleTokenVerifier: async () => null,
  });
  try {
    const response = await server.request("/v1/auth/apple", {
      method: "POST",
      body: { idToken: "invalid-apple-id-token-123" },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, "INVALID_APPLE_TOKEN");
  } finally {
    await server.close();
  }
});

test("Apple sign-in links an anonymous account and prevents duplicate linking", async () => {
  const server = await startServer({
    config: testConfig({ APPLE_CLIENT_ID: "com.test.app" }),
    appleTokenVerifier: async (idToken, audiences) => {
      assert.deepEqual(audiences, ["com.test.app"]);
      return idToken === "valid-apple-id-token-123" ? { sub: "apple-subject-123" } : null;
    },
  });

  try {
    const anonymous = await server.signUp();
    const widget = await server.request("/v1/widgets", {
      token: anonymous.accessToken,
      body: { spec: sampleSpec("Keep my widget") },
    });

    const linked = await server.request("/v1/auth/apple", {
      token: anonymous.accessToken,
      body: { idToken: "valid-apple-id-token-123" },
    });
    assert.equal(linked.status, 200);
    assert.equal(linked.body.userId, anonymous.userId);

    const widgets = await server.request("/v1/widgets", { token: linked.body.accessToken });
    assert.ok(widgets.body.widgets.some((item: { id: string }) => item.id === widget.body.id));

    const returningUser = await server.request("/v1/auth/apple", {
      body: { idToken: "valid-apple-id-token-123" },
    });
    assert.equal(returningUser.status, 200);
    assert.equal(returningUser.body.userId, anonymous.userId);

    const anotherAnonymous = await server.signUp();
    const duplicateLink = await server.request("/v1/auth/apple", {
      token: anotherAnonymous.accessToken,
      body: { idToken: "valid-apple-id-token-123" },
    });
    assert.equal(duplicateLink.status, 409);
    assert.equal(duplicateLink.body.error.code, "APPLE_ACCOUNT_IN_USE");
  } finally {
    await server.close();
  }
});

test("Apple web sign-in returns a hosted authorization URL with signed state", async () => {
  const server = await startServer({
    config: testConfig({ APPLE_SERVICE_ID: "com.test.app.web" }),
  });
  try {
    const response = await server.request("/v1/auth/apple/start", { method: "POST" });
    assert.equal(response.status, 200);

    const authorize = new URL(response.body.authorizeUrl);
    assert.equal(authorize.origin, "https://appleid.apple.com");
    assert.equal(authorize.pathname, "/auth/authorize");
    assert.equal(authorize.searchParams.get("client_id"), "com.test.app.web");
    assert.equal(authorize.searchParams.get("response_mode"), "form_post");
    assert.equal(authorize.searchParams.get("response_type"), "code id_token");
    assert.equal(authorize.searchParams.get("redirect_uri"), "https://api.test/v1/auth/apple/callback");
    assert.ok(authorize.searchParams.get("state"));
    assert.ok(authorize.searchParams.get("nonce"));
  } finally {
    await server.close();
  }
});

test("Apple web callback returns the session in the app fragment", async () => {
  const server = await startServer({
    config: testConfig({
      APPLE_SERVICE_ID: "com.test.app.web",
      APPLE_APP_REDIRECT_URL: "web2widgets://auth/apple",
    }),
    // The test uses the nonce itself as the identity token so it can echo it back.
    appleTokenVerifier: async (idToken, audiences) => {
      assert.deepEqual(audiences, ["com.test.app.web"]);
      return { sub: "apple-subject-456", email: "apple@example.com", nonce: idToken };
    },
  });

  try {
    const start = await server.request("/v1/auth/apple/start", { method: "POST" });
    const authorize = new URL(start.body.authorizeUrl);
    const state = authorize.searchParams.get("state")!;
    const nonce = authorize.searchParams.get("nonce")!;

    const callback = await server.request("/v1/auth/apple/callback", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        id_token: nonce,
        state,
        user: JSON.stringify({ name: { firstName: "Ada", lastName: "Lovelace" }, email: "ada@example.com" }),
      }).toString(),
    });

    assert.equal(callback.status, 302);
    const location = callback.headers.get("location")!;
    assert.ok(location.startsWith("web2widgets://auth/apple#"));
    const params = new URLSearchParams(new URL(location).hash.slice(1));
    assert.ok(params.get("access_token"));
    assert.ok(params.get("refresh_token"));
    assert.ok(params.get("user_id"));
    assert.equal(params.get("email"), "ada@example.com");
    assert.equal(params.get("name"), "Ada Lovelace");

    const widgets = await server.request("/v1/widgets", { token: params.get("access_token")! });
    assert.equal(widgets.status, 200);
  } finally {
    await server.close();
  }
});

test("Apple web callback rejects a token whose nonce does not match the state", async () => {
  const server = await startServer({
    config: testConfig({ APPLE_SERVICE_ID: "com.test.app.web", APPLE_APP_REDIRECT_URL: "web2widgets://auth/apple" }),
    appleTokenVerifier: async () => ({ sub: "apple-subject-789", nonce: "some-other-nonce" }),
  });
  try {
    const start = await server.request("/v1/auth/apple/start", { method: "POST" });
    const authorize = new URL(start.body.authorizeUrl);
    const state = authorize.searchParams.get("state")!;

    const callback = await server.request("/v1/auth/apple/callback", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ id_token: "x".repeat(30), state }).toString(),
    });

    assert.equal(callback.status, 302);
    const params = new URLSearchParams(new URL(callback.headers.get("location")!).hash.slice(1));
    assert.equal(params.get("error"), "INVALID_APPLE_TOKEN");
  } finally {
    await server.close();
  }
});


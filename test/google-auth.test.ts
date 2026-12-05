import assert from "node:assert/strict";
import { test } from "node:test";

import { testConfig, startServer, sampleSpec } from "./helpers.js";

test("Google sign-in reports when the client ID is not configured", async () => {
  const server = await startServer();
  try {
    const response = await server.request("/v1/auth/google", {
      method: "POST",
      body: { idToken: "valid-google-id-token-123" },
    });

    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, "GOOGLE_LOGIN_NOT_CONFIGURED");
  } finally {
    await server.close();
  }
});

test("Google sign-in rejects an invalid ID token", async () => {
  const server = await startServer({
    config: testConfig({ GOOGLE_CLIENT_ID: "test-client-id" }),
    googleTokenVerifier: async () => null,
  });
  try {
    const response = await server.request("/v1/auth/google", {
      method: "POST",
      body: { idToken: "invalid-google-id-token-123" },
    });

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, "INVALID_GOOGLE_TOKEN");
  } finally {
    await server.close();
  }
});

test("Google sign-in links an anonymous account and prevents duplicate linking", async () => {
  const server = await startServer({
    config: testConfig({ GOOGLE_CLIENT_ID: "test-client-id" }),
    googleTokenVerifier: async (idToken, audience) => {
      assert.equal(audience, "test-client-id");
      return idToken === "valid-google-id-token-123" ? "google-subject-123" : null;
    },
  });

  try {
    const anonymous = await server.signUp();
    const widget = await server.request("/v1/widgets", {
      token: anonymous.accessToken,
      body: { spec: sampleSpec("Keep my widget") },
    });

    const invalidLink = await server.request("/v1/auth/google", {
      token: "invalid-app-token",
      body: { idToken: "valid-google-id-token-123" },
    });
    assert.equal(invalidLink.status, 401);

    const linked = await server.request("/v1/auth/google", {
      token: anonymous.accessToken,
      body: { idToken: "valid-google-id-token-123" },
    });
    assert.equal(linked.status, 200);
    assert.equal(linked.body.userId, anonymous.userId);

    const widgets = await server.request("/v1/widgets", { token: linked.body.accessToken });
    assert.ok(widgets.body.widgets.some((item: { id: string }) => item.id === widget.body.id));

    const returningUser = await server.request("/v1/auth/google", {
      body: { idToken: "valid-google-id-token-123" },
    });
    assert.equal(returningUser.status, 200);
    assert.equal(returningUser.body.userId, anonymous.userId);

    const anotherAnonymous = await server.signUp();
    const duplicateLink = await server.request("/v1/auth/google", {
      token: anotherAnonymous.accessToken,
      body: { idToken: "valid-google-id-token-123" },
    });
    assert.equal(duplicateLink.status, 409);
    assert.equal(duplicateLink.body.error.code, "GOOGLE_ACCOUNT_IN_USE");
  } finally {
    await server.close();
  }
});

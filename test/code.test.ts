import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { startServer, type TestServer } from "./helpers.js";

describe("code snippets", () => {
  let s: TestServer;
  let token: string;
  let otherToken: string;

  before(async () => {
    s = await startServer();
    token = (await s.signUp()).accessToken;
    otherToken = (await s.signUp()).accessToken;
  });
  after(() => s.close());

  test("requires authentication", async () => {
    assert.equal((await s.request("/v1/code-snippets")).status, 401);
  });

  test("create, list, read, update and delete", async () => {
    const created = await s.request("/v1/code-snippets", {
      token,
      body: { title: "Hello", language: "ts", code: "console.log('hi');" },
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.title, "Hello");
    assert.equal(created.body.userId, undefined);
    const snippetId = created.body.id;

    const listed = await s.request("/v1/code-snippets", { token });
    assert.equal(listed.status, 200);
    assert.deepEqual(listed.body.snippets.map((snip: { id: string }) => snip.id), [snippetId]);

    const read = await s.request(`/v1/code-snippets/${snippetId}`, { token });
    assert.equal(read.status, 200);
    assert.equal(read.body.code, "console.log('hi');");

    const patched = await s.request(`/v1/code-snippets/${snippetId}`, {
      method: "PATCH",
      token,
      body: { title: "Renamed", code: "console.log('bye');" },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.title, "Renamed");
    assert.equal(patched.body.language, "ts");
    assert.equal(patched.body.code, "console.log('bye');");

    assert.equal((await s.request(`/v1/code-snippets/${snippetId}`, { method: "DELETE", token })).status, 204);
    assert.equal((await s.request(`/v1/code-snippets/${snippetId}`, { token })).status, 404);
  });

  test("rejects invalid input", async () => {
    const empty = await s.request("/v1/code-snippets", { token, body: { title: "", language: "ts", code: "x" } });
    assert.equal(empty.status, 400);
    assert.equal(empty.body.error.code, "INVALID_REQUEST");

    const unknown = await s.request("/v1/code-snippets", {
      token,
      body: { title: "T", language: "ts", code: "x", extra: true },
    });
    assert.equal(unknown.status, 400);

    const emptyPatch = await s.request(`/v1/code-snippets/${"00000000-0000-4000-8000-000000000000"}`, {
      method: "PATCH",
      token,
      body: {},
    });
    assert.equal(emptyPatch.status, 400);
  });

  test("scopes reads and writes to the owner", async () => {
    const created = await s.request("/v1/code-snippets", {
      token,
      body: { title: "Secret", language: "ts", code: "hidden" },
    });
    const snippetId = created.body.id;

    assert.equal((await s.request(`/v1/code-snippets/${snippetId}`, { token: otherToken })).status, 404);
    assert.equal(
      (await s.request(`/v1/code-snippets/${snippetId}`, { method: "PATCH", token: otherToken, body: { title: "x" } }))
        .status,
      404,
    );
    assert.equal(
      (await s.request(`/v1/code-snippets/${snippetId}`, { method: "DELETE", token: otherToken })).status,
      404,
    );
    assert.deepEqual((await s.request("/v1/code-snippets", { token: otherToken })).body.snippets, []);
  });
});

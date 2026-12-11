import * as http from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildCurlCommand,
  executeRequest,
  parseCurlCommand,
  redactRequestForHistory,
} from "../../src/services/HttpRunner.js";
import { ApiRequestItem } from "../../src/types/models.js";

let server: http.Server;
let baseUrl: string;
const items = new Map<string, { id: string; name: string }>();

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const rawBody = Buffer.concat(chunks).toString("utf-8");

      if (url.pathname === "/users" && req.method === "POST") {
        const parsed = JSON.parse(rawBody) as { name: string };
        const created = { id: "u1", name: parsed.name };
        items.set(created.id, created);
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(JSON.stringify(created));
        return;
      }

      if (url.pathname === "/users/u1" && req.method === "GET") {
        const found = items.get("u1");
        if (!found) {
          res.writeHead(404);
          res.end();
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ...found, auth: req.headers.authorization ?? null }));
        return;
      }

      if (url.pathname === "/users/u1" && req.method === "PUT") {
        const parsed = JSON.parse(rawBody) as { name: string };
        const updated = { id: "u1", name: parsed.name };
        items.set("u1", updated);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(updated));
        return;
      }

      if (url.pathname === "/users/u1" && req.method === "DELETE") {
        items.delete("u1");
        res.writeHead(204);
        res.end();
        return;
      }

      res.writeHead(404);
      res.end("Not Found");
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function baseReq(overrides: Partial<ApiRequestItem>): ApiRequestItem {
  return {
    id: "req_1",
    collectionId: "col_1",
    name: "Test",
    method: "GET",
    url: `${baseUrl}/users`,
    params: [],
    headers: [],
    auth: { type: "none" },
    body: { mode: "none" },
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe("HttpRunner CRUD & Utilities", () => {
  it("executes Create (POST), Read (GET), Update (PUT), and Delete (DELETE)", async () => {
    const vars = { baseUrl, token: "my-secret" };

    // CREATE
    const createRes = await executeRequest(
      baseReq({
        method: "POST",
        url: "{{baseUrl}}/users",
        body: { mode: "json", raw: JSON.stringify({ name: "Ada" }) },
      }),
      vars
    );
    expect(createRes.status).toBe(201);
    expect(createRes.isJson).toBe(true);
    expect(JSON.parse(createRes.bodyText)).toEqual({ id: "u1", name: "Ada" });

    // READ with Bearer auth
    const getRes = await executeRequest(
      baseReq({
        method: "GET",
        url: "{{baseUrl}}/users/u1",
        auth: { type: "bearer", token: "{{token}}" },
      }),
      vars
    );
    expect(getRes.status).toBe(200);
    expect(JSON.parse(getRes.bodyText)).toEqual({
      id: "u1",
      name: "Ada",
      auth: "Bearer my-secret",
    });

    // UPDATE
    const putRes = await executeRequest(
      baseReq({
        method: "PUT",
        url: "{{baseUrl}}/users/u1",
        body: { mode: "json", raw: JSON.stringify({ name: "Grace" }) },
      }),
      vars
    );
    expect(putRes.status).toBe(200);
    expect(JSON.parse(putRes.bodyText)).toEqual({ id: "u1", name: "Grace" });

    // DELETE
    const delRes = await executeRequest(
      baseReq({
        method: "DELETE",
        url: "{{baseUrl}}/users/u1",
      }),
      vars
    );
    expect(delRes.status).toBe(204);
  });

  it("exports and imports cURL commands cleanly", () => {
    const req = baseReq({
      method: "POST",
      url: "https://api.example.com/items",
      headers: [{ id: "h1", key: "X-Custom", value: "abc", enabled: true }],
      body: { mode: "json", raw: '{"title":"Widget"}' },
    });

    const curl = buildCurlCommand(req, {});
    expect(curl).toContain("curl -X POST");
    expect(curl.toLowerCase()).toContain("x-custom: abc");

    let seq = 0;
    const imported = parseCurlCommand(curl, "col_1", () => `id_${++seq}`);
    expect(imported.method).toBe("POST");
    expect(imported.url).toBe("https://api.example.com/items");
    expect(imported.headers.some((h) => h.key.toLowerCase() === "x-custom" && h.value === "abc")).toBe(true);
    expect(imported.body).toEqual({ mode: "json", raw: '{"title":"Widget"}' });
  });

  it("redacts auth tokens and authorization headers for history", () => {
    const req = baseReq({
      headers: [{ id: "h1", key: "Authorization", value: "Bearer topsecret", enabled: true }],
      auth: { type: "bearer", token: "topsecret" },
    });
    const redacted = redactRequestForHistory(req);
    expect(redacted.headers[0].value).toBe("••••••••");
    expect(redacted.auth).toEqual({ type: "bearer", token: "••••••••" });
  });
});

import * as fs from "node:fs/promises";
import * as http from "node:http";
import * as os from "node:os";
import * as path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildCurlCommand,
  executeRequest,
  parseCurlCommand,
  prepareHttpRequest,
  redactRequestForHistory,
  redactSecretsFromText,
} from "../../src/services/HttpRunner.js";
import { StateStore, StorageService } from "../../src/services/StorageService.js";
import { isSafeVariableName, mergeVariableScopes } from "../../src/services/VariableResolver.js";
import { ApiRequestItem } from "../../src/types/models.js";

class MemoryStateStore implements StateStore {
  private readonly map = new Map<string, unknown>();
  get<T>(key: string, defaultValue: T): T {
    return this.map.has(key) ? (this.map.get(key) as T) : defaultValue;
  }
  async update(key: string, value: unknown): Promise<void> {
    this.map.set(key, value);
  }
}

function makeReq(overrides: Partial<ApiRequestItem>): ApiRequestItem {
  return {
    id: "req_sec",
    collectionId: "col_sec",
    name: "Security Test",
    method: "GET",
    url: "http://127.0.0.1",
    params: [],
    headers: [],
    auth: { type: "none" },
    body: { mode: "none" },
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

let serverA: http.Server;
let serverB: http.Server;
let originA: string;
let originB: string;

beforeAll(async () => {
  serverB = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        receivedAuth: req.headers.authorization ?? null,
        receivedApiKey: req.headers["x-api-key"] ?? null,
      })
    );
  });

  await new Promise<void>((resolve) => {
    serverB.listen(0, "127.0.0.1", () => {
      const addr = serverB.address();
      if (addr && typeof addr === "object") {
        originB = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });

  serverA = http.createServer((_req, res) => {
    res.writeHead(302, { Location: `${originB}/target` });
    res.end();
  });

  await new Promise<void>((resolve) => {
    serverA.listen(0, "127.0.0.1", () => {
      const addr = serverA.address();
      if (addr && typeof addr === "object") {
        originA = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

afterAll(async () => {
  await Promise.all([
    new Promise<void>((resolve) => serverA.close(() => resolve())),
    new Promise<void>((resolve) => serverB.close(() => resolve())),
  ]);
});

describe("Security Controls", () => {
  it("blocks non-HTTP(S) URL schemes across request preparation and cURL import", () => {
    expect(() =>
      prepareHttpRequest(makeReq({ url: "file:///etc/passwd" }), {})
    ).toThrow(/Only http: and https: are allowed/);

    expect(() =>
      prepareHttpRequest(makeReq({ url: "javascript:alert(1)" }), {})
    ).toThrow(/Only http: and https: are allowed/);

    expect(() =>
      parseCurlCommand("curl ftp://example.com/file", "col_1", () => "id_1")
    ).toThrow(/Only http: and https: are allowed/);
  });

  it("blocks CRLF header injection", () => {
    expect(() =>
      prepareHttpRequest(
        makeReq({
          url: "https://example.com",
          headers: [{ id: "h1", key: "X-Test", value: "ok\r\nEvil: injected", enabled: true }],
        }),
        {}
      )
    ).toThrow(/newline characters are not permitted/);
  });

  it("strips sensitive headers on cross-origin redirects", async () => {
    const res = await executeRequest(
      makeReq({
        url: `${originA}/redirect`,
        headers: [{ id: "h1", key: "X-API-Key", value: "secret-key", enabled: true }],
        auth: { type: "bearer", token: "top-secret-token" },
      }),
      {}
    );

    expect(res.status).toBe(200);
    const body = JSON.parse(res.bodyText) as {
      receivedAuth: string | null;
      receivedApiKey: string | null;
    };
    expect(body.receivedAuth).toBeNull();
    expect(body.receivedApiKey).toBeNull();
  });

  it("masks secrets in cURL export, history redaction, and error scrubbing", () => {
    const req = makeReq({
      url: "https://api.example.com/data",
      params: [{ id: "p1", key: "api_key", value: "live_1234", enabled: true }],
      auth: { type: "bearer", token: "{{apiToken}}" },
    });

    const curl = buildCurlCommand(req, {}, ["apiToken"]);
    expect(curl).toContain("<REDACTED:apiToken>");
    expect(curl).not.toContain("super_secret_value");

    const redacted = redactRequestForHistory(req);
    expect(redacted.params[0].value).toBe("••••••••");
    expect(redacted.auth).toEqual({ type: "bearer", token: "••••••••" });

    const scrubbed = redactSecretsFromText("Failed calling https://x?t=mySecret999", [
      "mySecret999",
    ]);
    expect(scrubbed).toBe("Failed calling https://x?t=••••••••");
  });

  it("prevents prototype pollution and oversized JSON files in StorageService", async () => {
    expect(isSafeVariableName("__proto__")).toBe(false);
    expect(isSafeVariableName("constructor")).toBe(false);
    expect(isSafeVariableName("prototype")).toBe(false);
    expect(isSafeVariableName("baseUrl")).toBe(true);

    const merged = mergeVariableScopes(
      {},
      JSON.parse('{"__proto__": "evil", "baseUrl": "http://localhost"}') as Record<string, string>,
      {}
    );
    expect(Object.getPrototypeOf(merged)).toBeNull();
    expect(merged.baseUrl).toBe("http://localhost");

    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "devxbox-sec-"));
    try {
      const storage = new StorageService(tempDir, new MemoryStateStore());
      await storage.ensureInitialized();

      await expect(storage.setEnvironmentVariable("__proto__", "bad")).rejects.toThrow(
        /Invalid environment variable name/
      );

      // Write an oversized (>2MB) collection file and confirm it is safely ignored
      const hugeFile = path.join(tempDir, "collections", "huge.json");
      await fs.writeFile(hugeFile, " ".repeat(2 * 1024 * 1024 + 64), "utf-8");
      const cols = await storage.listCollections();
      expect(cols.length).toBe(1);
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});

import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StateStore, StorageService } from "../../src/services/StorageService.js";

class MemoryStateStore implements StateStore {
  private readonly map = new Map<string, unknown>();

  get<T>(key: string, defaultValue: T): T {
    return this.map.has(key) ? (this.map.get(key) as T) : defaultValue;
  }

  async update(key: string, value: unknown): Promise<void> {
    this.map.set(key, value);
  }
}

let tempDir: string;
let storage: StorageService;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "api-client-test-"));
  storage = new StorageService(tempDir, new MemoryStateStore());
  await storage.ensureInitialized();
});

afterEach(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

describe("StorageService", () => {
  it("initializes default Local environment and Getting Started collection", async () => {
    const envs = await storage.listEnvironments();
    const cols = await storage.listCollections();
    expect(envs.length).toBe(1);
    expect(envs[0].name).toBe("Local");
    expect(cols.length).toBe(1);
    expect(cols[0].requests.length).toBe(2);
  });

  it("generates a 5-request CRUD collection and persists it to JSON", async () => {
    const crud = await storage.generateCrudCollection("users", "{{baseUrl}}");
    expect(crud.name).toBe("users CRUD");
    expect(crud.requests.map((r) => r.method)).toEqual([
      "GET",
      "GET",
      "POST",
      "PUT",
      "DELETE",
    ]);

    const reloaded = await storage.listCollections();
    const found = reloaded.find((c) => c.id === crud.id);
    expect(found?.requests.length).toBe(5);
  });

  it("saves and deletes environment variables and tracks history", async () => {
    await storage.setEnvironmentVariable("userId", "u_99");
    let active = await storage.getActiveEnvironment();
    expect(active?.variables.userId).toBe("u_99");

    await storage.deleteEnvironmentVariable("userId");
    active = await storage.getActiveEnvironment();
    expect(active?.variables.userId).toBeUndefined();

    const cols = await storage.listCollections();
    await storage.addHistoryEntry({
      id: "hist_1",
      request: cols[0].requests[0],
      status: 200,
      durationMs: 25,
      executedAt: new Date().toISOString(),
    });
    expect(storage.getHistory().length).toBe(1);

    await storage.clearHistory();
    expect(storage.getHistory().length).toBe(0);
  });
});

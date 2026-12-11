import * as crypto from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import {
  ApiCollection,
  ApiCollectionSchema,
  ApiEnvironment,
  ApiEnvironmentSchema,
  ApiRequestItem,
  EnvironmentSummary,
  HistoryEntry,
} from "../types/models.js";
import { isSafeVariableName } from "./VariableResolver.js";

export interface StateStore {
  get<T>(key: string, defaultValue: T): T;
  update(key: string, value: unknown): Promise<void> | Thenable<void>;
}

const COLLECTIONS_DIR = "collections";
const ENVIRONMENTS_DIR = "environments";
const ACTIVE_ENV_KEY = "apiClient.activeEnvironmentId";
const HISTORY_KEY = "apiClient.history";
const MAX_HISTORY = 30;
const MAX_JSON_FILE_BYTES = 2 * 1024 * 1024; // 2 MB file size guard

function resolveSafeChild(parentDir: string, fileName: string): string {
  const resolvedParent = path.resolve(parentDir);
  const candidate = path.resolve(resolvedParent, fileName);
  if (!candidate.startsWith(resolvedParent + path.sep)) {
    throw new Error("Path traversal blocked.");
  }
  return candidate;
}

async function readSafeJsonFile(filePath: string): Promise<unknown> {
  const stat = await fs.stat(filePath);
  if (stat.size > MAX_JSON_FILE_BYTES) {
    throw new Error("JSON file exceeds maximum allowed size.");
  }
  const raw = await fs.readFile(filePath, "utf-8");
  return JSON.parse(raw) as unknown;
}

export function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "item";
}

export class StorageService {
  private readonly baseDir: string;
  private readonly stateStore: StateStore;

  constructor(baseDir: string, stateStore: StateStore) {
    this.baseDir = baseDir;
    this.stateStore = stateStore;
  }

  private get collectionsDir(): string {
    return path.join(this.baseDir, COLLECTIONS_DIR);
  }

  private get environmentsDir(): string {
    return path.join(this.baseDir, ENVIRONMENTS_DIR);
  }

  async ensureInitialized(): Promise<void> {
    await fs.mkdir(this.collectionsDir, { recursive: true });
    await fs.mkdir(this.environmentsDir, { recursive: true });

    const envs = await this.listEnvironments();
    if (envs.length === 0) {
      const defaultEnv: ApiEnvironment = {
        id: "env_local",
        name: "Local",
        variables: {
          baseUrl: "http://localhost:3000/api",
        },
      };
      await this.saveEnvironment(defaultEnv);
      await this.setActiveEnvironmentId(defaultEnv.id);
    }

    const collections = await this.listCollections();
    if (collections.length === 0) {
      await this.createDefaultCollection();
    }
  }

  private async createDefaultCollection(): Promise<ApiCollection> {
    const colId = "col_getting_started";
    const col: ApiCollection = {
      id: colId,
      name: "Getting Started",
      requests: [
        {
          id: createId("req"),
          collectionId: colId,
          name: "Sample GET Request",
          method: "GET",
          url: "https://jsonplaceholder.typicode.com/posts/1",
          params: [],
          headers: [],
          auth: { type: "none" },
          body: { mode: "none" },
          updatedAt: new Date().toISOString(),
        },
        {
          id: createId("req"),
          collectionId: colId,
          name: "Sample POST Request",
          method: "POST",
          url: "https://jsonplaceholder.typicode.com/posts",
          params: [],
          headers: [
            {
              id: createId("h"),
              key: "Content-Type",
              value: "application/json",
              enabled: true,
            },
          ],
          auth: { type: "none" },
          body: {
            mode: "json",
            raw: JSON.stringify(
              {
                title: "Hello from VS Code",
                body: "Testing simple CRUD",
                userId: 1,
              },
              null,
              2
            ),
          },
          updatedAt: new Date().toISOString(),
        },
      ],
    };
    await this.saveCollection(col);
    return col;
  }

  async listCollections(): Promise<ApiCollection[]> {
    await fs.mkdir(this.collectionsDir, { recursive: true });
    const entries = await fs.readdir(this.collectionsDir, { withFileTypes: true });
    const collections: ApiCollection[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) {
        continue;
      }
      const fullPath = resolveSafeChild(this.collectionsDir, entry.name);
      try {
        const json = await readSafeJsonFile(fullPath);
        const parsed = ApiCollectionSchema.safeParse(json);
        if (parsed.success) {
          collections.push(parsed.data);
        }
      } catch {
        // Skip malformed or oversized user files rather than crashing the tree
      }
    }

    return collections.sort((a, b) => a.name.localeCompare(b.name));
  }

  private async findCollectionFile(collectionId: string): Promise<string | undefined> {
    const entries = await fs.readdir(this.collectionsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) {
        continue;
      }
      const fullPath = resolveSafeChild(this.collectionsDir, entry.name);
      try {
        const parsed = (await readSafeJsonFile(fullPath)) as { id?: string };
        if (parsed.id === collectionId) {
          return fullPath;
        }
      } catch {
        // Ignore invalid or oversized file
      }
    }
    return undefined;
  }

  async saveCollection(collection: ApiCollection): Promise<void> {
    await fs.mkdir(this.collectionsDir, { recursive: true });
    const existingPath = await this.findCollectionFile(collection.id);
    const targetPath =
      existingPath ??
      resolveSafeChild(
        this.collectionsDir,
        `${sanitizeFileName(collection.name)}-${sanitizeFileName(collection.id)}.json`
      );
    await fs.writeFile(targetPath, JSON.stringify(collection, null, 2), "utf-8");
  }

  async createCollection(name: string): Promise<ApiCollection> {
    const collection: ApiCollection = {
      id: createId("col"),
      name: name.trim() || "New Collection",
      requests: [],
    };
    await this.saveCollection(collection);
    return collection;
  }

  async deleteCollection(collectionId: string): Promise<void> {
    const filePath = await this.findCollectionFile(collectionId);
    if (filePath) {
      await fs.unlink(filePath);
    }
  }

  async getRequest(collectionId: string, requestId: string): Promise<ApiRequestItem | undefined> {
    const collections = await this.listCollections();
    const col = collections.find((c) => c.id === collectionId);
    return col?.requests.find((r) => r.id === requestId);
  }

  async saveRequest(request: ApiRequestItem): Promise<ApiRequestItem> {
    const collections = await this.listCollections();
    let targetCol = collections.find((c) => c.id === request.collectionId);
    if (!targetCol) {
      targetCol = collections[0] ?? (await this.createCollection("Default"));
    }

    const updated: ApiRequestItem = {
      ...request,
      collectionId: targetCol.id,
      updatedAt: new Date().toISOString(),
    };

    const idx = targetCol.requests.findIndex((r) => r.id === updated.id);
    if (idx >= 0) {
      targetCol.requests[idx] = updated;
    } else {
      targetCol.requests.push(updated);
    }

    await this.saveCollection(targetCol);
    return updated;
  }

  async deleteRequest(collectionId: string, requestId: string): Promise<void> {
    const collections = await this.listCollections();
    const col = collections.find((c) => c.id === collectionId);
    if (!col) {
      return;
    }
    col.requests = col.requests.filter((r) => r.id !== requestId);
    await this.saveCollection(col);
  }

  /**
   * Scaffolds a 5-endpoint REST CRUD collection (List, Get, Create, Update, Delete).
   */
  async generateCrudCollection(resourceName: string, baseUrl: string): Promise<ApiCollection> {
    const cleanResource = resourceName.trim().replace(/^\/+|\/+$/g, "") || "items";
    const cleanBase = baseUrl.trim().replace(/\/+$/, "") || "{{baseUrl}}";
    const colId = createId("col");
    const now = new Date().toISOString();
    const singular = cleanResource.endsWith("s") ? cleanResource.slice(0, -1) : cleanResource;
    const idVar = `{{${singular}Id}}`;

    const jsonHeader = () => [
      { id: createId("h"), key: "Content-Type", value: "application/json", enabled: true },
    ];

    const collection: ApiCollection = {
      id: colId,
      name: `${cleanResource} CRUD`,
      requests: [
        {
          id: createId("req"),
          collectionId: colId,
          name: `List ${cleanResource}`,
          method: "GET",
          url: `${cleanBase}/${cleanResource}`,
          params: [
            { id: createId("p"), key: "page", value: "1", enabled: false },
            { id: createId("p"), key: "limit", value: "20", enabled: false },
          ],
          headers: [],
          auth: { type: "none" },
          body: { mode: "none" },
          updatedAt: now,
        },
        {
          id: createId("req"),
          collectionId: colId,
          name: `Get ${singular} by ID`,
          method: "GET",
          url: `${cleanBase}/${cleanResource}/${idVar}`,
          params: [],
          headers: [],
          auth: { type: "none" },
          body: { mode: "none" },
          updatedAt: now,
        },
        {
          id: createId("req"),
          collectionId: colId,
          name: `Create ${singular}`,
          method: "POST",
          url: `${cleanBase}/${cleanResource}`,
          params: [],
          headers: jsonHeader(),
          auth: { type: "none" },
          body: {
            mode: "json",
            raw: JSON.stringify({ name: `Sample ${singular}`, status: "active" }, null, 2),
          },
          updatedAt: now,
        },
        {
          id: createId("req"),
          collectionId: colId,
          name: `Update ${singular}`,
          method: "PUT",
          url: `${cleanBase}/${cleanResource}/${idVar}`,
          params: [],
          headers: jsonHeader(),
          auth: { type: "none" },
          body: {
            mode: "json",
            raw: JSON.stringify({ name: `Updated ${singular}`, status: "active" }, null, 2),
          },
          updatedAt: now,
        },
        {
          id: createId("req"),
          collectionId: colId,
          name: `Delete ${singular}`,
          method: "DELETE",
          url: `${cleanBase}/${cleanResource}/${idVar}`,
          params: [],
          headers: [],
          auth: { type: "none" },
          body: { mode: "none" },
          updatedAt: now,
        },
      ],
    };

    await this.saveCollection(collection);
    return collection;
  }

  async listEnvironments(): Promise<ApiEnvironment[]> {
    await fs.mkdir(this.environmentsDir, { recursive: true });
    const entries = await fs.readdir(this.environmentsDir, { withFileTypes: true });
    const envs: ApiEnvironment[] = [];

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) {
        continue;
      }
      const fullPath = resolveSafeChild(this.environmentsDir, entry.name);
      try {
        const json = await readSafeJsonFile(fullPath);
        const parsed = ApiEnvironmentSchema.safeParse(json);
        if (parsed.success) {
          envs.push(parsed.data);
        }
      } catch {
        // Skip invalid or oversized files
      }
    }

    return envs.sort((a, b) => a.name.localeCompare(b.name));
  }

  async saveEnvironment(env: ApiEnvironment): Promise<void> {
    await fs.mkdir(this.environmentsDir, { recursive: true });
    const entries = await fs.readdir(this.environmentsDir, { withFileTypes: true });
    let existingPath: string | undefined;

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith(".json")) {
        continue;
      }
      const fullPath = resolveSafeChild(this.environmentsDir, entry.name);
      try {
        const parsed = (await readSafeJsonFile(fullPath)) as { id?: string };
        if (parsed.id === env.id) {
          existingPath = fullPath;
          break;
        }
      } catch {
        // Ignore
      }
    }

    const targetPath =
      existingPath ??
      resolveSafeChild(
        this.environmentsDir,
        `${sanitizeFileName(env.name)}-${sanitizeFileName(env.id)}.json`
      );
    await fs.writeFile(targetPath, JSON.stringify(env, null, 2), "utf-8");
  }

  getActiveEnvironmentId(): string | undefined {
    return this.stateStore.get<string | undefined>(ACTIVE_ENV_KEY, undefined);
  }

  async setActiveEnvironmentId(envId: string): Promise<void> {
    await this.stateStore.update(ACTIVE_ENV_KEY, envId);
  }

  async getActiveEnvironment(): Promise<ApiEnvironment | undefined> {
    const envs = await this.listEnvironments();
    const activeId = this.getActiveEnvironmentId();
    return envs.find((e) => e.id === activeId) ?? envs[0];
  }

  async getEnvironmentSummaries(): Promise<EnvironmentSummary[]> {
    const envs = await this.listEnvironments();
    const activeId = this.getActiveEnvironmentId() ?? envs[0]?.id;
    return envs.map((e) => ({
      id: e.id,
      name: e.name,
      isActive: e.id === activeId,
      variableCount: Object.keys(e.variables).length,
    }));
  }

  async setEnvironmentVariable(key: string, value: string): Promise<ApiEnvironment> {
    const cleanKey = key.trim();
    if (!isSafeVariableName(cleanKey)) {
      throw new Error("Invalid environment variable name.");
    }
    let env = await this.getActiveEnvironment();
    if (!env) {
      env = { id: "env_local", name: "Local", variables: {} };
    }
    env.variables[cleanKey] = value;
    await this.saveEnvironment(env);
    return env;
  }

  async deleteEnvironmentVariable(key: string): Promise<ApiEnvironment | undefined> {
    const cleanKey = key.trim();
    if (!isSafeVariableName(cleanKey)) {
      return undefined;
    }
    const env = await this.getActiveEnvironment();
    if (!env) {
      return undefined;
    }
    delete env.variables[cleanKey];
    await this.saveEnvironment(env);
    return env;
  }

  getHistory(): HistoryEntry[] {
    return this.stateStore.get<HistoryEntry[]>(HISTORY_KEY, []);
  }

  async addHistoryEntry(entry: HistoryEntry): Promise<void> {
    const current = this.getHistory();
    const next = [entry, ...current].slice(0, MAX_HISTORY);
    await this.stateStore.update(HISTORY_KEY, next);
  }

  async clearHistory(): Promise<void> {
    await this.stateStore.update(HISTORY_KEY, []);
  }
}

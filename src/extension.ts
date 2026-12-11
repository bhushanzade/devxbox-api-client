import * as path from "node:path";
import * as vscode from "vscode";
import {
  CollectionNode,
  CollectionsTreeProvider,
  RequestNode,
} from "./providers/CollectionsTreeProvider.js";
import { HistoryTreeProvider } from "./providers/HistoryTreeProvider.js";
import { RequestPanelManager } from "./providers/RequestPanelManager.js";
import { parseCurlCommand } from "./services/HttpRunner.js";
import { SecretService } from "./services/SecretService.js";
import { createId, StorageService } from "./services/StorageService.js";
import { ApiRequestItem } from "./types/models.js";

function resolveStorageRoot(context: vscode.ExtensionContext): string {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (folder && vscode.workspace.isTrusted) {
    return path.join(folder.uri.fsPath, ".api-client");
  }
  return path.join(context.globalStorageUri.fsPath, "api-client");
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const storageRoot = resolveStorageRoot(context);
  const storage = new StorageService(storageRoot, context.workspaceState);
  await storage.ensureInitialized();

  const secrets = new SecretService(context.secrets, context.globalState);
  const collectionsProvider = new CollectionsTreeProvider(storage);
  const historyProvider = new HistoryTreeProvider(storage);

  const envStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  envStatusBar.command = "apiClient.selectEnvironment";
  const updateEnvStatusBar = async (): Promise<void> => {
    const active = await storage.getActiveEnvironment();
    envStatusBar.text = `$(globe) DevXbox Env: ${active?.name ?? "None"}`;
    envStatusBar.tooltip = "Click to switch active DevXbox API Client environment";
    envStatusBar.show();
  };
  await updateEnvStatusBar();

  const panelManager = new RequestPanelManager(
    context.extensionUri,
    storage,
    secrets,
    () => collectionsProvider.refresh(),
    () => historyProvider.refresh(),
    () => {
      void updateEnvStatusBar();
    }
  );

  context.subscriptions.push(
    envStatusBar,
    vscode.window.registerTreeDataProvider("apiClient.collections", collectionsProvider),
    vscode.window.registerTreeDataProvider("apiClient.history", historyProvider),

    vscode.commands.registerCommand("apiClient.refreshCollections", () => {
      collectionsProvider.refresh();
      historyProvider.refresh();
    }),

    vscode.commands.registerCommand(
      "apiClient.openRequest",
      async (arg?: ApiRequestItem | RequestNode) => {
        const req = arg instanceof RequestNode ? arg.request : arg;
        if (req) {
          await panelManager.openRequest(req);
        }
      }
    ),

    vscode.commands.registerCommand(
      "apiClient.newRequest",
      async (arg?: CollectionNode) => {
        const collections = await storage.listCollections();
        let targetColId = arg instanceof CollectionNode ? arg.collection.id : collections[0]?.id;
        if (!targetColId) {
          const created = await storage.createCollection("Default");
          targetColId = created.id;
        }

        const name = await vscode.window.showInputBox({
          prompt: "Request name",
          value: "New Request",
        });
        if (!name) {
          return;
        }

        const newReq: ApiRequestItem = {
          id: createId("req"),
          collectionId: targetColId,
          name: name.trim(),
          method: "GET",
          url: "{{baseUrl}}/",
          params: [],
          headers: [],
          auth: { type: "none" },
          body: { mode: "none" },
          updatedAt: new Date().toISOString(),
        };

        await storage.saveRequest(newReq);
        collectionsProvider.refresh();
        await panelManager.openRequest(newReq);
      }
    ),

    vscode.commands.registerCommand("apiClient.newCollection", async () => {
      const name = await vscode.window.showInputBox({
        prompt: "Collection name",
        placeHolder: "e.g., Auth Service",
      });
      if (!name) {
        return;
      }
      await storage.createCollection(name);
      collectionsProvider.refresh();
    }),

    vscode.commands.registerCommand("apiClient.generateCrud", async () => {
      const resource = await vscode.window.showInputBox({
        prompt: "REST resource name (creates List, Get, Create, Update, Delete requests)",
        placeHolder: "e.g., users, products, orders",
      });
      if (!resource) {
        return;
      }

      const baseUrl = await vscode.window.showInputBox({
        prompt: "Base URL (supports {{baseUrl}} environment variable)",
        value: "{{baseUrl}}",
      });
      if (!baseUrl) {
        return;
      }

      const col = await storage.generateCrudCollection(resource, baseUrl);
      collectionsProvider.refresh();
      vscode.window.showInformationMessage(
        `Generated ${col.requests.length} CRUD requests in "${col.name}".`
      );
      if (col.requests[0]) {
        await panelManager.openRequest(col.requests[0]);
      }
    }),

    vscode.commands.registerCommand(
      "apiClient.deleteRequest",
      async (node?: RequestNode) => {
        if (!node) {
          return;
        }
        const confirm = await vscode.window.showWarningMessage(
          `Delete request "${node.request.name}"?`,
          { modal: true },
          "Delete"
        );
        if (confirm !== "Delete") {
          return;
        }
        await storage.deleteRequest(node.request.collectionId, node.request.id);
        collectionsProvider.refresh();
      }
    ),

    vscode.commands.registerCommand(
      "apiClient.deleteCollection",
      async (node?: CollectionNode) => {
        if (!node) {
          return;
        }
        const confirm = await vscode.window.showWarningMessage(
          `Delete collection "${node.collection.name}" and all its requests?`,
          { modal: true },
          "Delete"
        );
        if (confirm !== "Delete") {
          return;
        }
        await storage.deleteCollection(node.collection.id);
        collectionsProvider.refresh();
      }
    ),

    vscode.commands.registerCommand("apiClient.selectEnvironment", async () => {
      const envs = await storage.listEnvironments();
      const activeId = storage.getActiveEnvironmentId();
      const picks = [
        ...envs.map((e) => ({
          label: e.id === activeId ? `$(check) ${e.name}` : e.name,
          description: `${Object.keys(e.variables).length} variables`,
          envId: e.id,
        })),
        {
          label: "$(add) Create New Environment...",
          description: "Add e.g. Staging or Production",
          envId: "__create__",
        },
      ];

      const picked = await vscode.window.showQuickPick(picks, {
        placeHolder: "Select active API environment",
      });
      if (!picked) {
        return;
      }

      if (picked.envId === "__create__") {
        const name = await vscode.window.showInputBox({
          prompt: "Environment name",
          placeHolder: "e.g., Staging",
        });
        if (!name) {
          return;
        }
        const baseUrl =
          (await vscode.window.showInputBox({
            prompt: "Initial baseUrl variable",
            value: "http://localhost:3000/api",
          })) ?? "http://localhost:3000/api";
        const newEnv = {
          id: createId("env"),
          name: name.trim(),
          variables: { baseUrl },
        };
        await storage.saveEnvironment(newEnv);
        await storage.setActiveEnvironmentId(newEnv.id);
      } else {
        await storage.setActiveEnvironmentId(picked.envId);
      }

      await updateEnvStatusBar();
      await panelManager.broadcastEnvironments();
    }),

    vscode.commands.registerCommand("apiClient.manageSecrets", async () => {
      const action = await vscode.window.showQuickPick(
        [
          { label: "$(add) Set / Update Secret Variable", value: "set" },
          { label: "$(trash) Delete Secret Variable", value: "delete" },
        ],
        { placeHolder: "Manage encrypted SecretStorage variables (usable as {{secretName}})" }
      );
      if (!action) {
        return;
      }

      if (action.value === "set") {
        const key = await vscode.window.showInputBox({
          prompt: "Secret variable name (use as {{name}} in headers, URL, or Auth)",
          placeHolder: "e.g., apiToken",
        });
        if (!key) {
          return;
        }
        const val = await vscode.window.showInputBox({
          prompt: `Value for {{${key.trim()}}} (stored encrypted in OS keychain)`,
          password: true,
        });
        if (val === undefined) {
          return;
        }
        try {
          await secrets.setSecret(key, val);
          vscode.window.showInformationMessage(`Secret {{${key.trim()}}} saved securely.`);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          vscode.window.showErrorMessage(message);
        }
      } else {
        const names = secrets.listSecretNames();
        if (names.length === 0) {
          vscode.window.showInformationMessage("No saved secrets found.");
          return;
        }
        const picked = await vscode.window.showQuickPick(names, {
          placeHolder: "Select secret to delete",
        });
        if (picked) {
          await secrets.deleteSecret(picked);
          vscode.window.showInformationMessage(`Deleted secret {{${picked}}}.`);
        }
      }
    }),

    vscode.commands.registerCommand("apiClient.importCurl", async () => {
      const curlInput = await vscode.window.showInputBox({
        prompt: "Paste a cURL command to import",
        placeHolder: "curl -X POST https://api.example.com/users -H 'Content-Type: application/json' -d '{\"name\":\"Ada\"}'",
      });
      if (!curlInput) {
        return;
      }

      try {
        const collections = await storage.listCollections();
        const colId = collections[0]?.id ?? (await storage.createCollection("Imported")).id;
        const req = parseCurlCommand(curlInput, colId, () => createId("req"));
        await storage.saveRequest(req);
        collectionsProvider.refresh();
        await panelManager.openRequest(req);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        vscode.window.showErrorMessage(`Failed to parse cURL: ${message}`);
      }
    }),

    vscode.commands.registerCommand("apiClient.clearHistory", async () => {
      await storage.clearHistory();
      historyProvider.refresh();
    }),

    vscode.workspace.onDidGrantWorkspaceTrust(async () => {
      const choice = await vscode.window.showInformationMessage(
        "Workspace trusted. Reload window to load workspace .api-client collections?",
        "Reload"
      );
      if (choice === "Reload") {
        await vscode.commands.executeCommand("workbench.action.reloadWindow");
      }
    })
  );
}

export function deactivate(): void {
  // Disposables are cleaned up automatically via context.subscriptions
}

import * as crypto from "node:crypto";
import * as vscode from "vscode";
import {
  buildCurlCommand,
  executeRequest,
  redactRequestForHistory,
  redactSecretsFromText,
} from "../services/HttpRunner.js";
import { SecretService } from "../services/SecretService.js";
import { createId, StorageService } from "../services/StorageService.js";
import { mergeVariableScopes } from "../services/VariableResolver.js";
import { HostToWebviewMessage, WebviewToHostMessageSchema } from "../types/messages.js";
import { ApiRequestItem } from "../types/models.js";

export class RequestPanelManager {
  private readonly panels = new Map<string, vscode.WebviewPanel>();
  private readonly controllers = new Map<string, AbortController>();

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly storage: StorageService,
    private readonly secrets: SecretService,
    private readonly onCollectionsChanged: () => void,
    private readonly onHistoryChanged: () => void,
    private readonly onEnvironmentChanged: () => void
  ) {}

  async openRequest(request: ApiRequestItem): Promise<void> {
    const existing = this.panels.get(request.id);
    if (existing) {
      existing.reveal(vscode.ViewColumn.Active);
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      "devxboxApiClient.request",
      `${request.method} ${request.name}`,
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, "dist", "webview")],
      }
    );

    this.panels.set(request.id, panel);
    panel.webview.html = this.getWebviewHtml(panel.webview);

    const messageDisposable = panel.webview.onDidReceiveMessage(async (raw: unknown) => {
      const parsed = WebviewToHostMessageSchema.safeParse(raw);
      if (!parsed.success) {
        return;
      }
      const msg = parsed.data;

      switch (msg.type) {
        case "WEBVIEW_READY": {
          await this.sendInitialState(panel, request);
          break;
        }
        case "SEND_REQUEST": {
          await this.handleSendRequest(panel, msg.payload);
          break;
        }
        case "CANCEL_REQUEST": {
          this.controllers.get(msg.requestId)?.abort(new Error("Cancelled by user"));
          break;
        }
        case "SAVE_REQUEST": {
          const saved = await this.storage.saveRequest(msg.payload);
          panel.title = `${saved.method} ${saved.name}`;
          this.onCollectionsChanged();
          this.postMessage(panel, {
            type: "SAVE_CONFIRMED",
            requestId: saved.id,
            savedAt: saved.updatedAt,
          });
          break;
        }
        case "COPY_AS_CURL": {
          try {
            const activeEnv = await this.storage.getActiveEnvironment();
            const secretNames = this.secrets.listSecretNames();
            const curl = buildCurlCommand(
              msg.payload,
              activeEnv?.variables ?? {},
              secretNames
            );
            await vscode.env.clipboard.writeText(curl);
            vscode.window.showInformationMessage(
              secretNames.length > 0
                ? "Copied cURL command (SecretStorage values masked for safety)."
                : "Copied request as cURL command."
            );
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            vscode.window.showErrorMessage(`Could not export cURL: ${message}`);
          }
          break;
        }
        case "SAVE_ENV_VAR": {
          try {
            await this.storage.setEnvironmentVariable(msg.key, msg.value);
            await this.broadcastEnvironments();
            vscode.window.showInformationMessage(`Saved {{${msg.key}}} to active environment.`);
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            vscode.window.showErrorMessage(message);
          }
          break;
        }
        case "DELETE_ENV_VAR": {
          await this.storage.deleteEnvironmentVariable(msg.key);
          await this.broadcastEnvironments();
          break;
        }
        case "SELECT_ENVIRONMENT": {
          await this.storage.setActiveEnvironmentId(msg.environmentId);
          this.onEnvironmentChanged();
          await this.broadcastEnvironments();
          break;
        }
      }
    });

    panel.onDidDispose(() => {
      messageDisposable.dispose();
      this.controllers.get(request.id)?.abort();
      this.controllers.delete(request.id);
      this.panels.delete(request.id);
    });
  }

  async broadcastEnvironments(): Promise<void> {
    const environments = await this.storage.getEnvironmentSummaries();
    const activeEnv = await this.storage.getActiveEnvironment();
    const activeEnvVariables = activeEnv?.variables ?? {};

    for (const panel of this.panels.values()) {
      this.postMessage(panel, {
        type: "ENVIRONMENTS_UPDATED",
        environments,
        activeEnvVariables,
      });
    }
  }

  private async sendInitialState(
    panel: vscode.WebviewPanel,
    request: ApiRequestItem
  ): Promise<void> {
    const environments = await this.storage.getEnvironmentSummaries();
    const activeEnv = await this.storage.getActiveEnvironment();
    this.postMessage(panel, {
      type: "LOAD_REQUEST",
      payload: request,
      environments,
      activeEnvVariables: activeEnv?.variables ?? {},
    });
  }

  private async handleSendRequest(
    panel: vscode.WebviewPanel,
    req: ApiRequestItem
  ): Promise<void> {
    this.controllers.get(req.id)?.abort();
    const controller = new AbortController();
    this.controllers.set(req.id, controller);

    panel.title = `${req.method} ${req.name}`;
    this.postMessage(panel, { type: "REQUEST_STARTED", requestId: req.id });

    const secretMap = await this.secrets.getAllSecretsMap();
    try {
      const activeEnv = await this.storage.getActiveEnvironment();
      const vars = mergeVariableScopes({}, activeEnv?.variables ?? {}, secretMap);
      const result = await executeRequest(req, vars, controller.signal);

      await this.storage.addHistoryEntry({
        id: createId("hist"),
        request: redactRequestForHistory(req),
        status: result.status,
        durationMs: result.durationMs,
        executedAt: new Date().toISOString(),
      });
      this.onHistoryChanged();

      this.postMessage(panel, {
        type: "RESPONSE_RECEIVED",
        requestId: req.id,
        payload: result,
      });
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const safeMessage = redactSecretsFromText(rawMessage, Object.values(secretMap));
      this.postMessage(panel, {
        type: "REQUEST_ERROR",
        requestId: req.id,
        error: safeMessage,
      });
    } finally {
      if (this.controllers.get(req.id) === controller) {
        this.controllers.delete(req.id);
      }
    }
  }

  private postMessage(panel: vscode.WebviewPanel, message: HostToWebviewMessage): void {
    void panel.webview.postMessage(message);
  }

  private getWebviewHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, "dist", "webview", "assets", "index.js")
    );
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, "dist", "webview", "assets", "index.css")
    );
    const nonce = crypto.randomBytes(16).toString("hex");

    return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'none'; style-src ${webview.cspSource}; img-src ${webview.cspSource} data:; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';"
    />
    <link rel="stylesheet" href="${styleUri.toString()}" />
    <title>DevXbox API Client</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" nonce="${nonce}" src="${scriptUri.toString()}"></script>
  </body>
</html>`;
  }
}

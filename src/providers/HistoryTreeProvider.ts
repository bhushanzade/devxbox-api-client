import * as vscode from "vscode";
import { StorageService } from "../services/StorageService.js";
import { HistoryEntry } from "../types/models.js";

export class HistoryNode extends vscode.TreeItem {
  constructor(public readonly entry: HistoryEntry) {
    super(
      `${entry.request.method} ${entry.request.name}`,
      vscode.TreeItemCollapsibleState.None
    );
    this.id = `hist:${entry.id}`;
    this.description = `${entry.status} • ${entry.durationMs}ms`;
    this.tooltip = `${entry.request.method} ${entry.request.url}\nExecuted: ${entry.executedAt}`;
    const ok = entry.status >= 200 && entry.status < 400;
    this.iconPath = new vscode.ThemeIcon(
      ok ? "pass" : "error",
      new vscode.ThemeColor(ok ? "charts.green" : "charts.red")
    );
    this.command = {
      command: "apiClient.openRequest",
      title: "Open Request",
      arguments: [entry.request],
    };
  }
}

export class HistoryTreeProvider implements vscode.TreeDataProvider<HistoryNode> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<HistoryNode | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly storage: StorageService) {}

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: HistoryNode): vscode.TreeItem {
    return element;
  }

  getChildren(): HistoryNode[] {
    return this.storage.getHistory().map((entry) => new HistoryNode(entry));
  }
}

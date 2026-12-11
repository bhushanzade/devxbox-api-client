import * as vscode from "vscode";
import { StorageService } from "../services/StorageService.js";
import { ApiCollection, ApiRequestItem, HttpMethod } from "../types/models.js";

export type CollectionTreeNode = CollectionNode | RequestNode;

export class CollectionNode extends vscode.TreeItem {
  constructor(public readonly collection: ApiCollection) {
    super(collection.name, vscode.TreeItemCollapsibleState.Expanded);
    this.id = `col:${collection.id}`;
    this.contextValue = "collectionItem";
    this.iconPath = new vscode.ThemeIcon("folder-library");
    this.description = `${collection.requests.length}`;
  }
}

export class RequestNode extends vscode.TreeItem {
  constructor(public readonly request: ApiRequestItem) {
    super(request.name, vscode.TreeItemCollapsibleState.None);
    this.id = `req:${request.collectionId}:${request.id}`;
    this.contextValue = "requestItem";
    this.description = request.method;
    this.tooltip = `${request.method} ${request.url}`;
    this.iconPath = methodIcon(request.method);
    this.command = {
      command: "apiClient.openRequest",
      title: "Open Request",
      arguments: [request],
    };
  }
}

function methodIcon(method: HttpMethod): vscode.ThemeIcon {
  switch (method) {
    case "GET":
      return new vscode.ThemeIcon("arrow-down", new vscode.ThemeColor("charts.green"));
    case "POST":
      return new vscode.ThemeIcon("add", new vscode.ThemeColor("charts.yellow"));
    case "PUT":
    case "PATCH":
      return new vscode.ThemeIcon("edit", new vscode.ThemeColor("charts.blue"));
    case "DELETE":
      return new vscode.ThemeIcon("trash", new vscode.ThemeColor("charts.red"));
    default:
      return new vscode.ThemeIcon("symbol-method");
  }
}

export class CollectionsTreeProvider implements vscode.TreeDataProvider<CollectionTreeNode> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<
    CollectionTreeNode | undefined | void
  >();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly storage: StorageService) {}

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: CollectionTreeNode): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: CollectionTreeNode): Promise<CollectionTreeNode[]> {
    if (!element) {
      const collections = await this.storage.listCollections();
      return collections.map((col) => new CollectionNode(col));
    }

    if (element instanceof CollectionNode) {
      return element.collection.requests.map((req) => new RequestNode(req));
    }

    return [];
  }
}

import { WebviewToHostMessage } from "./types";

interface VsCodeApi {
  postMessage(message: WebviewToHostMessage): void;
  getState<T>(): T | undefined;
  setState<T>(state: T): void;
}

declare global {
  interface Window {
    acquireVsCodeApi?: () => VsCodeApi;
  }
}

const fallbackApi: VsCodeApi = {
  postMessage: (msg) => {
    console.info("[Webview mock postMessage]", msg);
  },
  getState: () => undefined,
  setState: () => {},
};

const api: VsCodeApi = window.acquireVsCodeApi ? window.acquireVsCodeApi() : fallbackApi;

export function postToHost(message: WebviewToHostMessage): void {
  api.postMessage(message);
}

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export interface KeyValuePair {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
}

export type AuthConfig =
  | { type: "none" }
  | { type: "bearer"; token: string }
  | { type: "basic"; username: string; password: string }
  | { type: "apikey"; key: string; value: string; addTo: "header" | "query" };

export type BodyConfig =
  | { mode: "none" }
  | { mode: "json"; raw: string }
  | { mode: "text"; raw: string }
  | { mode: "urlencoded"; entries: KeyValuePair[] };

export interface ApiRequestItem {
  id: string;
  collectionId: string;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValuePair[];
  headers: KeyValuePair[];
  auth: AuthConfig;
  body: BodyConfig;
  updatedAt: string;
}

export interface EnvironmentSummary {
  id: string;
  name: string;
  isActive: boolean;
  variableCount: number;
}

export interface ApiResponseResult {
  status: number;
  statusText: string;
  durationMs: number;
  sizeBytes: number;
  truncated: boolean;
  headers: Record<string, string>;
  bodyText: string;
  isJson: boolean;
}

export type WebviewToHostMessage =
  | { type: "WEBVIEW_READY"; requestId: string }
  | { type: "SEND_REQUEST"; payload: ApiRequestItem }
  | { type: "CANCEL_REQUEST"; requestId: string }
  | { type: "SAVE_REQUEST"; payload: ApiRequestItem }
  | { type: "COPY_AS_CURL"; payload: ApiRequestItem }
  | { type: "SAVE_ENV_VAR"; key: string; value: string }
  | { type: "DELETE_ENV_VAR"; key: string }
  | { type: "SELECT_ENVIRONMENT"; environmentId: string };

export type HostToWebviewMessage =
  | {
      type: "LOAD_REQUEST";
      payload: ApiRequestItem;
      environments: EnvironmentSummary[];
      activeEnvVariables: Record<string, string>;
    }
  | { type: "REQUEST_STARTED"; requestId: string }
  | { type: "RESPONSE_RECEIVED"; requestId: string; payload: ApiResponseResult }
  | { type: "REQUEST_ERROR"; requestId: string; error: string }
  | { type: "SAVE_CONFIRMED"; requestId: string; savedAt: string }
  | {
      type: "ENVIRONMENTS_UPDATED";
      environments: EnvironmentSummary[];
      activeEnvVariables: Record<string, string>;
    };

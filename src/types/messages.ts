import { z } from "zod";
import {
  ApiRequestItem,
  ApiRequestItemSchema,
  ApiResponseResult,
  EnvironmentSummary,
} from "./models.js";

export const WebviewToHostMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("WEBVIEW_READY"), requestId: z.string() }),
  z.object({ type: z.literal("SEND_REQUEST"), payload: ApiRequestItemSchema }),
  z.object({ type: z.literal("CANCEL_REQUEST"), requestId: z.string() }),
  z.object({ type: z.literal("SAVE_REQUEST"), payload: ApiRequestItemSchema }),
  z.object({ type: z.literal("COPY_AS_CURL"), payload: ApiRequestItemSchema }),
  z.object({
    type: z.literal("SAVE_ENV_VAR"),
    key: z.string().min(1),
    value: z.string(),
  }),
  z.object({
    type: z.literal("DELETE_ENV_VAR"),
    key: z.string().min(1),
  }),
  z.object({
    type: z.literal("SELECT_ENVIRONMENT"),
    environmentId: z.string(),
  }),
]);

export type WebviewToHostMessage = z.infer<typeof WebviewToHostMessageSchema>;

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

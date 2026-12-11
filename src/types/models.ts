import { z } from "zod";

export const HttpMethodSchema = z.enum([
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
]);

export type HttpMethod = z.infer<typeof HttpMethodSchema>;

export const KeyValuePairSchema = z.object({
  id: z.string(),
  key: z.string(),
  value: z.string(),
  enabled: z.boolean(),
});

export type KeyValuePair = z.infer<typeof KeyValuePairSchema>;

export const AuthConfigSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none") }),
  z.object({ type: z.literal("bearer"), token: z.string() }),
  z.object({ type: z.literal("basic"), username: z.string(), password: z.string() }),
  z.object({
    type: z.literal("apikey"),
    key: z.string(),
    value: z.string(),
    addTo: z.enum(["header", "query"]),
  }),
]);

export type AuthConfig = z.infer<typeof AuthConfigSchema>;

export const BodyConfigSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("none") }),
  z.object({ mode: z.literal("json"), raw: z.string() }),
  z.object({ mode: z.literal("text"), raw: z.string() }),
  z.object({ mode: z.literal("urlencoded"), entries: z.array(KeyValuePairSchema) }),
]);

export type BodyConfig = z.infer<typeof BodyConfigSchema>;

export const ApiRequestItemSchema = z.object({
  id: z.string(),
  collectionId: z.string(),
  name: z.string(),
  method: HttpMethodSchema,
  url: z.string(),
  params: z.array(KeyValuePairSchema),
  headers: z.array(KeyValuePairSchema),
  auth: AuthConfigSchema,
  body: BodyConfigSchema,
  updatedAt: z.string(),
});

export type ApiRequestItem = z.infer<typeof ApiRequestItemSchema>;

export const ApiCollectionSchema = z.object({
  id: z.string(),
  name: z.string(),
  requests: z.array(ApiRequestItemSchema),
});

export type ApiCollection = z.infer<typeof ApiCollectionSchema>;

export const ApiEnvironmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  variables: z.record(z.string(), z.string()),
});

export type ApiEnvironment = z.infer<typeof ApiEnvironmentSchema>;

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

export interface HistoryEntry {
  id: string;
  request: ApiRequestItem;
  status: number;
  durationMs: number;
  executedAt: string;
}

/**
 * @file packages/shared-types/src/http.constants.ts
 * @description Canonical HTTP status codes, headers, and SSE transport constants.
 * @module @devlab-ai-studio/shared-types/http-constants
 */

/** Canonical HTTP header names used across Studio services. */
export const HttpHeader = {
  AUTHORIZATION: "Authorization",
  AUTHORIZATION_LOWER: "authorization",
  USER_AUTHORIZATION: "x-user-authorization",
  CONVERSATION_ID: "x-conversation-id",
  ACCEPT: "Accept",
  CONTENT_TYPE: "Content-Type",
  CACHE_CONTROL: "Cache-Control",
  CONNECTION: "Connection",
  ACCEL_BUFFERING: "X-Accel-Buffering",
  REQUEST_ID: "x-request-id",
  CORRELATION_ID: "x-correlation-id",
  WORKSPACE_ID: "x-workspace-id",
  ACCESS_CONTROL_ALLOW_ORIGIN: "access-control-allow-origin",
  ACCESS_CONTROL_ALLOW_CREDENTIALS: "access-control-allow-credentials",
  VARY: "vary",
} as const;

/** Canonical MIME types and header values. */
export const HttpHeaderValue = {
  APPLICATION_JSON: "application/json",
  SSE_CONTENT_TYPE: "text/event-stream; charset=utf-8",
  SSE_CACHE_CONTROL: "no-cache, no-transform",
  KEEP_ALIVE: "keep-alive",
  NO: "no",
  TRUE: "true",
  ORIGIN: "Origin",
  BEARER_PREFIX: "Bearer ",
} as const;

/** Canonical HTTP methods. */
export const HttpMethod = {
  GET: "GET",
  POST: "POST",
  PUT: "PUT",
  PATCH: "PATCH",
  DELETE: "DELETE",
  OPTIONS: "OPTIONS",
} as const;

/** HTTP status code required for unbuffered SSE streams on Cloud Run / GFE. */
export const SSE_HTTP_STATUS_OK = 200;

/** Standard SSE frame delimiter constants. */
export const SseProtocol = {
  DATA_PREFIX: "data:",
  DONE_SENTINEL: "[DONE]",
} as const;

/** Node HTTP stream event names. */
export const HttpStreamEvent = {
  CLOSE: "close",
} as const;

/**
 * @file apps/gateway/src/config/gateway.constants.ts
 * @description Operational limits, timeouts, and Redis stream constants for `apps/gateway`.
 */

/** Operational bounds and timeouts for gateway caching and telemetry flushing. */
export const GATEWAY_LIMITS = {
  UPSTREAM_TIMEOUT_MS: 5000,
  MCP_TOOL_CACHE_TTL_MS: 60_000,
  MCP_CALL_TIMEOUT_MS: 20_000,
  LLM_STREAM_TIMEOUT_MS: 30_000,
  FLUSH_INTERVAL_MS: 1500,
  FLUSH_TRIGGER_COUNT: 50,
  MAX_BATCH_SIZE: 200,
  MAX_CACHE_ENTRIES: 500,
  MAX_STORED_RUNS: 200,
  RUN_EMITTER_MAX_LISTENERS: 25,
  ERROR_CODE_MAX_CHARS: 64,
  OPENAI_TOOL_NAME_MAX_CHARS: 64,
  STREAM_ERROR_BODY_MAX_CHARS: 300,
  STREAM_ERROR_OBJ_MAX_CHARS: 200,
  HTTP_ERROR_PREVIEW_MAX_CHARS: 200,
} as const;

/** Redis Streams command and field constants for Upstash REST pipelines. */
export const REDIS_STREAM_PROTOCOL = {
  PIPELINE_PATH: "pipeline",
  CMD_XADD: "XADD",
  AUTO_ID: "*",
  FIELD_PAYLOAD: "payload",
} as const;

/** JSON-RPC / MCP protocol constants for Gateway tool execution. */
export const McpMethod = {
  TOOLS_LIST: "tools/list",
  TOOLS_CALL: "tools/call",
} as const;

export const MCP_JSONRPC_VERSION = "2.0";

export const McpContentType = {
  TEXT: "text",
} as const;

export const MCP_CONFIRMED_ACTION_ARG = "_confirmedActionId";
export const GATEWAY_ACTIVITY_PREFIX = "act-mcp-discover-";
export const GATEWAY_EVENT_CHANNEL = "event";
export const PROFILE_CACHE_DEFAULT_SUFFIX = "default";

/** OpenAI-compatible protocol constants. */
export const OpenAiProtocol = {
  TOOL_TYPE_FUNCTION: "function",
  TOOL_CHOICE_AUTO: "auto",
  CHAT_COMPLETIONS_PATH: "/chat/completions",
} as const;

/** Hostname patterns for native provider endpoint detection. */
export const PROVIDER_HOST_PATTERNS = {
  ANTHROPIC_HOST: "api.anthropic.com",
} as const;

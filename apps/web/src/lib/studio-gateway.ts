/**
 * @file apps/web/src/lib/studio-gateway.ts
 * @description SSE streaming client for the DevLab AI Studio Data Plane Gateway.
 * @module @devlab-ai-studio/web/lib/studio-gateway
 */

import {
  buildStudioApiUrl,
  HttpHeader,
  HttpHeaderValue,
  HttpMethod,
  LlmRole,
  StudioApiRoute,
  type GatewayStreamEvent,
} from "@devlab-ai-studio/shared-types";
import { StudioWebDefaults } from "@/constants/routes.constants";
import { extractResponseError } from "./studio-error";
import { readPortalToken } from "./portal-session";

function getGatewayBaseUrl(): string {
  return process.env.NEXT_PUBLIC_STUDIO_GATEWAY_URL || StudioWebDefaults.GATEWAY_URL;
}

export async function streamGatewayRun(
  params: {
    appKey?: string;
    appSlug?: string;
    profileSlug: string;
    prompt: string;
    messages?: Array<{ role: string; content: string }>;
  },
  onEvent: (event: GatewayStreamEvent) => void,
): Promise<void> {
  const url = buildStudioApiUrl(
    getGatewayBaseUrl(),
    StudioApiRoute.GATEWAY,
    StudioApiRoute.GATEWAY_RUNS,
    StudioApiRoute.STREAM,
  );
  const bearer = params.appKey?.trim() || readPortalToken() || "";
  const response = await fetch(url, {
    method: HttpMethod.POST,
    headers: {
      [HttpHeader.CONTENT_TYPE]: HttpHeaderValue.APPLICATION_JSON,
      ...(bearer
        ? { [HttpHeader.AUTHORIZATION]: `${HttpHeaderValue.BEARER_PREFIX}${bearer}` }
        : {}),
    },
    body: JSON.stringify({
      ...(params.appSlug ? { appSlug: params.appSlug } : {}),
      profileSlug: params.profileSlug,
      prompt: params.prompt,
      messages: params.messages ?? [{ role: LlmRole.USER, content: params.prompt }],
    }),
  });

  if (!response.ok || !response.body) {
    throw await extractResponseError(response);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      onEvent(JSON.parse(payload) as GatewayStreamEvent);
    }
  }
}

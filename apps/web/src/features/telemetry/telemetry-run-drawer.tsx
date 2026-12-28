"use client";

import { Heading, StudioDrawer, StudioStatusPill, Text } from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import type { StudioAgentRun } from "@/lib/studio-api";
import { getRunLatency, resolveTelemetryStatusTone } from "./telemetry.helpers";

/** Shows attempts, tool execution outcomes, and error codes for one run. */
export function TelemetryRunDrawer({
  run,
  onClose,
}: {
  run: StudioAgentRun | null;
  onClose: () => void;
}) {
  if (!run) return null;

  const copy = STUDIO_WEB_COPY.TELEMETRY;
  const lastAttempt = run.attempts?.[run.attempts.length - 1];
  const model = lastAttempt?.model?.modelId ?? run.finalModelId ?? copy.NO_VALUE;
  const attempts = run.attempts ?? [];
  const tools = run.toolExecutions ?? [];

  return (
    <StudioDrawer
      open
      eyebrow={copy.EYEBROW}
      title={copy.RUN_DETAILS}
      closeAriaLabel={STUDIO_WEB_COPY.COMMON.CLOSE}
      onClose={onClose}
    >
      <section className="studio-style-section">
        <div className="studio-feature-list">
          <div className="studio-feature-row">
            <span>{copy.RUN_ID}</span>
            <Text as="code" className="studio-mono">
              {run.traceId ?? run.id}
            </Text>
          </div>
          <div className="studio-feature-row">
            <span>{copy.RUN_STATUS}</span>
            <StudioStatusPill tone={resolveTelemetryStatusTone(run.status)} label={run.status} />
          </div>
          <div className="studio-feature-row">
            <span>{copy.PROFILE}</span>
            <span className="studio-mono">
              {run.profile?.slug ?? run.profileSlug ?? copy.NO_VALUE}
            </span>
          </div>
          <div className="studio-feature-row">
            <span>{copy.MODEL}</span>
            <span className="studio-mono">{model}</span>
          </div>
          <div className="studio-feature-row">
            <span>{copy.TOKENS}</span>
            <span className="studio-mono">
              {run.tokensIn.toLocaleString()} / {run.tokensOut.toLocaleString()}
            </span>
          </div>
          <div className="studio-feature-row">
            <span>{copy.COST}</span>
            <span className="studio-mono">${Number(run.totalCostUsd ?? 0).toFixed(4)}</span>
          </div>
          <div className="studio-feature-row">
            <span>{copy.LATENCY}</span>
            <span className="studio-mono">
              {getRunLatency(run)} {copy.MS}
            </span>
          </div>
          <div className="studio-feature-row">
            <span>{copy.ERROR_CODE}</span>
            <Text as="code" className="studio-mono">
              {run.errorCode ?? copy.NO_ERROR}
            </Text>
          </div>
        </div>
      </section>

      <section className="studio-style-section">
        <Heading as="h3">{copy.ATTEMPTS}</Heading>
        {attempts.length === 0 ? (
          <Text className="studio-form-note">{copy.NO_ATTEMPTS}</Text>
        ) : (
          <div className="studio-feature-list">
            {attempts.map((attempt) => (
              <div className="studio-style-section" key={attempt.id}>
                <div className="studio-feature-row">
                  <Text as="strong">
                    {copy.ATTEMPT} {attempt.attemptIndex + 1}
                    {attempt.isFallback ? ` · ${copy.FALLBACK}` : ""}
                  </Text>
                  <StudioStatusPill
                    tone={resolveTelemetryStatusTone(attempt.status)}
                    label={attempt.status}
                  />
                </div>
                <div className="studio-feature-row">
                  <span>{copy.PROVIDER}</span>
                  <span>{attempt.provider?.name ?? attempt.provider?.slug ?? copy.NO_VALUE}</span>
                </div>
                <div className="studio-feature-row">
                  <span>{copy.MODEL}</span>
                  <span className="studio-mono">{attempt.model?.modelId ?? copy.NO_VALUE}</span>
                </div>
                <div className="studio-feature-row">
                  <span>{copy.TTFT}</span>
                  <span className="studio-mono">
                    {attempt.ttftMs ?? copy.NO_VALUE}
                    {attempt.ttftMs === null || attempt.ttftMs === undefined ? "" : ` ${copy.MS}`}
                  </span>
                </div>
                {attempt.errorCode ? (
                  <div className="studio-feature-row">
                    <span>{copy.ERROR_CODE}</span>
                    <Text as="code">{attempt.errorCode}</Text>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="studio-style-section">
        <Heading as="h3">{copy.TOOLS}</Heading>
        {tools.length === 0 ? (
          <Text className="studio-form-note">{copy.NO_TOOLS}</Text>
        ) : (
          <div className="studio-feature-list">
            {tools.map((tool) => (
              <div className="studio-style-section" key={tool.id}>
                <div className="studio-feature-row">
                  <span>{copy.TOOL}</span>
                  <Text as="code" className="studio-mono">
                    {tool.toolName}
                  </Text>
                </div>
                <div className="studio-feature-row">
                  <span>{copy.RESULT}</span>
                  <span>{tool.ok ? copy.RESULT_SUCCESS : copy.RESULT_ERROR}</span>
                </div>
                <div className="studio-feature-row">
                  <span>{copy.DURATION}</span>
                  <span className="studio-mono">
                    {tool.durationMs} {copy.MS}
                  </span>
                </div>
                {tool.errorCode ? (
                  <div className="studio-feature-row">
                    <span>{copy.ERROR_CODE}</span>
                    <Text as="code">{tool.errorCode}</Text>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </StudioDrawer>
  );
}

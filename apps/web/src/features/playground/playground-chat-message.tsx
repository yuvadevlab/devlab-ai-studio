/**
 * @file apps/web/src/features/playground/playground-chat-message.tsx
 * @description Renders a single Playground chat message bubble with markdown streaming support.
 */

import { AgentChatRole } from "@devlab-ai-studio/shared-types";
import { Bot, Markdown, UserRound } from "@devlab-ai-studio/ui";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";

/** Chat message item rendered in the Playground conversation pane. */
export interface PlaygroundChatMessageItem {
  role: AgentChatRole;
  content: string;
}

/** Single Playground message bubble with role label and markdown rendering. */
export function PlaygroundChatMessage({
  message,
  isStreaming,
}: {
  message: PlaygroundChatMessageItem;
  isStreaming: boolean;
}) {
  const isUser = message.role === AgentChatRole.USER;
  return (
    <article className={`studio-chat-message${isUser ? " is-user" : ""}`}>
      <div className="studio-mono">
        {isUser ? <UserRound size={12} /> : <Bot size={12} />}{" "}
        {isUser ? STUDIO_WEB_COPY.PLAYGROUND.ROLE_USER : STUDIO_WEB_COPY.PLAYGROUND.ROLE_ASSISTANT}
      </div>
      <div className="studio-chat-bubble">
        {isUser ? message.content : <Markdown content={message.content} streaming={isStreaming} />}
      </div>
    </article>
  );
}

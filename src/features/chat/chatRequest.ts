import {
  MAX_TOPIC_LENGTH,
  MAX_ESSAY_CONTEXT_LENGTH,
  MAX_MESSAGES,
  MAX_MESSAGE_TEXT_LENGTH,
} from "../../../supabase/functions/_shared/chatLimits";

export function chatRequest(
  philosopher: string,
  topic: string,
  essayContext: string,
  messages: ReadonlyArray<{ role: string; text: string }>,
) {
  return {
    philosopher: philosopher.slice(0, MAX_TOPIC_LENGTH),
    topic: topic.slice(0, MAX_TOPIC_LENGTH),
    essayContext: essayContext.slice(0, MAX_ESSAY_CONTEXT_LENGTH),
    messages: messages.slice(-MAX_MESSAGES).map(({ role, text }) => ({
      role,
      text: text.slice(0, MAX_MESSAGE_TEXT_LENGTH),
    })),
  };
}

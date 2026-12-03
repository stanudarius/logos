import { expect, it } from "vitest";
import { chatRequest } from "../src/features/chat/chatRequest";
import {
  MAX_MESSAGES,
  MAX_MESSAGE_TEXT_LENGTH,
  MAX_ESSAY_CONTEXT_LENGTH,
} from "../supabase/functions/_shared/chatLimits";
it("sends a bounded history to the edge function while retaining the full conversation locally", () => {
  const history = Array.from({ length: MAX_MESSAGES + 3 }, (_, i) => ({
    role: "user",
    text: String(i),
  }));
  history.at(-1)!.text = "a".repeat(MAX_MESSAGE_TEXT_LENGTH + 1);
  const request = chatRequest(
    "Plato",
    "Justice",
    "x".repeat(MAX_ESSAY_CONTEXT_LENGTH + 1),
    history,
  );
  expect(request.messages).toHaveLength(MAX_MESSAGES);
  expect(request.messages[0].text).toBe("3");
  expect(request.messages.at(-1)!.text).toHaveLength(MAX_MESSAGE_TEXT_LENGTH);
  expect(request.essayContext).toHaveLength(MAX_ESSAY_CONTEXT_LENGTH);
  expect(history.at(-1)!.text).toHaveLength(MAX_MESSAGE_TEXT_LENGTH + 1);
});

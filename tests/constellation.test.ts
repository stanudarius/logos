import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useConstellation } from "../src/features/graph/hooks/useConstellation";

const from = vi.hoisted(() => vi.fn());
vi.mock("@/src/lib/supabase", () => ({ supabase: { from } }));
afterEach(cleanup);

it("shares loading, retry, and successful results between both graph views", async () => {
  let offline = true;
  from.mockImplementation((table: string) => ({
    select: async () =>
      offline
        ? { error: new Error("offline") }
        : {
            data:
              table === "constellation_nodes"
                ? [
                    {
                      id: "socrates",
                      label: "Socrates",
                      pos_x: 1,
                      pos_y: 2,
                      group_name: "a",
                    },
                  ]
                : [],
          },
  }));
  const first = renderHook(useConstellation);
  const second = renderHook(useConstellation);
  await waitFor(() =>
    expect(second.result.current.error).toBeInstanceOf(Error),
  );
  expect(first.result.current.error).toBe(second.result.current.error);
  expect(from).toHaveBeenCalledTimes(2);
  offline = false;
  await act(async () => {
    await Promise.all([
      first.result.current.refetch(),
      second.result.current.refetch(),
    ]);
  });
  expect(from).toHaveBeenCalledTimes(4);
  expect(first.result.current.nodes).toEqual([
    { id: "socrates", label: "Socrates", x: 1, y: 2, group: "a" },
  ]);
  expect(second.result.current.nodes).toBe(first.result.current.nodes);
  expect(second.result.current.error).toBeNull();
});

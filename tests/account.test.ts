import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAuth } from "../src/features/auth/hooks/useAuth";
import { useVault } from "../src/features/vault/hooks/useVault";

const api = vi.hoisted(() => ({ listen: vi.fn(), from: vi.fn() }));
vi.mock("@/src/lib/supabase", () => ({supabase:{auth:{onAuthStateChange:api.listen},from:api.from}}));
let emit: (event:string,session:unknown)=>void;
beforeEach(() => {
  vi.resetAllMocks();
  api.listen.mockImplementation(cb => { emit=cb; return {data:{subscription:{unsubscribe:vi.fn()}}}; });
});
afterEach(cleanup);
const session = (id:string) => ({user:{id}});
const profileQuery = (read: ()=>Promise<unknown>) => ({select:()=>({eq:()=>({maybeSingle:read})})});
it("keeps a completed session mounted across token refreshes", async () => {
  api.from.mockReturnValue(profileQuery(async()=>({data:{has_completed_quiz:true}})));
  const {result}=renderHook(useAuth);
  act(()=>emit("INITIAL_SESSION",session("a")));
  await waitFor(()=>expect(result.current.hasCompletedQuiz).toBe(true));
  act(()=>emit("TOKEN_REFRESHED",session("a")));
  expect(result.current.isLoading).toBe(false);
  expect(api.from).toHaveBeenCalledTimes(1);
});
it("discards a delayed profile after an account switch", async () => {
  let resolve!: (v:unknown)=>void;
  api.from.mockReturnValueOnce(profileQuery(()=>new Promise(r=>{resolve=r;})))
    .mockReturnValueOnce(profileQuery(async()=>({data:null})));
  const {result}=renderHook(useAuth);
  act(()=>emit("INITIAL_SESSION",session("a")));
  act(()=>emit("SIGNED_IN",session("b")));
  await waitFor(()=>expect(result.current.isLoading).toBe(false));
  await act(async()=>resolve({data:{has_completed_quiz:true}}));
  expect(result.current.hasCompletedQuiz).toBe(false);
});
it("offers retry after a failed read without sending an existing user through onboarding", async () => {
  api.from.mockReturnValueOnce(profileQuery(async()=>({error:{message:"offline"}})))
    .mockReturnValueOnce(profileQuery(async()=>({data:{has_completed_quiz:true}})));
  const {result}=renderHook(useAuth);
  act(()=>emit("INITIAL_SESSION",session("a")));
  await waitFor(()=>expect(result.current.profileFailed).toBe(true));
  act(()=>result.current.retryProfile());
  await waitFor(()=>expect(result.current.hasCompletedQuiz).toBe(true));
});
it("clears password recovery when the user signs out", async () => {
  api.from.mockReturnValue(profileQuery(async()=>({data:null})));
  const {result}=renderHook(useAuth);
  await act(async()=>emit("PASSWORD_RECOVERY",session("a")));
  expect(result.current.isRecoveringPassword).toBe(true);
  act(()=>emit("SIGNED_OUT",null));
  expect(result.current.isRecoveringPassword).toBe(false);
});
it("serializes document edits and rolls back only the failed update", async () => {
  const card={id:"instance",base_id:"canonical",annotation:"old"};
  const writes:Record<string,unknown>[]=[];
  const table={
    select:()=>({eq:async()=>({data:[{card_data:card}]})}),
    update:({card_data}:{card_data:Record<string,unknown>})=>({eq:()=>({eq:async()=>{
      writes.push(card_data);return {error:writes.length===3?"offline":null};
    }})}),
  };
  api.from.mockReturnValue(table);
  const {result}=renderHook(()=>useVault("reader",vi.fn()));
  await waitFor(()=>expect(result.current.vaultStatus).toBe("ready"));
  await act(async()=>{ await Promise.all([
    result.current.updateVaultCardAnnotation("instance","new"),
    result.current.assignToFolder("instance","ethics"),
  ]); });
  expect(writes[1]).toMatchObject({annotation:"new",user_folder:"ethics"});
  await act(async()=>{await result.current.updateVaultCardAnnotation("instance","lost");});
  expect(result.current.vaultWriteError).toBe(true);
  expect(result.current.savedVaultCards[0]).toMatchObject({annotation:"new",user_folder:"ethics"});
});

it("queues edits to both card IDs while the initial vault read is pending", async () => {
  let finishRead!: (rows: unknown) => void;
  let finishFirstWrite!: () => void;
  const writes: Record<string, unknown>[] = [];
  api.from.mockReturnValue({
    select: () => ({ eq: () => new Promise(resolve => { finishRead = resolve; }) }),
    update: ({ card_data }: { card_data: Record<string, unknown> }) => ({
      eq: () => ({ eq: async () => {
        writes.push(card_data);
        if (writes.length === 1) {
          await new Promise<void>(resolve => { finishFirstWrite = resolve; });
        }
        return { error: null };
      } }),
    }),
  });
  const { result } = renderHook(() => useVault("reader", vi.fn()));
  const annotation = result.current.updateVaultCardAnnotation("instance", "updated");
  const folder = result.current.assignToFolder("canonical", "ethics");
  await act(async () => finishRead({ data: [{ card_data: { id: "instance", base_id: "canonical" } }] }));
  expect(writes).toHaveLength(1);
  await act(async () => {
    finishFirstWrite();
    await Promise.all([annotation, folder]);
  });
  expect(writes).toHaveLength(2);
  expect(writes[1]).toMatchObject({ annotation: "updated", user_folder: "ethics" });
});

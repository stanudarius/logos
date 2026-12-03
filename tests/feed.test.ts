import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { collectUnseen } from "../supabase/functions/generate/unseen";
import { useFeed } from "../src/features/feed/hooks/useFeed";
import { feedStorage } from "../src/features/feed/hooks/feedStorage";
const api=vi.hoisted(()=>({invoke:vi.fn(),from:vi.fn()}));
vi.mock("@/src/lib/supabase",()=>({supabase:{functions:{invoke:api.invoke},from:api.from}}));
beforeEach(()=>{
  vi.resetAllMocks();
  const values = new Map<string,string>();
  vi.stubGlobal("localStorage", {
    setItem:(key:string,value:string)=>values.set(key,value),
    getItem:(key:string)=>values.get(key) ?? null,
  });
});
afterEach(()=>{cleanup(); vi.unstubAllGlobals();});
it("continues past already-seen catalogue pages",async()=>{
  const read=vi.fn().mockResolvedValueOnce([{id:"a"},{id:"b"}])
    .mockResolvedValueOnce([{id:"c"},{id:"d"}]).mockResolvedValueOnce([]);
  expect(await collectUnseen(new Set(["a","b","d"]),read)).toEqual([{id:"c"}]);
  expect(read.mock.calls.map(c=>c[0])).toEqual([null,"b","d"]);
});
it("scopes seen cards, quiz seeding and interests to the signed-in reader",()=>{
  const a=feedStorage("a"),b=feedStorage("b");
  a.write("seenCards",["one"]);a.write("sessionInterests",{Ethics:3});a.write("quizSeeded",true);
  expect(b.seen()).toEqual([]);expect(b.interests()).toEqual({});expect(b.seeded()).toBe(false);
  expect(a.seen()).toEqual(["one"]);
});
it("seeds after onboarding and retries a failed request before declaring exhaustion",async()=>{
  const single = async () => ({data:{quiz_preferences:{craving:"ideas"}}});
  api.from.mockReturnValue({select:()=>({eq:()=>({single})})});
  api.invoke.mockResolvedValueOnce({error:{context:{status:404}}})
    .mockResolvedValueOnce({data:[{id:"instance",base_id:"original",philosopher:"Plato",topic:"Ethics"}]})
    .mockResolvedValueOnce({data:[]});
  const {result,rerender}=renderHook(({enabled})=>useFeed("explore","a",enabled),{initialProps:{enabled:false}});
  expect(api.invoke).not.toHaveBeenCalled();
  rerender({enabled:true});
  await waitFor(()=>expect(result.current.feedError).toBe(true));
  expect(result.current.isFeedExhausted).toBe(false);
  expect(api.invoke.mock.calls[0][1].body.rabbitHoleContext).toContain("Plato");
  await act(async()=>{await result.current.fetchInfiniteFeed()});
  expect(result.current.feedCards).toHaveLength(1);
  expect(feedStorage("a").seen()).toEqual(["original"]);
  await act(async()=>{await result.current.fetchInfiniteFeed()});
  expect(result.current.isFeedExhausted).toBe(true);
});

it("discards a delayed feed response after the reader leaves", async () => {
  feedStorage("reader").write("quizSeeded", true);
  let deliver!: (response: unknown) => void;
  api.invoke.mockImplementation(() => new Promise(resolve => { deliver = resolve; }));
  const { unmount } = renderHook(() => useFeed("explore", "reader", true));
  await waitFor(() => expect(api.invoke).toHaveBeenCalledTimes(1));
  const signal = api.invoke.mock.calls[0][1].signal;
  unmount();
  expect(signal.aborted).toBe(true);
  await act(async () => deliver({data:[{id:"unread"}]}));
  expect(feedStorage("reader").seen()).toEqual([]);
});

it("flushes a pending interaction to the correct reader on unmount", async () => {
  const store = feedStorage("reader");
  store.write("quizSeeded",true);
  api.invoke.mockResolvedValue({data:[{id:"card",philosopher:"Plato",topic:"Ethics"}]});
  const { result, unmount } = renderHook(() => useFeed("explore","reader",true));
  await waitFor(() => expect(result.current.feedCards).toHaveLength(1));
  act(() => result.current.trackCardInteraction(0, 3));
  unmount();
  expect(store.interests()).toEqual({Plato:3, Ethics:3});
});

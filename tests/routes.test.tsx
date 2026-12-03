import React from "react";
import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { NavigationProvider, useNavigation } from "../src/providers/NavigationProvider";
afterEach(cleanup);
it("restores a direct vault URL and handles returning to the trails page",()=>{
  history.replaceState(null,"","/vault");
  const {result}=renderHook(useNavigation,{wrapper:({children})=><NavigationProvider enabled>{children}</NavigationProvider>});
  expect(result.current.phoneTab).toBe("vault");
  act(()=>{history.pushState(null,"","/trails");window.dispatchEvent(new PopStateEvent("popstate"));});
  expect(result.current.phoneTab).toBe("trails");
});
it("leaves the quiz URL alone during onboarding",()=>{
  history.replaceState(null,"","/quiz");
  renderHook(useNavigation,{wrapper:({children})=><NavigationProvider enabled={false}>{children}</NavigationProvider>});
  expect(location.pathname).toBe("/quiz");
});

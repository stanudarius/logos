import { expect, it } from "vitest";
import { findTrailForThinker } from "../src/features/trails/findTrailForThinker";

it("resolves full and abbreviated names consistently without matching empty input", () => {
  const trail = findTrailForThinker("  NIETZSCHE ");
  expect(trail?.id).toBe("will-to-power_nietzsche");
  expect(findTrailForThinker("Friedrich Nietzsche")).toBe(trail);
  expect(findTrailForThinker("  ")).toBeUndefined();
  expect(findTrailForThinker("unknown")).toBeUndefined();
});

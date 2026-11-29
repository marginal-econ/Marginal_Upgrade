import { describe, expect, it } from "vitest";

import {
  isOpenRouterFamily,
  resolveOpenRouterModel,
} from "./multi-family-pool.server";

describe("OpenRouter multi-family pool helpers", () => {
  it("identifies openrouter_qwen and openrouter_fast as OpenRouter families", () => {
    expect(isOpenRouterFamily("openrouter_qwen")).toBe(true);
    expect(isOpenRouterFamily("openrouter_fast")).toBe(true);
    expect(isOpenRouterFamily("nvidia_lightning_30b")).toBe(false);
    expect(isOpenRouterFamily("qwen_27b")).toBe(false);
  });

  it("resolves default OpenRouter models for Qwen and fast free routing", () => {
    expect(resolveOpenRouterModel("openrouter_qwen")).toBe("qwen/qwen3-32b");
    expect(resolveOpenRouterModel("openrouter_fast")).toBe("openrouter/free");
  });
});

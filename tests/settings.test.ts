import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../src/shared/defaults";
import { restrictedUrl } from "../src/shared/browser";
import { mergeOptions } from "../src/shared/markdown";

describe("mergeOptions", () => {
  it("uses settings defaults and applies popup overrides", () => {
    const options = mergeOptions(
      { ...DEFAULT_SETTINGS, includeImages: false, defaultMarkdownStyle: "clean" },
      { keepLinks: false, includeImages: true }
    );
    expect(options.includeImages).toBe(true);
    expect(options.keepLinks).toBe(false);
    expect(options.qualityMode).toBe("clean");
    expect(options.stripTrackingLinks).toBe(true);
  });
});

describe("restrictedUrl", () => {
  it("detects browser-internal pages that Chrome extensions cannot convert", () => {
    expect(restrictedUrl("chrome://extensions")).toBe(true);
    expect(restrictedUrl("chrome-extension://abc/popup.html")).toBe(true);
    expect(restrictedUrl("https://example.com/article")).toBe(false);
  });
});

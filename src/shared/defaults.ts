import type { UserSettings } from "./types";

export const DEFAULT_SETTINGS: UserSettings = {
  preserveHeadings: true,
  keepLinks: true,
  includeImages: true,
  removeClutter: true,
  qualityMode: "standard",
  stripTrackingLinks: true,
  codeBlockHandling: "preserve",
  defaultMarkdownStyle: "standard",
  autoConvertOnSave: false,
  autoTagNewPages: false,
  smartCleanup: true,
  deduplicateContent: true,
  filenamePattern: "{{title}} - {{date}}.md",
  outputFolder: "~/Downloads",
  appearance: "light"
};

export const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "igshid",
  "ref"
]);

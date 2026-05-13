export type QualityMode = "standard" | "clean";
export type CodeBlockHandling = "preserve" | "plain";

export interface ConversionOptions {
  preserveHeadings: boolean;
  keepLinks: boolean;
  includeImages: boolean;
  removeClutter: boolean;
  qualityMode: QualityMode;
  stripTrackingLinks: boolean;
  codeBlockHandling: CodeBlockHandling;
}

export interface UserSettings extends ConversionOptions {
  defaultMarkdownStyle: QualityMode;
  autoConvertOnSave: boolean;
  autoTagNewPages: boolean;
  smartCleanup: boolean;
  deduplicateContent: boolean;
  filenamePattern: string;
  outputFolder: string;
  appearance: "light" | "dark" | "system";
}

export interface ExtractedImage {
  src: string;
  alt: string;
}

export interface ExtractedContent {
  title: string;
  description: string;
  author: string;
  publishedDate: string;
  siteName: string;
  sourceUrl: string;
  canonicalUrl: string;
  html: string;
  text: string;
}

export interface ConversionMetrics {
  words: number;
  readingTime: string;
  headings: number;
  images: number;
}

export interface ConversionSession {
  id: string;
  sourceUrl: string;
  canonicalUrl: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  markdown: string;
  htmlSnapshot: string;
  options: ConversionOptions;
  metrics: ConversionMetrics;
  status: "ready" | "converting" | "error";
}

export interface ConvertRequest {
  type: "CONVERT_ACTIVE_TAB";
  options?: Partial<ConversionOptions>;
}

export interface ExtractPageRequest {
  type: "EXTRACT_PAGE";
  options?: Partial<ConversionOptions>;
}

export interface ExtractPageResult {
  content: ExtractedContent;
  markdown: string;
  metrics: ConversionMetrics;
  options: ConversionOptions;
}

export interface SaveRequest {
  type: "DOWNLOAD_MARKDOWN";
  markdown: string;
  title: string;
  sourceUrl?: string;
}

export interface OpenEditorRequest {
  type: "OPEN_EDITOR";
}

export interface OpenSettingsRequest {
  type: "OPEN_SETTINGS";
}

export type ExtensionRequest =
  | ConvertRequest
  | ExtractPageRequest
  | SaveRequest
  | OpenEditorRequest
  | OpenSettingsRequest;

export interface ExtensionResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

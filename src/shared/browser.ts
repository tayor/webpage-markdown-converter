import type { ExtensionRequest, ExtensionResponse } from "./types";

export function sendMessage<T>(request: ExtensionRequest): Promise<ExtensionResponse<T>> {
  return chrome.runtime.sendMessage(request);
}

export function restrictedUrl(url = ""): boolean {
  return /^(chrome|edge|brave|about|chrome-extension):\/\//.test(url);
}

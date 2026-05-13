import { sanitizeFilenamePattern } from "./shared/markdown";
import { getActiveSession, getSettings, saveActiveSession } from "./shared/storage";
import type { ConversionSession, ExtensionRequest, ExtensionResponse, ExtractPageResult } from "./shared/types";

chrome.runtime.onMessage.addListener((request: ExtensionRequest, _sender, sendResponse) => {
  handleMessage(request)
    .then((response) => sendResponse(response))
    .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : "Unexpected extension error." }));
  return true;
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "convert-current-page") {
    await chrome.action.openPopup().catch(() => undefined);
  }
  if (command === "quick-save-page") {
    const response = await convertActiveTab({});
    if (response.ok && response.data) await downloadMarkdown(response.data.markdown, response.data.title, response.data.sourceUrl);
  }
});

async function handleMessage(request: ExtensionRequest): Promise<ExtensionResponse> {
  if (request.type === "CONVERT_ACTIVE_TAB") return convertActiveTab(request.options ?? {});
  if (request.type === "DOWNLOAD_MARKDOWN") return downloadMarkdown(request.markdown, request.title, request.sourceUrl);
  if (request.type === "OPEN_EDITOR") {
    await chrome.tabs.create({ url: chrome.runtime.getURL("editor.html") });
    return { ok: true };
  }
  if (request.type === "OPEN_SETTINGS") {
    await chrome.tabs.create({ url: chrome.runtime.getURL("settings.html") });
    return { ok: true };
  }
  return { ok: false, error: "Unsupported request." };
}

async function convertActiveTab(optionsOverride: object): Promise<ExtensionResponse<ConversionSession>> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return { ok: false, error: "No active tab found." };
  if (/^(chrome|edge|brave|about|chrome-extension):\/\//.test(tab.url)) {
    return { ok: false, error: "Chrome does not allow conversion on this page. Try a normal webpage." };
  }

  const settings = await getSettings();
  const options = { ...settings, ...optionsOverride };

  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["assets/content.js"] });
  } catch (error) {
    return { ok: false, error: `Cannot access this page for conversion. ${formatError(error)}` };
  }

  let extracted: ExtensionResponse<ExtractPageResult>;
  try {
    extracted = await chrome.tabs.sendMessage<unknown, ExtensionResponse<ExtractPageResult>>(tab.id, { type: "EXTRACT_PAGE", options });
  } catch (error) {
    return { ok: false, error: `Content script did not respond. Reload the page and try again. ${formatError(error)}` };
  }

  if (!extracted?.ok || !extracted.data) return { ok: false, error: extracted?.error || "No readable content found." };

  const { content, markdown, metrics } = extracted.data;
  const now = new Date().toISOString();
  const session: ConversionSession = {
    id: crypto.randomUUID(),
    sourceUrl: content.sourceUrl,
    canonicalUrl: content.canonicalUrl,
    title: content.title,
    createdAt: now,
    updatedAt: now,
    markdown,
    htmlSnapshot: content.html,
    options,
    metrics,
    status: "ready"
  };
  await saveActiveSession(session);
  return { ok: true, data: session };
}

async function downloadMarkdown(markdown: string, title: string, sourceUrl?: string): Promise<ExtensionResponse> {
  const settings = await getSettings();
  const filename = sanitizeFilenamePattern(settings.filenamePattern, { title, url: sourceUrl });
  const url = `data:text/markdown;charset=utf-8,${encodeURIComponent(markdown)}`;
  await chrome.downloads.download({ url, filename, saveAs: false, conflictAction: "uniquify" });
  return { ok: true, data: { filename } };
}

export async function getLastSessionForTests(): Promise<ConversionSession | null> {
  return getActiveSession();
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error || "");
}

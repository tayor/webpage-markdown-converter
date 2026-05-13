import "./styles.css";
import { sendMessage } from "./shared/browser";
import { getSettings } from "./shared/storage";
import type { ConversionOptions, ConversionSession, QualityMode } from "./shared/types";

const state: { session: ConversionSession | null; tabUrl: string } = { session: null, tabUrl: "" };

const els = {
  pageTitle: byId("pageTitle"),
  pageUrl: byId("pageUrl"),
  preview: byId("preview"),
  metrics: byId("metrics"),
  status: byId("status"),
  convert: byId("convertButton") as HTMLButtonElement,
  copy: byId("copyButton") as HTMLButtonElement,
  download: byId("downloadButton") as HTMLButtonElement,
  editor: byId("editorButton") as HTMLButtonElement,
  settings: byId("settingsButton") as HTMLButtonElement,
  openTab: byId("openTabButton") as HTMLButtonElement
};

init();

async function init(): Promise<void> {
  const settings = await getSettings().catch(() => null);
  if (settings) {
    setChecked("preserveHeadings", settings.preserveHeadings);
    setChecked("keepLinks", settings.keepLinks);
    setChecked("includeImages", settings.includeImages);
    setChecked("removeClutter", settings.removeClutter);
    setQuality(settings.defaultMarkdownStyle);
  }

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  state.tabUrl = tab?.url || "";
  els.pageTitle.textContent = tab?.title || "No active page";
  els.pageUrl.textContent = tab?.url || "Unavailable";

  els.convert.addEventListener("click", convert);
  els.copy.addEventListener("click", copy);
  els.download.addEventListener("click", download);
  els.editor.addEventListener("click", () => sendMessage({ type: "OPEN_EDITOR" }));
  els.settings.addEventListener("click", () => sendMessage({ type: "OPEN_SETTINGS" }));
  els.openTab.addEventListener("click", () => state.tabUrl && chrome.tabs.create({ url: state.tabUrl }));
  document.querySelectorAll<HTMLInputElement>("input[name='quality']").forEach((input) => {
    input.addEventListener("change", () => {
      document.querySelectorAll(".quality-card").forEach((label) => label.classList.remove("selected"));
      input.closest(".quality-card")?.classList.add("selected");
    });
  });
}

async function convert(): Promise<void> {
  setBusy("Converting...");
  const response = await sendMessage<ConversionSession>({ type: "CONVERT_ACTIVE_TAB", options: readOptions() });
  if (!response.ok || !response.data) {
    els.preview.textContent = response.error || "Conversion failed.";
    els.preview.classList.add("error");
    setStatus("Error");
    return;
  }
  state.session = response.data;
  els.preview.classList.remove("error");
  els.preview.textContent = response.data.markdown.slice(0, 1200);
  els.metrics.textContent = `${response.data.metrics.words} words · ${response.data.metrics.readingTime}`;
  els.copy.disabled = false;
  els.download.disabled = false;
  els.editor.disabled = false;
  setStatus("Ready");
}

async function copy(): Promise<void> {
  if (!state.session) return;
  await navigator.clipboard.writeText(state.session.markdown);
  setStatus("Copied");
}

async function download(): Promise<void> {
  if (!state.session) return;
  const response = await sendMessage({ type: "DOWNLOAD_MARKDOWN", markdown: state.session.markdown, title: state.session.title, sourceUrl: state.session.sourceUrl });
  setStatus(response.ok ? "Downloaded" : response.error || "Download failed");
}

function readOptions(): Partial<ConversionOptions> {
  return {
    preserveHeadings: checked("preserveHeadings"),
    keepLinks: checked("keepLinks"),
    includeImages: checked("includeImages"),
    removeClutter: checked("removeClutter"),
    qualityMode: document.querySelector<HTMLInputElement>("input[name='quality']:checked")?.value as QualityMode
  };
}

function checked(id: string): boolean {
  return (byId(id) as HTMLInputElement).checked;
}

function setChecked(id: string, value: boolean): void {
  (byId(id) as HTMLInputElement).checked = value;
}

function setQuality(value: QualityMode): void {
  const input = document.querySelector<HTMLInputElement>(`input[name='quality'][value='${value}']`);
  if (input) {
    input.checked = true;
    input.dispatchEvent(new Event("change"));
  }
}

function setBusy(message: string): void {
  els.preview.classList.remove("error");
  els.preview.textContent = "Working locally...";
  els.copy.disabled = true;
  els.download.disabled = true;
  els.editor.disabled = true;
  setStatus(message);
}

function setStatus(message: string): void {
  els.status.textContent = message;
}

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

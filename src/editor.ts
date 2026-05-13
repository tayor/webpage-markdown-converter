import "./styles.css";
import { sendMessage } from "./shared/browser";
import { computeMetrics, sanitizeMarkdownHtml } from "./shared/markdown";
import { getActiveSession, updateActiveMarkdown } from "./shared/storage";
import type { ConversionSession } from "./shared/types";

let session: ConversionSession | null = null;
let zoom = 1;

const editor = byId("markdownEditor") as HTMLTextAreaElement;
const sourcePreview = byId("sourcePreview");
const renderedPreview = byId("renderedPreview");
const editorWrap = byId("editorWrap");
const lineNumbers = byId("lineNumbers");

init();

async function init(): Promise<void> {
  session = await getActiveSession();
  if (session) loadSession(session);

  editor.addEventListener("input", () => {
    updateLines();
    updateMetrics(editor.value);
    scheduleAutosave();
  });
  byId("copyButton").addEventListener("click", copy);
  byId("copyButton2").addEventListener("click", copy);
  byId("saveButton").addEventListener("click", download);
  byId("saveButton2").addEventListener("click", download);
  byId("downloadButton").addEventListener("click", download);
  byId("cleanupButton").addEventListener("click", cleanup);
  byId("exportButton").addEventListener("click", download);
  byId("settingsButton").addEventListener("click", () => sendMessage({ type: "OPEN_SETTINGS" }));
  byId("openFolderButton").addEventListener("click", () => setStatus("Browser downloads shelf contains saved files."));
  byId("markdownTab").addEventListener("click", () => showMarkdown(true));
  byId("previewTab").addEventListener("click", () => showMarkdown(false));
  byId("searchInput").addEventListener("input", search);
  byId("zoomIn").addEventListener("click", () => setZoom(zoom + 0.1));
  byId("zoomOut").addEventListener("click", () => setZoom(zoom - 0.1));
  document.querySelectorAll<HTMLButtonElement>("[data-width]").forEach((button) => {
    button.addEventListener("click", () => {
      sourcePreview.style.maxWidth = button.dataset.width || "100%";
      sourcePreview.style.marginInline = "auto";
    });
  });
}

function loadSession(next: ConversionSession): void {
  editor.value = next.markdown;
  sourcePreview.innerHTML = next.htmlSnapshot || "<p>No source preview available.</p>";
  byId("sourceMeta").textContent = new URL(next.sourceUrl).hostname;
  updateLines();
  updateMetrics(next.markdown);
  setStatus("Ready");
}

async function copy(): Promise<void> {
  await navigator.clipboard.writeText(editor.value);
  setStatus("Copied");
}

async function download(): Promise<void> {
  const title = session?.title || "Untitled";
  const sourceUrl = session?.sourceUrl;
  const response = await sendMessage({ type: "DOWNLOAD_MARKDOWN", markdown: editor.value, title, sourceUrl });
  setStatus(response.ok ? "Downloaded" : response.error || "Download failed");
}

function cleanup(): void {
  const seen = new Set<string>();
  editor.value = editor.value
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .split(/\n{2,}/)
    .filter((block) => {
      const key = block.toLowerCase().replace(/\W+/g, " ").trim();
      if (key.length < 40 || !seen.has(key)) {
        seen.add(key);
        return true;
      }
      return false;
    })
    .join("\n\n")
    .trim() + "\n";
  editor.dispatchEvent(new Event("input"));
  setStatus("Cleaned");
}

function showMarkdown(show: boolean): void {
  editorWrap.hidden = !show;
  renderedPreview.hidden = show;
  byId("markdownTab").classList.toggle("active", show);
  byId("previewTab").classList.toggle("active", !show);
  if (!show) renderedPreview.innerHTML = sanitizeMarkdownHtml(editor.value);
}

function search(): void {
  const query = (byId("searchInput") as HTMLInputElement).value;
  if (!query) return;
  const index = editor.value.toLowerCase().indexOf(query.toLowerCase());
  if (index >= 0) {
    editor.focus();
    editor.setSelectionRange(index, index + query.length);
    setStatus("Match found");
  } else {
    setStatus("No match");
  }
}

let saveTimer: number | undefined;
function scheduleAutosave(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(async () => {
    await updateActiveMarkdown(editor.value);
    setStatus("Auto-saved");
  }, 500);
}

function updateLines(): void {
  const count = Math.max(1, editor.value.split("\n").length);
  lineNumbers.textContent = Array.from({ length: count }, (_, index) => `${index + 1}`).join("\n");
}

function updateMetrics(markdown: string): void {
  const metrics = computeMetrics(markdown);
  byId("wordCount").textContent = String(metrics.words);
  byId("readingTime").textContent = metrics.readingTime;
  byId("headingCount").textContent = String(metrics.headings);
  byId("imageCount").textContent = String(metrics.images);
  byId("footerMetrics").textContent = `${metrics.words} words · ${metrics.readingTime} · ${metrics.headings} headings · ${metrics.images} images · Local mode`;
}

function setZoom(value: number): void {
  zoom = Math.min(1.4, Math.max(0.7, value));
  sourcePreview.style.transform = `scale(${zoom})`;
  sourcePreview.style.transformOrigin = "top center";
  byId("zoomValue").textContent = `${Math.round(zoom * 100)}%`;
}

function setStatus(message: string): void {
  byId("status").textContent = message;
}

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

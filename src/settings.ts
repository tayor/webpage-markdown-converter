import "./styles.css";
import { sendMessage } from "./shared/browser";
import { getSettings, saveSettings } from "./shared/storage";
import type { CodeBlockHandling, QualityMode, UserSettings } from "./shared/types";

const toggles = ["autoConvertOnSave", "stripTrackingLinks", "includeImages", "autoTagNewPages", "smartCleanup", "deduplicateContent"] as const;

init();

async function init(): Promise<void> {
  const settings = await getSettings();
  apply(settings);
  document.querySelectorAll("input, select").forEach((input) => input.addEventListener("change", persist));
  byId("filenamePattern").addEventListener("input", persist);
  byId("outputFolder").addEventListener("input", persist);
  byId("openPanel").addEventListener("click", () => chrome.action.openPopup?.());
  byId("convertPage").addEventListener("click", () => sendMessage({ type: "CONVERT_ACTIVE_TAB" }).then((response) => setStatus(response.ok ? "Converted current page" : response.error || "Conversion failed")));
  byId("showShortcuts").addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));
}

function apply(settings: UserSettings): void {
  (byId("defaultMarkdownStyle") as HTMLSelectElement).value = settings.defaultMarkdownStyle;
  (byId("exportStyle") as HTMLSelectElement).value = settings.defaultMarkdownStyle;
  (byId("codeBlockHandling") as HTMLSelectElement).value = settings.codeBlockHandling;
  (byId("filenamePattern") as HTMLInputElement).value = settings.filenamePattern;
  (byId("outputFolder") as HTMLInputElement).value = settings.outputFolder;
  (byId("appearanceSelect") as HTMLSelectElement).value = settings.appearance;
  toggles.forEach((key) => ((byId(key) as HTMLInputElement).checked = settings[key]));
}

let timer: number | undefined;
function persist(): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(async () => {
    const style = (byId("defaultMarkdownStyle") as HTMLSelectElement).value as QualityMode;
    const patch: Partial<UserSettings> = {
      defaultMarkdownStyle: style,
      qualityMode: style,
      codeBlockHandling: (byId("codeBlockHandling") as HTMLSelectElement).value as CodeBlockHandling,
      filenamePattern: (byId("filenamePattern") as HTMLInputElement).value,
      outputFolder: (byId("outputFolder") as HTMLInputElement).value,
      appearance: (byId("appearanceSelect") as HTMLSelectElement).value as UserSettings["appearance"]
    };
    toggles.forEach((key) => {
      patch[key] = (byId(key) as HTMLInputElement).checked;
    });
    await saveSettings(patch);
    setStatus("Saved");
  }, 180);
}

function setStatus(message: string): void {
  byId("saveStatus").textContent = message;
}

function byId(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

import { DEFAULT_SETTINGS } from "./defaults";
import type { ConversionSession, UserSettings } from "./types";

const SETTINGS_KEY = "webpageMarkdownConverter.settings";
const SESSION_KEY = "webpageMarkdownConverter.activeSession";
const LEGACY_SETTINGS_KEY = "siteToMarkdown.settings";
const LEGACY_SESSION_KEY = "siteToMarkdown.activeSession";

export async function getSettings(): Promise<UserSettings> {
  const result = await chrome.storage.local.get([SETTINGS_KEY, LEGACY_SETTINGS_KEY]);
  const settings = result[SETTINGS_KEY] ?? result[LEGACY_SETTINGS_KEY] ?? {};
  if (!result[SETTINGS_KEY] && result[LEGACY_SETTINGS_KEY]) {
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  }
  return { ...DEFAULT_SETTINGS, ...settings };
}

export async function saveSettings(settings: Partial<UserSettings>): Promise<UserSettings> {
  const next = { ...(await getSettings()), ...settings };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

export async function getActiveSession(): Promise<ConversionSession | null> {
  const result = await chrome.storage.local.get([SESSION_KEY, LEGACY_SESSION_KEY]);
  const session = result[SESSION_KEY] ?? result[LEGACY_SESSION_KEY] ?? null;
  if (!result[SESSION_KEY] && result[LEGACY_SESSION_KEY]) {
    await chrome.storage.local.set({ [SESSION_KEY]: session });
  }
  return session;
}

export async function saveActiveSession(session: ConversionSession): Promise<void> {
  await chrome.storage.local.set({ [SESSION_KEY]: session });
}

export async function updateActiveMarkdown(markdown: string): Promise<ConversionSession | null> {
  const session = await getActiveSession();
  if (!session) return null;
  const next = { ...session, markdown, updatedAt: new Date().toISOString() };
  await saveActiveSession(next);
  return next;
}

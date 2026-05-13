# Webpage Markdown Converter

Webpage Markdown Converter is a local-first Chrome Manifest V3 extension for converting the active tab into clean Markdown. It provides a popup converter, a full-page Markdown editor, configurable conversion defaults, local copy/download actions, keyboard shortcuts, and a packaged release artifact.

Public pages:

- Homepage: https://tayor.github.io/webpage-markdown-converter/
- Privacy policy: https://tayor.github.io/webpage-markdown-converter/privacy.html

## Features

- Convert the current webpage to Markdown from the extension popup.
- Preserve headings, links, images, tables, lists, blockquotes, and fenced code blocks.
- Remove common page clutter such as navigation, ads, cookie banners, modals, and newsletter blocks.
- Strip common tracking parameters from links.
- Choose standard or clean output modes.
- Copy Markdown to the clipboard or download it as a `.md` file.
- Open a full editor with source preview, rendered preview, search, cleanup, line numbers, metrics, zoom, and autosave.
- Configure default output style, filename pattern, code block handling, image inclusion, appearance, and cleanup behavior.
- Use keyboard commands for conversion and quick save.

## Repository Layout

```text
src/
  background.ts        Extension service worker and Chrome message handlers
  content.ts           Page extraction content script
  popup.ts/html        Popup conversion UI
  editor.ts/html       Full-page Markdown editor
  settings.ts/html     Extension settings page
  shared/              Browser, storage, defaults, types, and Markdown conversion helpers
  icons/               Extension icon assets
scripts/
  copy-static.mjs      Copies manifest, HTML, and icons into dist after Vite builds JS/CSS
  package-extension.mjs
  verify-build.mjs
tests/
  markdown.test.ts
  settings.test.ts
site/                  GitHub Pages landing page and public privacy policy
dist/                  Built unpacked extension
release/               Packaged extension ZIP
```

## Requirements

- Node.js 20 or newer is recommended.
- Chrome or another Chromium browser with Manifest V3 extension support.

## Development

Install dependencies:

```bash
npm install
```

Run the Vite development server:

```bash
npm run dev
```

For normal extension testing, build the unpacked extension instead:

```bash
npm run build
```

## Load in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions`.
3. Enable **Developer mode**.
4. Select **Load unpacked**.
5. Choose the `dist/` directory from this repo.

Chrome blocks extensions from injecting scripts into browser-internal pages such as `chrome://`, `edge://`, `about://`, and extension pages. Test conversion on a normal webpage.

## Scripts

```bash
npm run dev           # Start Vite on 127.0.0.1
npm run typecheck     # Run TypeScript without emitting files
npm run lint          # Alias for typecheck
npm run test          # Run Vitest tests
npm run build         # Build dist/ and copy static extension files
npm run package       # Build and create the release ZIP
npm run verify:build  # Verify required built extension files exist
npm run verify        # Typecheck, test, package, and verify the build
```

## Packaging

Create a Chrome Web Store-ready ZIP:

```bash
npm run package
```

The package is written to:

```text
release/webpage-markdown-converter-extension.zip
```

## Keyboard Shortcuts

The extension registers these default commands:

- `Ctrl+Shift+M` / `Command+Shift+M`: open the popup for current-page conversion.
- `Ctrl+Shift+S` / `Command+Shift+S`: quick save the active page as Markdown.

Chrome may reserve or override shortcuts. Manage them at `chrome://extensions/shortcuts`.

## Settings

The options page supports:

- Default Markdown style: `standard` or `clean`.
- Code block handling: preserve language hints or output plain fences.
- Filename pattern tokens: `{{title}}`, `{{date}}`, `{{domain}}`, `{{slug}}`, and `{{author}}`.
- Output folder label, appearance, image inclusion, tracking-link stripping, smart cleanup, and deduplication defaults.

Settings and the latest conversion session are stored in `chrome.storage.local`.

## Permissions

The extension uses:

- `activeTab`: access only the current tab when the user invokes conversion.
- `scripting`: inject the content script into the active page for extraction.
- `storage`: store settings and the latest local conversion session.
- `downloads`: save Markdown files through the browser download manager.

No broad host permissions are requested.

## Privacy

Conversion runs locally in the browser. The extension does not require an account, does not call external APIs, and does not send page content to a remote service. Downloaded Markdown is saved through Chrome's local downloads flow.

The public privacy policy for Chrome Web Store submission is hosted at:

```text
https://tayor.github.io/webpage-markdown-converter/privacy.html
```

## Known Limits

- Direct Chrome Web Store submission is not automated in this repo.
- PDF conversion, cloud sync, and bundled local image asset-folder export are not included.
- Complex single-page apps, authenticated dashboards, infinite-scroll feeds, and pages that render content lazily may produce partial Markdown depending on the DOM available at conversion time.
- Browser-restricted pages cannot be converted because Chrome blocks script injection there.

<div align="center">
  <img src="./public/linkshelf-logo.png" alt="LinkShelf Logo" width="420" />

  <h3>A calm, local-first personal knowledge and link organizer for Chrome.</h3>

  <p>
    Save webpages with personal context notes, organize into collections and tags, catch duplicate URLs automatically, search from Chrome’s address bar, and check link health—100% locally with zero accounts or external APIs.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Manifest-V3-1B4332?style=flat-square" alt="Manifest V3" />
    <img src="https://img.shields.io/badge/Local--First-Private-245540?style=flat-square" alt="Local-First" />
    <img src="https://img.shields.io/badge/React-19-1C1F1D?style=flat-square" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-1C1F1D?style=flat-square" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Tailwind-v4-1C1F1D?style=flat-square" alt="Tailwind CSS v4" />
  </p>
</div>

---

## Preview

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/popup-save.png" alt="LinkShelf Popup Save Composer" width="360" />
      <br />
      <sub><strong>Instant Save Composer</strong> — title, personal note, collection, star &amp; tags</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/popup.png" alt="LinkShelf Popup Shelf Feed" width="360" />
      <br />
      <sub><strong>Compact Shelf Feed</strong> — search notes/tags, favourites &amp; collections</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/library.png" alt="LinkShelf Full Library" width="100%" />
      <br />
      <sub><strong>Full Library &amp; Collections</strong> — rich filtering, tags &amp; editing</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/link-health.png" alt="LinkShelf Link Health Checker" width="100%" />
      <br />
      <sub><strong>Link Health Checker</strong> — local HEAD/GET status checks</sub>
    </td>
  </tr>
</table>

---

## Download & Install via GitHub Releases (3 Steps)

No Chrome Web Store account or paid developer fee needed—install LinkShelf directly in Chrome in under 30 seconds:

1. **Download the release `.zip`**: Go to the [**Releases**](../../releases) page of this repository and download the latest `linkshelf-v*.zip` file, then **extract/unzip** it into a folder on your computer.
2. **Enable Developer Mode in Chrome**: Open `chrome://extensions` in Google Chrome and toggle **Developer mode** **ON** (top-right corner).
3. **Load & Pin LinkShelf**: Click **Load unpacked**, select the extracted folder (containing `manifest.json`), then click Chrome’s **Extensions** puzzle icon and **Pin** **LinkShelf** to your toolbar.

---

## Why LinkShelf?

Browser bookmarks tell you *where* a page is, not **why you saved it**. Over time, bookmark bars accumulate forgotten links, duplicates with tracking parameters (`?utm_source=...`), and dead 404 pages.

**LinkShelf** turns Chrome into a fast, private knowledge shelf built around **intent and recall**:

- **Remember why you saved it** — Attach personal notes to every link, or highlight text on any webpage and right-click to capture quotes automatically.
- **Stop saving duplicates** — Canonicalizes URLs (stripping `utm_*`, `fbclid`, `gclid`, trailing slashes, and `www.`) and alerts you immediately in the popup if a page is already on your shelf.
- **Organize beyond single folders** — Group links into color-coded **Collections**, assign multiple `#tags` with autocomplete, and star **Favourites**.
- **Search anywhere in Chrome** — Filter across titles, URLs, domains, personal notes, and tags inside the popup, the full Library tab, or straight from Chrome’s address bar.
- **Keep your shelf healthy** — Audit saved links for broken (`404`/`5xx`/timeout) or restricted (`401`/`403`/`429`) pages without leaving the browser.
- **Own your data** — Stored 100% locally in `chrome.storage.local` with one-click Chrome Bookmarks import and portable `.json` / Netscape Bookmarks `.html` backup.

---

## Features

| Area | Capabilities |
| :--- | :--- |
| **Instant Capture** | Compact extension popup for active tabs or manual URLs, right-click **Save page to LinkShelf** (with selected-text quote capture), right-click **Save link to LinkShelf**, and `Alt+Shift+S` quick-save. |
| **Saved-Tab Awareness** | Displays a forest-green `✓` badge on the toolbar icon whenever the active tab is already saved, and lets you edit existing notes inline instead of creating duplicates. |
| **Organization** | Custom color-coded collections, `Unsorted` inbox, multi-tag `#tag` chips with autocomplete, favourites, and accidental-delete **Undo** toast. |
| **Search & Omnibox** | Ranked full-text search across titles, URLs, domains, notes, and tags (`⌘K` / `Ctrl+K`), plus Chrome address-bar search using the `shelf` keyword. |
| **Duplicate Inspector** | Finds matching normalized URLs across your shelf and merges their notes, tags, and favourite status in one click. |
| **Link Health Checker** | Concurrent `HEAD` checks with automatic `GET` fallback and cancellation—distinguishing `Live`, `Broken`, `Restricted`, and `Skipped` URLs. |
| **Import & Export** | One-click import directly from Chrome Bookmarks (`chrome.bookmarks`), plus `.json` and standard Netscape Bookmarks `.html` import/export. |

---

## Keyboard Shortcuts & Address Bar Search

| Action | Shortcut / Trigger |
| :--- | :--- |
| **Open LinkShelf popup** | `Ctrl+Shift+L` (`Command+Shift+L` on macOS) |
| **Quick-save active tab** | `Alt+Shift+S` |
| **Focus search inside LinkShelf** | `Ctrl+K` (`Command+K` on macOS) |
| **Save link from popup note field** | `Ctrl+Enter` (`Command+Enter` on macOS) |
| **Search from Chrome’s top URL bar** | Type `shelf` → press `Tab` → type title, note, or `#tag` |

---

## Tech Stack & Design

- **Platform**: Chrome Extension Manifest V3 (`service_worker` module, `chrome.storage.local`, `chrome.contextMenus`, `chrome.omnibox`, `chrome.bookmarks`, `chrome.notifications`, `chrome.tabs`)
- **UI**: React 19, TypeScript, Tailwind CSS v4, Radix UI primitives (`shadcn/ui` pattern), Lucide icons, Motion animations (`reducedMotion="user"`)
- **Typography & Palette**: Bundled offline `Instrument Serif`, `Inter`, and `JetBrains Mono` in a forest-green (`#1B4332`), warm off-white (`#F7F6F2`), and charcoal (`#1C1F1D`) palette
- **Build & Test**: Vite 7, Rollup WASM, Vitest, Playwright (real-Chrome E2E verification)

---

## Project Structure

```text
LinkShelf/
├── docs/screenshots/            # Extension screenshots for documentation
├── public/
│   ├── manifest.json            # Chrome MV3 manifest (popup, options tab, omnibox, permissions)
│   ├── linkshelf-logo.png       # Official cropped brand wordmark
│   ├── linkshelf-mark.png       # Transparent shelf-and-link emblem
│   └── icons/                   # 16, 32, 48, 128px PNG extension icons
├── src/
│   ├── background/index.ts      # MV3 service worker (context menus, badge, commands, omnibox)
│   ├── popup/PopupApp.tsx       # Compact extension popup UI
│   ├── options/OptionsApp.tsx   # Internal Library, Collections, Health Checker, Import/Export & Settings
│   ├── components/              # Shared domain components + shadcn/ui Radix primitives
│   ├── hooks/useLinkShelf.ts    # Reactive storage hook synced via chrome.storage.onChanged
│   ├── lib/
│   │   ├── storage.ts           # Serialized local storage CRUD & import/merge engine
│   │   ├── url.ts               # URL normalization, domain extraction & favicon helper
│   │   ├── search.ts            # Multi-field ranked search, filtering & duplicate grouping
│   │   ├── importExport.ts      # JSON, Netscape HTML & Chrome Bookmarks tree parsers
│   │   ├── linkChecker.ts       # Concurrent HEAD/GET link health scanner
│   │   └── __tests__/           # Vitest unit test suite
│   ├── types/linkshelf.ts       # Core TypeScript data models & defaults
│   └── styles/globals.css       # Design tokens & bundled @fontsource fonts
├── scripts/package-cws.mjs      # Release .zip packager & manifest validator
├── popup.html                   # Extension popup entry
└── options.html                 # Internal Library & Settings tab entry
```

---

## Building from Source

### Prerequisites

- Node.js `20+`
- Google Chrome

### Install, Test & Build

```bash
npm install
npm test
npm run build
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select the generated `dist/` folder.

### Create a Release `.zip`

```bash
npm run package
```

Validates `manifest.json` and packages `dist/` into `release/linkshelf-v1.0.0.zip` ready for GitHub Releases (or Chrome Web Store).

---

<p align="center">
  Built with ♥ &amp; lots of coffee by <a href="#">Kunj Sampat</a>
</p>

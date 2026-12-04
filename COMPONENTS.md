# Code Architecture & Component Breakdown

This document provides a technical analysis of the visual DOM hierarchy in [`index.html`](index.html), styling in [`css/styles.css`](css/styles.css), and modular ES5 namespace architecture (`window.LegacyChat`) across [`js/`](js/).

---

## 1. UI & DOM Architecture Hierarchy

LegacyChat renders three view states (`#unlock-screen`, `#setup-screen`, and `#chat-screen`), alongside slide-over drawer panels and modal dialogs:

```text
index.html
├── <head> (Meta tags, Apple PWA WebApp icons, CSS stylesheet)
└── <body>
    ├── #unlock-screen (Passcode Decryption Screen when Vault is Active)
    ├── #setup-screen (Configuration Screen)
    │   └── .setup-card
    │       ├── h1 / p (Header & Description)
    │       ├── #group-api-key & .security-options (API Key, Remember Toggle, Passcode Vault, Forget Key)
    │       ├── #group-model & #group-custom-model (Model Filter, Dropdown, Custom Model Slug)
    │       ├── #group-persona (Persona Selector & Custom System Prompt Input)
    │       ├── #group-theme & #group-text-size (Light/Dark Theme & Text Size Scaling)
    │       ├── #group-temp, #group-tokens, #group-context (Advanced Temperature, Max Tokens & Context Window)
    │       └── #start-btn ("Start Chatting" Action Button)
    │
    ├── #chat-screen (Active Chat Environment)
    │   └── .chat-container
    │       ├── .nav-bar (Glassmorphic Header with Standalone Status-Bar Inset)
    │       │   ├── #open-history-btn (Open History Drawer Button)
    │       │   ├── .nav-title (App Title, Model Badge, Token Counter)
    │       │   └── .nav-right (#lock-app-btn, #clear-chat-btn, #new-chat-btn)
    │       ├── #scroll-bottom-btn (Floating SVG Chevron Scroll Button)
    │       ├── .messages-wrap#messages (Scrollable Message Viewport with Delegated Click Handler)
    │       │   ├── .empty-state#empty-state (Landing Prompt View)
    │       │   └── .msg-row (Dynamic Message Rows with slideInUp Animation)
    │       │       └── .bubble (User gradient bubble / AI white-dark bubble)
    │       │           ├── Collapsible .think-block / Markdown HTML / CSS-Highlighted Code Blocks
    │       │           └── .bubble-actions (Copy, Edit, Regenerate, Delete Buttons)
    │       └── .input-bar (Glassmorphic Footer Bar)
    │           ├── .attach-btn & #image-upload (File Selector Input)
    │           ├── .input-wrap
    │           │   └── .input-col
    │           │       ├── #image-preview-wrap (Base64 Image Thumbnail Preview)
    │           │       ├── #user-input (Auto-resizing Textarea)
    │           │       └── #char-counter (Surfaces when prompt > 500 chars)
    │           ├── #stop-btn (Abort Generation XHR Button)
    │           └── #send-btn (Submit Prompt Button)
    │
    ├── #confirm-overlay (Single Thread Clear Confirmation Modal)
    ├── #confirm-all-overlay (Clear All History Confirmation Modal)
    ├── #sheet-overlay (Unified iOS 9 Select & Copy, JSON/Markdown Export & Paste-Import Modal)
    ├── #history-overlay (Drawer Backdrop Overlay)
    └── #history-drawer (Slide-Over Navigation Drawer)
        ├── .drawer-header (Title & Close Button)
        ├── #history-search (Debounced Chat Search Input)
        ├── #history-list (Dynamic Saved Threads List with Pin, Rename & Delete Controls)
        └── .drawer-footer (Export, Import, Clear All, and Settings Buttons)
```

---

## 2. Modular ES5 Namespace (`window.LegacyChat`)

All scripts execute inside `'use strict';` ES5 IIFEs attached to `window.LegacyChat` (loaded sequentially before `</body>`) so credentials and internal state never pollute `window`:

| File | Namespace | Responsibility |
|---|---|---|
| [`js/crypto.js`](js/crypto.js) | `LegacyChat.crypto` | Pure-ES5 `SHA-256`, `HMAC-SHA256`, `PBKDF2-HMAC-SHA256`, CTR-HMAC encryption, and constant-time MAC verification. |
| [`js/sanitizer.js`](js/sanitizer.js) | `LegacyChat.sanitizer` | `escapeHTML()`, `isSafeLinkUrl()`, `isSafeImageDataUrl()`, `getSafeReferer()`, inert-DOM allowlist `sanitizeHTML()`, and `sanitizeImportedHistory()`. |
| [`js/markdown.js`](js/markdown.js) | `LegacyChat.markdown` | Single-pass CSS-class `highlightCode()`, `formatMarkdown()`, `applyInlineFormatting()`, `parseMarkdownTable()`, and `cleanAIResponse()`. |
| [`js/storage.js`](js/storage.js) | `LegacyChat.storage` | `STORAGE_KEYS`, `migrateLegacyStorageKeys()`, **private `activeApiKey` closure** (`applyAuthHeader()`, `saveKeyWithPolicy()`, `unlockVault()`, `forgetAllKeys()`), model cache, and chat/draft persistence. |
| [`js/api.js`](js/api.js) | `LegacyChat.api` | OpenRouter XHR SSE `streamCompletion()`, `abortStream()`, `generateTitle()`, and `fetchModelCatalog()`. |
| [`js/app.js`](js/app.js) | `LegacyChat.app` | Screen navigation, adaptive dirty-flag A5 streaming renderer, low-RAM camera resizer, iOS 9 Copy/Backup/Import sheet modal, Pin/Rename/Clear actions, and idempotent `bindUIEvents()`. |

---

## 3. Module-by-Module Function Reference

### A. `LegacyChat.crypto` ([`js/crypto.js`](js/crypto.js))
- **`sha256(msgBytes)` / `hmacSha256(keyBytes, msgBytes)` / `pbkdf2HmacSha256(passStr, saltBytes, iterations, dkLen)`**: Pure-ES5 FIPS 180-4 / RFC 2104 / RFC 2898 cryptographic primitives.
- **`encryptApiKey(plainKey, passcode)` / `decryptApiKey(payload, passcode)`**: Generates 16-byte CSPRNG salt and IV via `window.crypto.getRandomValues`, derives domain-separated encryption and MAC keys (`10,000` PBKDF2 iterations), encrypts via HMAC-SHA256 counter-mode stream, and verifies tags in constant time (`constantTimeEqual()`).

---

### B. `LegacyChat.sanitizer` ([`js/sanitizer.js`](js/sanitizer.js))
- **`sanitizeHTML(htmlString)`**: Parses untrusted HTML inside an inert `document.implementation.createHTMLDocument('')` and strips non-allowlisted tags (`<script>`, `<svg>`, `<iframe>`, `<style>`, `<math>`, `<base>`), all `on*` handlers, and inline `style` attributes.
- **`isSafeLinkUrl(url)` / `isSafeImageDataUrl(url)` / `getSafeReferer()`**: Enforces `https:` / `http:` / `mailto:` link schemes (forcing `rel="noopener noreferrer"`), restricts images to safe Base64 image URIs or `CLEARED_IMAGE_SVG`, and trims `HTTP-Referer` to origin-only.
- **`sanitizeImportedChat(rawChat)` / `sanitizeImportedHistory(parsed)`**: Validates imported JSON backups, stripping injected `role: "system"` entries and remote image URLs.

---

### C. `LegacyChat.markdown` ([`js/markdown.js`](js/markdown.js))
- **`formatMarkdown(text, thinkOpen)`**: Parses collapsible `<think>...</think>` reasoning drawers, fenced code blocks (including streaming unclosed fences), headings (`h1`-`h6`), blockquotes, horizontal rules, GFM tables (`parseMarkdownTable()`), ordered/unordered lists, and safe inline formatting (`applyInlineFormatting()`).
- **`highlightCode(rawCode)`**: Single-pass ES5 tokenizer emitting theme-aware CSS classes (`.hl-kw`, `.hl-bool`, `.hl-str`, `.hl-num`, `.hl-cmt`) with zero inline `style` attributes.
- **`cleanAIResponse(text)`**: Normalizes provider responses occasionally wrapped in JSON text arrays/objects.

---

### D. `LegacyChat.storage` ([`js/storage.js`](js/storage.js))
- **Private API Key Closure**: Holds `activeApiKey` privately (never assigned to `window.API_KEY`) and exposes `hasActiveKey()`, `applyAuthHeader(xhr)`, `saveKeyWithPolicy(plainKey, remember, usePin, passcode)`, `unlockVault(passcode)`, `clearActiveKey()`, and `forgetAllKeys()`.
- **`migrateLegacyStorageKeys()`**: One-time startup migration from legacy unprefixed keys (`api_key`, `chats`, `draft_*`) to namespaced `legacychat_*` keys.
- **`loadChats()` / `saveChats(chats, currentChatId)` / `debouncedSaveChats(...)` / `pruneStaleDrafts(...)`**: Manages 5MB quota-safe persistence (replacing background thread images with `CLEARED_IMAGE_SVG`) and sorts pinned threads first (`sortChats()`).
- **`loadCachedModels()` / `saveCachedModels(fetchedModels)`**: Caches fetched OpenRouter catalogs while preserving curated free presets.

---

### E. `LegacyChat.api` ([`js/api.js`](js/api.js))
- **`streamCompletion(options, onChunk, onTokens, onDone)`**: Sends streaming POST requests to OpenRouter `/api/v1/chat/completions` via `XMLHttpRequest` (`readyState === 3/4`), applying `storage.applyAuthHeader(xhr)`, slicing history to `options.contextLimit`, capturing `delta.reasoning` / `delta.reasoning_content`, flushing trailing buffers at EOF, and surfacing mid-stream `data.error` messages.
- **`abortStream()` / `generateTitle(model, userText, callback)` / `fetchModelCatalog(callback)`**: Aborts active requests cleanly, generates concise 3-word titles for new threads, and refreshes the OpenRouter model list.

---

### F. `LegacyChat.app` ([`js/app.js`](js/app.js))
- **Lifecycle & Security UI**: `init()`, `bindUIEvents()` (idempotent listener registration + `#messages` click delegation for `.code-copy-btn` and `.think-toggle`), `detectStandaloneMode()`, `applyBodyClasses()`, `toggleTheme()`, `setTextSize()`, `startChat()`, `showSettings()`, `lockApp()`, `attemptUnlock()`, and `forgetSavedKey()`.
- **Streaming & Messaging**: `sendMessage()`, `runGeneration()` (dirty-flag adaptive `60ms`/`120ms`/`200ms` renderer + `userScrolledUp` smart scroll lock), `stopGeneration()`, `appendBubble()`, `appendBubbleActions()`, `buildEmptyStateElement()` (renders the 51KB `apple-touch-icon.png` with SVG fallback), `editMessage()`, `regenerateMessage()`, `deleteSingleMessage()`, and `clearChat()`.
- **Low-RAM Vision**: `handleImageUpload(event)` validates MIME/15MB limits, loads via `URL.createObjectURL`, scales to max `800x800` JPEG (0.6 quality), revokes the object URL immediately, and zeroes `<canvas>` dimensions to free 512MB iPad Mini RAM.
- **iOS 9.3.6 Clipboard & Backup Sheet**: `safeCopyText()`, `openCopySheet()`, `openExportSheet()` (All Chats JSON + Current Chat Markdown), `openImportSheet()` (Paste JSON + file picker), `togglePinChat()`, and `renameChat()`.

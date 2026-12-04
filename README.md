<div align="center">

<img src="logo.png" alt="LegacyChat — AI for Vintage Devices" width="220" height="220" style="border-radius: 32px; -webkit-box-shadow: 0 10px 30px rgba(0,0,0,0.16); box-shadow: 0 10px 30px rgba(0,0,0,0.16); margin-bottom: 12px;" />

# LegacyChat

**AI for Vintage Devices — a zero-dependency, strict-ES5 OpenRouter client crafted for legacy WebKit browsers and retro hardware.**

Engineered and verified for **iPad Mini 1st Gen (Apple A5, 512MB RAM, iOS 9.3.6 Safari)**, older Mobile Safari, and classic web engines — with zero build tools, zero npm dependencies, and strict `script-src 'self'` Content Security Policy.

<p align="center">
  <a href="https://developer.mozilla.org/en-US/docs/Web/JavaScript"><img src="https://img.shields.io/badge/JavaScript-Strict_ES5-f7df1e?style=for-the-badge&logo=javascript&logoColor=black" alt="Strict ES5" /></a>
  <a href="https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP"><img src="https://img.shields.io/badge/CSP-script--src_'self'-16a34a?style=for-the-badge" alt="Strict CSP" /></a>
  <a href="https://developer.mozilla.org/en-US/docs/Web/HTML"><img src="https://img.shields.io/badge/Architecture-Zero_Build_Static-E34F26?style=for-the-badge&logo=html5&logoColor=white" alt="Zero Build Static" /></a>
  <a href="https://developer.mozilla.org/en-US/docs/Web/CSS"><img src="https://img.shields.io/badge/Target-iOS_9.3.6_WebKit-1572B6?style=for-the-badge&logo=safari&logoColor=white" alt="iOS 9.3.6 WebKit" /></a>
  <a href="https://openrouter.ai/"><img src="https://img.shields.io/badge/AI-OpenRouter_API-6366f1?style=for-the-badge&logo=openrouter&logoColor=white" alt="OpenRouter API" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-2563eb?style=for-the-badge" alt="MIT License" /></a>
  <a href="https://vercel.com/"><img src="https://img.shields.io/badge/Deploy-Vercel_Ready-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel Ready" /></a>
</p>

<p align="center">
  <a href="#overview">Overview</a> &bull;
  <a href="#the-ios-936-engineering-matrix">iOS 9.3.6 Matrix</a> &bull;
  <a href="#security-architecture">Security</a> &bull;
  <a href="#key-features">Features</a> &bull;
  <a href="#quick-start">Quick Start</a> &bull;
  <a href="#architecture">Architecture</a> &bull;
  <a href="#configuration--storage">Configuration</a> &bull;
  <a href="#screenshots">Screenshots</a> &bull;
  <a href="#troubleshooting--faq">FAQ</a> &bull;
  <a href="#documentation-hub">Docs</a>
</p>

---

<img src="Screenshots/Chat.png" alt="LegacyChat Interface on iPad Mini" width="100%" style="max-width: 840px; border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,0.16);" />

</div>

---

## Overview

Modern AI chat interfaces assume `fetch()`, `ReadableStream`, ES2020+ syntax, CSS Grid, `crypto.subtle`, and multi-gigabyte memory budgets — leaving millions of capable vintage tablets like the **iPad Mini 1st Generation (Apple A5 dual-core 1.0 GHz, 512MB RAM, iOS 9.3.6)** stuck on blank screens.

**LegacyChat brings modern LLMs back to vintage hardware — cleanly and securely.**

Built as a **zero-dependency, zero-bundler static web app** ([`index.html`](index.html), [`css/styles.css`](css/styles.css), and 6 `'use strict';` ES5 modules under [`js/`](js/)), LegacyChat delivers live token-by-token SSE streaming, collapsible reasoning (`<think>`) drawers, Markdown with safe syntax highlighting, low-RAM camera vision attachments, optional PBKDF2 passcode key encryption, and iOS 9-native backup/copy workflows — with no Node.js runtime, no Webpack/Vite/Babel, and no proxy backend.

> [!IMPORTANT]
> **Zero-Build Modular ES5 + Strict `script-src 'self'` CSP**  
> All scripts are plain ES5 IIFEs loaded sequentially via classic `<script src="js/...">` tags before `</body>`. Separating scripts from [`index.html`](index.html) removes `'unsafe-inline'` from `script-src` — unlocking native CSP Level 1 XSS enforcement on Safari 9.3.6 while remaining 100% static-hostable.

---

## The iOS 9.3.6 Engineering Matrix

Every modern browser assumption is bridged to verified iOS 9.3.6 WebKit standards:

| Modern Web Expectation | Safari 9.3.6 Status | LegacyChat v2.0.0 Solution |
|---|---|---|
| `fetch()` & `ReadableStream` | Unsupported | `XMLHttpRequest` SSE buffer on `readyState === 3/4` with EOF flush |
| `const`, `let`, `() => {}`, ES Modules | Unsupported | Strict ES5 (`var`, `function`, `'use strict';` IIFEs) validated by `acorn --ecma5` |
| `document.execCommand('copy')` | Unsupported (added iOS 10) | Automatic **Select & Copy** modal triggering iOS 9's native Copy callout |
| `<a download>` & Files App | Unsupported (iOS 13 / iOS 11) | Unified **Backup & Export / Paste-Import** sheet modal (JSON & Markdown) |
| `crypto.subtle` (HTTP / iOS 9 quirks) | Unavailable on LAN HTTP | Pure-ES5 `PBKDF2-HMAC-SHA256` + CTR-HMAC + Encrypt-then-MAC (`getRandomValues`) |
| CSP Level 2 Script Hashes | Unsupported (added Safari 10) | External ES5 scripts enabling strict CSP 1.0 `script-src 'self'` |
| CSS Grid, `gap`, `var(--*)` | Unsupported | `-webkit-box` / `-webkit-flex`, adjacent sibling margins, body theme classes |
| High-Frequency Stream Repaints | Pegs Apple A5 CPU | Dirty-flag adaptive renderer (`60ms` / `120ms` / `200ms`) + smart scroll lock |
| Multi-MB Camera `FileReader` Base64 | 512MB RAM Jetsam crashes | `URL.createObjectURL` + immediate revocation + explicit `<canvas>` zeroing |
| Standalone PWA Status Bar Overlap | Covers top 20px of UI | `navigator.standalone` detection applying `body.standalone-mode` insets |

---

## Security Architecture

LegacyChat is built with defense-in-depth for client-only browser apps, including shared vintage family tablets:

1. **Strict `script-src 'self'` Content Security Policy**:
   - Enforced in both [`index.html`](index.html) and [`vercel.json`](vercel.json) with zero `'unsafe-inline'` in `script-src`, zero inline `<script>` / `<style>` blocks, zero `on*=` attributes, and zero inline `style=` attributes.
   - Restricts outbound connections exclusively to `https://openrouter.ai` (`connect-src https://openrouter.ai`), blocks remote image tracking pixels (`img-src 'self' data: blob:`), and adds `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `COOP`, and `CORP` via [`vercel.json`](vercel.json).
2. **Private API Key Closure & Passcode Vault**:
   - The active OpenRouter API key lives inside a private closure in [`js/storage.js`](js/storage.js) — `window.API_KEY` is never defined globally, and Settings keeps active credentials concealed unless explicitly replaced.
   - **Session-Only Mode**: Uncheck *Remember API key on this device* to keep keys strictly in volatile tab memory (`sessionStorage`).
   - **Passcode Encryption**: Encrypt stored keys at rest using pure-ES5 **PBKDF2-HMAC-SHA256 (10,000 iterations) + Counter-Mode HMAC-SHA256 + constant-time Encrypt-then-MAC** ([`js/crypto.js`](js/crypto.js)), complete with an `#unlock-screen` gate, navbar **Lock** button, and one-tap **Forget Saved Key**.
3. **Inert-DOM Allowlist HTML Sanitizer & Import Guard**:
   - [`js/sanitizer.js`](js/sanitizer.js) parses rendered HTML inside an inert `document.implementation.createHTMLDocument('')` and walks the tree against strict tag, attribute, and URL allowlists — stripping `<script>`, `<svg>`, `<iframe>`, `<style>`, `<base>`, all `on*` handlers, inline `style` attributes, and unsafe schemes (`javascript:`, `data:text/html`).
   - Imported JSON backups pass through `sanitizeImportedHistory()`, blocking injected `role: "system"` entries and remote tracking image URLs.
   - `getSafeReferer()` sends origin-only `HTTP-Referer` headers so local `file://` paths and URL query strings never leak.

---

## Key Features

### Markdown, Syntax Highlighting & Reasoning
* Full parser for headings (`h1`-`h6`), bold, italics, strikethrough, blockquotes, horizontal rules, GFM tables, ordered/unordered lists, and safe clickable links (`target="_blank" rel="noopener noreferrer"`).
* Single-pass CSS-class syntax highlighter (`highlightCode()`) supporting streaming unclosed code fences, Light/Dark palettes, and delegated per-block **Copy** buttons.
* Collapsible **Thought Process** drawer supporting OpenRouter `delta.reasoning` / `delta.reasoning_content` streams and `<think>...</think>` blocks.

### Apple A5 Performance & iPad Mini 1st Gen Ergonomics
* **Dirty-Flag Adaptive Streaming**: Zero DOM work during idle stream pauses, stepping repaint cadence from `60ms` (<2,500 chars) to `120ms` and `200ms` on long responses, paired with smart auto-scroll lock (`userScrolledUp`).
* **Non-Retina Readability & WCAG AA Contrast**: Adjustable chat text size (`Small` 14px / `Default` 16px / `Large` 18px) and WCAG AA (4.5:1+) Light and Dark themes crafted for the 1024x768 iPad Mini panel.
* **Context Window Control**: Cap outbound history per turn (`All`, `Last 6`, `Last 12`, or `Last 20` messages) to conserve OpenRouter credits and accelerate responses while preserving full local threads.
* **Low-RAM Multimodal Vision**: Downsamples photos to max `800x800` JPEG (0.6 quality) using `URL.createObjectURL` with immediate cleanup, plus automatic SVG placeholder substitution on background chats to protect Safari's 5MB storage quota.

### History, Backup & Model Flexibility
* **Pin, Rename, Search & Clear**: Pin favorite chats to the top of the History Drawer, rename conversations, search with 150ms debouncing, edit/regenerate/delete individual messages, or clear the active thread from the navbar.
* **iOS 9.3.6 Backup & Export Sheet**: Export **All Chats (JSON)** or **Current Chat (Markdown)** via file download (modern browsers) or Select & Copy (iOS 9), and restore via `.json` picker or **Paste JSON Backup** (no Files app required).
* **Dynamic OpenRouter Catalog + Custom Slugs**: Ships with verified 100% free multimodal defaults (`google/gemma-4-31b-it:free`), caches refreshed models locally, and accepts any custom OpenRouter slug (`provider/model-id`).

---

## Quick Start

### Option 1: Run Locally with Any Static Server (Mac & Wi-Fi iPad Testing)

Because LegacyChat enforces strict `script-src 'self'` CSP (which browsers block on bare `file://` URLs), serve the folder over any local static HTTP server:

```bash
git clone https://github.com/gininaba/legacychat.git
cd legacychat

# Python 3
python3 -m http.server 8080

# Or Node.js
npx serve .

# Or PHP
php -S 0.0.0.0:8080
```

* **On Mac**: Open `http://localhost:8080` (or VS Code Live Server at `http://127.0.0.1:5500/index.html`).
* **On iPad Mini over Wi-Fi**: Open `http://<YOUR-MAC-LOCAL-IP>:8080` in Safari.
* **Simulating iPad Mini (iOS 9.3.6) on Mac**: Use Safari Responsive Design Mode (`Cmd + Ctrl + R`) or Chrome DevTools (`768x1024`, DPR `1`) with User-Agent:
  ```text
  Mozilla/5.0 (iPad; CPU OS 9_3_6 like Mac OS X) AppleWebKit/601.1.46 (KHTML, like Gecko) Version/9.0 Mobile/13G37 Safari/601.1
  ```

### Option 2: Deploy to Vercel (or Any Static Host)

1. Push this repository to your GitHub account.
2. Log in to [Vercel](https://vercel.com) and click **Add New Project**.
3. Select `legacychat` and click **Deploy** (zero build command, output directory `.`).
4. Your deployment automatically serves HTTPS with all [`vercel.json`](vercel.json) security headers.

### Option 3: Add to iPad Home Screen (Standalone App Mode)

1. Open your deployed or LAN URL in Safari on your iPad Mini.
2. Tap **Share** -> **Add to Home Screen**.
3. Launch **LegacyChat** from the retro pixel-Mac home screen icon (`apple-touch-icon.png`) for full-screen standalone mode with automatic iOS status-bar inset spacing.

---

## Architecture

LegacyChat runs 100% client-side across 6 strict-mode ES5 modules under `window.LegacyChat`:

```mermaid
flowchart TD
    subgraph Static["Static Browser Runtime (Strict CSP: script-src 'self')"]
        HTML["index.html (297-line Semantic Shell)"]
        CSS["css/styles.css (WebKit Light / Dark / Standalone)"]
        CRYPTO["js/crypto.js (SHA-256, HMAC, PBKDF2 Vault)"]
        SAN["js/sanitizer.js (Inert-DOM Allowlist & Import Guard)"]
        MD["js/markdown.js (Single-Pass Highlight & Think Parser)"]
        STORE["js/storage.js (Private API Key Closure & Quota Store)"]
        API["js/api.js (XHR SSE Streamer & Reasoning Deltas)"]
        APP["js/app.js (Adaptive A5 UI, Camera & iOS 9 Sheet)"]
    end

    subgraph Remote["OpenRouter Cloud"]
        OR_Models["GET /api/v1/models"]
        OR_Chat["POST /api/v1/chat/completions"]
    end

    HTML --> CSS
    HTML --> APP
    CRYPTO --> STORE
    SAN --> STORE
    SAN --> MD
    STORE --> API
    MD --> APP
    API --> APP
    API -->|"XHR SSE + Origin-Only Referer"| OR_Chat
    API -->|"Refresh Catalog"| OR_Models
```

---

## Configuration & Storage

All settings are namespaced under `legacychat_*` in `localStorage` (with automatic one-time migration from legacy unprefixed keys on startup):

| Setting | Storage Key | Description | Default |
|---|---|---|---|
| **API Key** | `legacychat_api_key` | OpenRouter token (omitted in Session-Only or Passcode mode) | Empty |
| **Encrypted Vault** | `legacychat_encrypted_key` | PBKDF2-HMAC-SHA256 authenticated vault JSON when passcode lock is active | Empty |
| **Remember Key** | `legacychat_remember_key` | Persistent (`1`) vs volatile session-only (`0`) storage preference | `1` |
| **Model** | `legacychat_model` | Active model slug (preset, fetched, or custom `provider/model`) | `google/gemma-4-31b-it:free` |
| **Cached Models** | `legacychat_models_cache` | Locally cached OpenRouter catalog entries | Empty |
| **Persona** | `legacychat_persona_select` | Active system prompt preset | Helpful Assistant |
| **Custom Persona** | `legacychat_custom_persona` | User-defined custom system instructions | Empty |
| **Saved Personas** | `legacychat_custom_personas` | JSON array of saved custom persona templates | `[]` |
| **Temperature** | `legacychat_temp` | Output randomness (`0.0` deterministic to `2.0` creative) | `0.7` |
| **Max Tokens** | `legacychat_tokens` | Maximum generation token limit per response | `2048` |
| **Context Window** | `legacychat_context_limit` | Recent messages sent per request (`0` = All) | `0` |
| **Theme** | `legacychat_theme` | Visual appearance (`light` or `dark`) | `light` |
| **Text Size** | `legacychat_text_size` | Chat readability scale (`sm`, `md`, or `lg`) | `md` |
| **Chat History** | `legacychat_chats` | Schema-validated JSON array of saved chats (including pinned state) | `[]` |
| **Drafts** | `legacychat_draft_<id>` | Per-thread unsent message drafts (stale keys pruned on launch) | Empty |

---

## Screenshots

<div align="center">

| Primary Chat View | Setup & Configuration |
| :---: | :---: |
| <img src="Screenshots/Chat.png" width="400" alt="Primary Chat Interface" /> | <img src="Screenshots/SetupScreen.png" width="400" alt="Setup Screen" /> |

| Chat History Drawer | Dynamic Model Catalog |
| :---: | :---: |
| <img src="Screenshots/ChatHistory.png" width="400" alt="Chat History Drawer" /> | <img src="Screenshots/Models.png" width="400" alt="Models Selection" /> |

| System Persona Selection | Clean Light Mode |
| :---: | :---: |
| <img src="Screenshots/Persona.png" width="400" alt="Persona Modal" /> | <img src="Screenshots/LightTheme.png" width="400" alt="Light Theme" /> |

</div>

---

## Troubleshooting & FAQ

<details>
<summary><b>1. Why do I need a local HTTP server instead of double-clicking index.html (file://)?</b></summary>
<br>

LegacyChat v2.0.0 enforces strict `script-src 'self'` Content Security Policy to block inline-script XSS even on iOS 9.3.6 Safari. Because Chrome and Safari treat each `file://` URL as a unique opaque origin, external `<script src="js/...">` files require an HTTP/HTTPS origin such as `python3 -m http.server 8080`, VS Code Live Server, or Vercel.
</details>

<details>
<summary><b>2. Error: "This request requires more credits, or fewer max_tokens..."</b></summary>
<br>

This occurs when your OpenRouter account balance is lower than the configured `Max Tokens` limit (`2048`).

**Resolution**:
* Open **Settings** -> **Advanced** and lower **Max Tokens** (e.g., `256` or `512`) or cap **Context Window** to `Last 6 Messages`.
* Or select one of the verified free models (`google/gemma-4-31b-it:free`, `qwen/qwen3.8-27b:free`).
* Or top up credits in your [OpenRouter Dashboard](https://openrouter.ai/keys).
</details>

<details>
<summary><b>3. How do Copy, Export, and Import work on iOS 9.3.6 Safari?</b></summary>
<br>

iOS 9.3.6 lacks `document.execCommand('copy')` (iOS 10+), `<a download>` (iOS 13+), and the Files app (iOS 11+). LegacyChat detects these limits automatically and opens the **Select & Copy / Backup Sheet Modal**, pre-selecting text so iOS 9's native black **Copy** popup appears immediately and letting you paste JSON backups directly from Notes or Mail.
</details>

<details>
<summary><b>4. What if I forget my API Key Passcode?</b></summary>
<br>

Passcode encryption uses authenticated PBKDF2-HMAC-SHA256 locally on your device — there is no recovery server. On the **Unlock LegacyChat** screen, tap **Forgot Passcode? Reset Saved Key** to clear the encrypted vault and re-enter your OpenRouter API key. Your chat history remains untouched.
</details>

<details>
<summary><b>5. Does LegacyChat send my API key through any intermediary server?</b></summary>
<br>

No. LegacyChat has zero backend code. Requests go directly from your browser to `https://openrouter.ai/api/v1/chat/completions`, with your key held inside a private closure in `js/storage.js` and `HTTP-Referer` trimmed to origin-only.
</details>

---

## Documentation Hub

* [Developer Onboarding Guide](ONBOARDING.md) — Local setup, strict ES5 matrix, `acorn --ecma5` checks, Mac iOS 9.3.6 simulation, and USB Web Inspector debugging.
* [Component Architecture](COMPONENTS.md) — Full DOM hierarchy and module-by-module reference across `window.LegacyChat`.
* [API & Streaming Manual](API.md) — OpenRouter endpoints, privacy-safe headers, multimodal vision payloads, reasoning deltas, and adaptive A5 SSE streaming.
* [Contribution Guidelines](CONTRIBUTING.md) — Zero-build ES5 standards, strict CSP rules, and PR checklist.
* [Changelog](CHANGELOG.md) — Complete version history from `v1.0.0` through `v2.0.0`.

---

## Project Structure

```text
legacychat/
├── index.html            # Semantic HTML shell (~297 lines, strict script-src 'self' CSP)
├── css/
│   └── styles.css        # WebKit/ES5-era stylesheet (Light, Dark, Standalone, WCAG AA, Text Sizes)
├── js/
│   ├── crypto.js         # Pure-ES5 SHA-256, HMAC-SHA256, PBKDF2 & Authenticated Passcode Vault
│   ├── sanitizer.js      # URL/Data-URI validators, Inert-DOM allowlist sanitizer & JSON import guard
│   ├── markdown.js       # Single-pass CSS syntax highlighter, GFM Markdown & <think> parser
│   ├── storage.js        # Namespaced storage, private API key closure, key migration & persistence
│   ├── api.js            # OpenRouter XHR SSE client, reasoning capture & model catalog loader
│   └── app.js            # UI controller, adaptive A5 renderer, camera resizer, iOS 9 sheet & events
├── vercel.json           # Static hosting security headers (CSP, X-Frame-Options, COOP/CORP, nosniff)
├── logo.png              # Brand hero artwork (1024x1024 PNG — vintage Mac + pixel robot wordmark)
├── apple-touch-icon.png  # Optimized iOS Home Screen & UI emblem icon (180x180 PNG, 51KB)
├── LICENSE               # MIT License
├── README.md             # Master project documentation
├── CHANGELOG.md          # Chronological release notes
├── COMPONENTS.md         # DOM architecture and LegacyChat.* module reference
├── API.md                # OpenRouter API and ES5 SSE streaming specification
├── ONBOARDING.md         # Local dev, ES5 AST verification, and iOS 9 debugging guide
├── CONTRIBUTING.md       # Contribution rules and pull request checklist
└── Screenshots/          # Application UI previews
    ├── Chat.png
    ├── SetupScreen.png
    ├── ChatHistory.png
    ├── Models.png
    ├── Persona.png
    └── LightTheme.png
```

---

## License

This project is licensed under the **MIT License**. See [LICENSE](LICENSE) for full details.

Copyright (c) 2026 gininaba
